"""Build a portable recap from a read-only D1 snapshot, without player ratings or ballots."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2] / "public/wrapped-2026"
PRIVATE = Path(__file__).resolve().parent / ".private"
SEOUL = ZoneInfo("Asia/Seoul")
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def when(value):
    return datetime.fromtimestamp(value / 1000, SEOUL)


def football_date(value):
    day = when(value).date()
    # Sunday entries belong to Saturday's club session, including late saves.
    return day - timedelta(days=1) if day.weekday() == 6 else day


def add_participation_rankings(players):
    active = [p for p in players if p["matches"] > 0]
    total = len(active)
    for p in players:
        p["participation"] = None
        if not p["matches"] or not total:
            continue
        rank = 1 + sum(other["matches"] > p["matches"] for other in active)
        fraction = 100 * rank / total
        p["participation"] = {"active_players": total, "rank": rank,
                              "tied": sum(other["matches"] == p["matches"] for other in active) > 1,
                              "top_percent": round(fraction, 2), "show_story": fraction <= 50}


def add_twins(players):
    active = [p for p in players if p["matches"] > 0]
    max_sessions = max((p["sessions"] for p in active), default=1)
    max_matches = max((p["matches"] for p in active), default=1)
    for p in players:
        p["twin"] = {"people": []}
        candidates = [other for other in active if other["id"] != p["id"]]
        if not p["matches"] or not candidates:
            continue
        def distance(other):
            return ((p["sessions"] - other["sessions"]) / max_sessions) ** 2 + ((p["matches"] - other["matches"]) / max_matches) ** 2 + ((p["win_rate"] - other["win_rate"]) / 100) ** 2
        closest = min(map(distance, candidates))
        p["twin"]["people"] = [{k: other[k] for k in ("id", "name", "sessions", "matches", "win_rate")}
                                for other in sorted(candidates, key=lambda x: x["name"].casefold())
                                if abs(distance(other) - closest) < 1e-12]


def build(players, raw_sessions, raw_games):
    names = {str(p["id"]): p["name"] for p in players}
    games_by_session = defaultdict(list)
    for game in raw_games:
        if game.get("score1") is not None and game.get("score2") is not None:
            games_by_session[game["session_id"]].append(game)
    days = {}
    games = []
    warnings = []
    for session in sorted(raw_sessions, key=lambda s: (s["played_at"], s["id"])):
        if football_date(session["played_at"]).year != 2026 or not games_by_session[session["id"]]:
            continue
        day = football_date(session["played_at"]).isoformat()
        teams = json.loads(session["teams"]) if isinstance(session["teams"], str) else session["teams"]
        sides = {t["color"]: set(map(str, t.get("playerIds", []))) for t in teams}
        roster = set().union(*sides.values()) if sides else set()
        if not roster:
            warnings.append("Empty team sheet: " + session["id"])
        d = days.setdefault(day, {"date": day, "roster": set(), "matches": 0, "teams": 0, "draws": 0})
        d["roster"].update(roster)
        d["teams"] = max(d["teams"], len(sides))
        d["draws"] += 1
        for game in sorted(games_by_session[session["id"]], key=lambda g: (g["played_at"], g["id"])):
            a, b = sides.get(game["team1"], set()), sides.get(game["team2"], set())
            if not a or not b:
                warnings.append("Incomplete match team sheet: " + game["id"])
                continue
            # A corrupt player on both sides cannot be assigned a result.
            overlap = a & b
            games.append({"id": game["id"], "date": day, "time": game["played_at"],
                          "a": a - overlap, "b": b - overlap,
                          "score_a": game["score1"], "score_b": game["score2"]})
            d["matches"] += 1
    day_list = sorted(days.values(), key=lambda d: d["date"])
    games.sort(key=lambda g: (g["date"], g["time"], g["id"]))
    timestamp_counts = Counter((g["date"], g["time"]) for g in games)
    active_ids = set().union(*(d["roster"] for d in day_list)) if day_list else set()
    for pid in active_ids:
        names.setdefault(pid, "Unlisted player")
    personal = {pid: {"id": pid, "name": names[pid], "sessions": 0, "matches": 0,
                      "wins": 0, "draws": 0, "losses": 0, "_results": [],
                      "_partners": defaultdict(lambda: {"matches": 0, "wins": 0}),
                      "_opponents": Counter(), "_days": defaultdict(Counter)} for pid in active_ids}
    for day in day_list:
        for pid in day["roster"]:
            personal[pid]["sessions"] += 1
    for game in games:
        for own, opponent, own_score, other_score in ((game["a"], game["b"], game["score_a"], game["score_b"]),
                                                     (game["b"], game["a"], game["score_b"], game["score_a"])):
            result = "wins" if own_score > other_score else "draws" if own_score == other_score else "losses"
            for pid in own:
                p = personal[pid]
                p["matches"] += 1
                p[result] += 1
                p["_days"][game["date"]][result] += 1
                p["_days"][game["date"]]["matches"] += 1
                # Imported matches can share an exact timestamp with no recorded order.
                # Do not invent a winning sequence by sorting random UUIDs.
                p["_results"].append(result if timestamp_counts[(game["date"], game["time"])] == 1 else "unknown")
                p["_opponents"].update(opponent)
                for partner in own - {pid}:
                    p["_partners"][partner]["matches"] += 1
                    p["_partners"][partner]["wins"] += result == "wins"

    def leaders(counts):
        if not counts or max(counts.values(), default=0) == 0:
            return {"people": [], "count": 0}
        count = max(counts.values())
        return {"people": [{"id": pid, "name": names.get(pid, "Unlisted player")} for pid in sorted(counts, key=lambda k: names.get(k, k).casefold()) if counts[pid] == count], "count": count}

    for pid, p in personal.items():
        attendance = [pid in day["roster"] for day in day_list]
        played = [d for d in day_list if pid in d["roster"]]
        months = Counter(int(d["date"][5:7]) for d in played)
        run = streak = 0
        for present in attendance:
            run = run + 1 if present else 0
            streak = max(streak, run)
        winning_run = winning_streak = 0
        for result in p.pop("_results"):
            winning_run = winning_run + 1 if result == "wins" else 0
            winning_streak = max(winning_streak, winning_run)
        p.update({"win_rate": round(100 * p["wins"] / p["matches"]) if p["matches"] else None,
                  "attendance": attendance, "first": played[0]["date"], "last": played[-1]["date"],
                  "attendance_streak": streak, "winning_streak": winning_streak,
                  "peak_months": [MONTHS[m - 1] for m, n in sorted(months.items()) if n == max(months.values())],
                  "peak_month_sessions": max(months.values()),
                  "opponent": leaders(p.pop("_opponents"))})
        partners = p.pop("_partners")
        p["friend"] = leaders({k: v["matches"] for k, v in partners.items()})
        p["lucky"] = leaders({k: v["wins"] for k, v in partners.items()})
        for person in p["lucky"]["people"]:
            person["matches"] = partners[person["id"]]["matches"]
        eligible_partners = {k: v for k, v in partners.items() if v["matches"] >= 5}
        if eligible_partners:
            best_rate = max(v["wins"] / v["matches"] for v in eligible_partners.values())
            p["best_rate_partner"] = {"rate": round(100 * best_rate), "people": [{"name": names[k], **v} for k, v in eligible_partners.items() if v["wins"] / v["matches"] == best_rate]}
        p["teammates"] = len(partners)
        daily = p.pop("_days")
        p["best_session"] = None
        if daily:
            best_date = min(daily, key=lambda day: (-daily[day]["wins"], -daily[day]["wins"] / daily[day]["matches"], day))
            result = daily[best_date]
            p["best_session"] = {"date": best_date, **{k: result[k] for k in ("matches", "wins", "draws", "losses")},
                                 "win_rate": round(100 * result["wins"] / result["matches"])}
        p["months"] = [{"month": month, "label": MONTHS[month - 1], "sessions": months[month],
                        "matches": sum(v["matches"] for day, v in daily.items() if int(day[5:7]) == month)} for month in range(1, 13)]
        p["peak_month_matches"] = sum(m["matches"] for m in p["months"] if m["sessions"] == p["peak_month_sessions"])
    add_participation_rankings(list(personal.values()))
    add_twins(list(personal.values()))
    months = []
    for month in range(1, 13):
        month_days = [d for d in day_list if int(d["date"][5:7]) == month]
        roster = set().union(*(d["roster"] for d in month_days)) if month_days else set()
        months.append({"month": month, "label": MONTHS[month - 1], "sessions": len(month_days),
                       "average": round(sum(len(d["roster"]) for d in month_days) / len(month_days), 1) if month_days else None,
                       "players": len(roster), "four_team_sessions": sum(d["teams"] >= 4 for d in month_days)})
    summer = [d for d in day_list if 6 <= int(d["date"][5:7]) <= 8]
    other = [d for d in day_list if d not in summer]
    summer_avg = sum(len(d["roster"]) for d in summer) / len(summer) if summer else None
    other_avg = sum(len(d["roster"]) for d in other) / len(other) if other else None
    return {"ready": True, "year": 2026, "snapshot_at": datetime.now(timezone.utc).isoformat(),
            "first": day_list[0]["date"] if day_list else None, "last": day_list[-1]["date"] if day_list else None,
            "club": {"sessions": len(day_list), "matches": len(games), "players": len(active_ids),
                     "goals": sum(game["score_a"] + game["score_b"] for game in games),
                     "recorded_results": sum(len(v) for v in games_by_session.values()),
                     "raw_team_draws": sum(d["draws"] for d in day_list), "months": months,
                     "four_team_sessions": sum(d["teams"] >= 4 for d in day_list),
                     "summer": {"sessions": len(summer), "average": round(summer_avg, 1) if summer_avg else None,
                                "four_team_sessions": sum(d["teams"] >= 4 for d in summer),
                                "other_average": round(other_avg, 1) if other_avg else None,
                                "increase": round((summer_avg / other_avg - 1) * 100) if summer_avg and other_avg else None}},
            "sessions": [{"date": d["date"], "players": len(d["roster"]), "matches": d["matches"], "teams": d["teams"]} for d in day_list],
            "players": sorted(personal.values(), key=lambda p: p["name"].casefold()),
            "methodology": "Cloudflare D1 read-only snapshot. A session is a unique Seoul calendar date with recorded games; Sunday entries are assigned to the preceding Saturday and team redraws are combined. Attendance and matches come from saved team sheets. Incomplete opposing lineups and unknown scores are excluded from match totals. Participation uses competition rank divided by players with at least one match; equal totals share a rank. Twin uses equal-weight squared differences in sessions/max sessions, matches/max matches and win rate/100; it describes season statistics, not playing style. Best session means most wins, then highest win rate, then earliest date. Peak month uses sessions, retaining ties.",
            "warnings": {"incomplete_matches": sum(w.startswith("Incomplete") for w in warnings), "empty_sheets": sum(w.startswith("Empty") for w in warnings)}}


if __name__ == "__main__":
    raw = json.loads((PRIVATE / "snapshot.json").read_text())
    recap = build(*(part["results"] for part in raw))
    (ROOT / "data.json").write_text(json.dumps(recap, ensure_ascii=False, indent=2))
    print(json.dumps({"club": {k: v for k, v in recap["club"].items() if k != "months"}, "last": recap["last"], "warnings": recap["warnings"]}))
