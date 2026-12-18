import json
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo
from build_data import build, add_participation_rankings, add_twins


def timestamp(value):
    return int(datetime.fromisoformat(value).replace(tzinfo=ZoneInfo("Asia/Seoul")).timestamp() * 1000)


class RecapTests(unittest.TestCase):
    def test_participation_cutoff_ties_and_inactive_players(self):
        players = [{"matches": n} for n in [100, 80, 80, 40, 20, 10, 0]]
        add_participation_rankings(players)
        self.assertEqual([p["participation"]["top_percent"] for p in players[:-1]], [16.67, 33.33, 33.33, 66.67, 83.33, 100])
        self.assertEqual([p["participation"]["show_story"] for p in players[:-1]], [True, True, True, False, False, False])
        self.assertIsNone(players[-1]["participation"])
        boundary = [{"matches": n} for n in range(8, 0, -1)]
        add_participation_rankings(boundary)
        self.assertTrue(boundary[3]["participation"]["show_story"])
        self.assertFalse(boundary[4]["participation"]["show_story"])

    def test_participation_equal_match_totals_share_competition_rank(self):
        players = [{"matches": 5} for _ in range(3)]
        add_participation_rankings(players)
        self.assertTrue(all(p["participation"]["rank"] == 1 and p["participation"]["tied"] for p in players))

    def setUp(self):
        self.players = [{"id":x,"name":x.upper()} for x in "abcd"]
        teams = json.dumps([{"color":"blue","playerIds":["a","b"]},{"color":"green","playerIds":["c","d"]}])
        self.sessions = [{"id":str(i),"played_at":timestamp(date),"teams":teams} for i,date in enumerate(["2026-08-08T19:00:00","2026-08-09T00:01:00","2026-08-15T19:00:00","2026-08-22T19:00:00"])]
        self.games = [{"id":str(i),"session_id":str(i),"team1":"blue","team2":"green","score1":a,"score2":b,"played_at":self.sessions[i]["played_at"]} for i,(a,b) in enumerate([(2,0),(1,1),(0,1)])]

    def recap(self):
        return build(self.players,self.sessions,self.games)

    def test_redraws_and_after_midnight_do_not_inflate_attendance(self):
        result=self.recap()
        self.assertEqual(result["club"]["sessions"],2)
        self.assertEqual(result["club"]["matches"],3)
        self.assertEqual(result["club"]["goals"],5)
        self.assertEqual(result["sessions"][0]["date"],"2026-08-08")

    def test_draws_count_in_win_rate_and_friend_counts_same_team_matches(self):
        p=self.recap()["players"][0]
        self.assertEqual((p["wins"],p["draws"],p["losses"],p["win_rate"]),(1,1,1,33))
        self.assertEqual(p["friend"]["count"],3)
        self.assertEqual([person["id"] for person in p["friend"]["people"]],["b"])
        self.assertEqual(p["lucky"]["people"][0]["name"],"B")
        self.assertEqual(p["lucky"]["count"],1)

    def test_friend_ties_include_teammates_and_exclude_other_attendees(self):
        self.sessions[2]["teams"] = json.dumps([
            {"color":"blue","playerIds":["a","c"]},
            {"color":"green","playerIds":["b","d"]},
        ])
        self.games.append({"id":"tie","session_id":"2","team1":"blue","team2":"green", "score1":2,"score2":0,"played_at":self.sessions[2]["played_at"]+60000})
        p = self.recap()["players"][0]
        self.assertEqual(p["friend"]["count"],2)
        self.assertEqual([person["id"] for person in p["friend"]["people"]],["b","c"])

    def test_no_game_drafts_are_excluded(self):
        self.assertEqual(self.recap()["club"]["raw_team_draws"],3)

    def test_incomplete_lineups_cannot_award_wins(self):
        self.sessions[0]["teams"]=json.dumps([{"color":"blue","playerIds":["a","b"]},{"color":"green","playerIds":[]}])
        result=self.recap()
        self.assertEqual(result["club"]["matches"],2)
        self.assertEqual(result["club"]["goals"],3)
        self.assertEqual(result["players"][0]["wins"],0)
        self.assertEqual(result["warnings"]["incomplete_matches"],1)

    def test_missing_month_is_unknown_not_zero(self):
        result=self.recap()
        self.assertIsNone(result["club"]["months"][0]["average"])

    def test_identical_import_timestamps_do_not_invent_win_streaks(self):
        self.games[1]["played_at"] = self.games[0]["played_at"]
        self.games[1]["score1"] = 3
        result = self.recap()
        self.assertEqual(result["players"][0]["winning_streak"],0)

    def test_sunday_evening_records_merge_with_saturday(self):
        self.sessions[1]["played_at"] = timestamp("2026-08-09T19:00:00")
        self.games[1]["played_at"] = self.sessions[1]["played_at"]
        result = self.recap()
        self.assertEqual(result["club"]["sessions"], 2)
        self.assertEqual(result["players"][0]["sessions"], 2)
        self.assertEqual(result["sessions"][0]["matches"], 2)

    def test_best_session_and_active_month_are_personal(self):
        p = self.recap()["players"][0]
        self.assertEqual(p["best_session"], {"date":"2026-08-08", "matches":2, "wins":1, "draws":1, "losses":0, "win_rate":50})
        self.assertEqual(p["peak_months"], ["August"])
        self.assertEqual(p["peak_month_sessions"], 2)
        self.assertEqual(sum(m["matches"] for m in p["months"]), p["matches"])

    def test_twins_compare_normalized_totals_exclude_self_and_keep_ties(self):
        players = [{"id":x, "name":x, "sessions":s, "matches":m, "win_rate":w} for x,s,m,w in [("a",30,300,40),("b",29,295,41),("c",29,295,41),("d",1,10,40),("e",1,0,None)]]
        add_twins(players)
        self.assertEqual([p["id"] for p in players[0]["twin"]["people"]], ["b", "c"])
        self.assertEqual(players[-1]["twin"]["people"], [])

    def test_snapshot_invariants(self):
        from pathlib import Path
        result=json.loads((Path(__file__).resolve().parents[2]/"public/wrapped-2026/data.json").read_text())
        self.assertEqual(result["club"]["matches"],sum(s["matches"] for s in result["sessions"]))
        for p in result["players"]:
            self.assertEqual(p["matches"],p["wins"]+p["draws"]+p["losses"])
            self.assertEqual(p["sessions"],sum(p["attendance"]))
            self.assertEqual(len(p["attendance"]),result["club"]["sessions"])
            self.assertNotIn(p["id"],[f["id"] for f in p["friend"]["people"]])


if __name__ == "__main__":
    unittest.main()
