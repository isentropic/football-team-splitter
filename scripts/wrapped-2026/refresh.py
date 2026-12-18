"""Refresh the local snapshot from the existing Wrangler login. Never writes to D1."""
from pathlib import Path
import json
import os
import tomllib
import urllib.request
from build_data import build

ROOT = Path(__file__).resolve().parents[2] / "public/wrapped-2026"
PRIVATE = Path(__file__).resolve().parent / ".private"
ACCOUNT = "8802c988895378137ab2863a9ce8147a"
DATABASE = "022e499f-52ed-4e47-b9a4-49b7e36b3a48"
SQL = """SELECT id,name,retired FROM players;
SELECT id,teams,played_at FROM sessions WHERE played_at >= 1767193200000 AND played_at < 1798729200000 ORDER BY played_at,id;
SELECT g.* FROM games g JOIN sessions s ON g.session_id=s.id WHERE s.played_at >= 1767193200000 AND s.played_at < 1798729200000 ORDER BY g.played_at,g.id;"""


def main():
    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not token:
        config = Path.home() / "Library/Preferences/.wrangler/config/default.toml"
        token = tomllib.loads(config.read_text())["oauth_token"]
    req = urllib.request.Request(f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query",
        data=json.dumps({"sql": SQL}).encode(), headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=45) as response:
        result = json.load(response)
    if not result.get("success"):
        raise RuntimeError("Cloudflare read failed; check the existing Wrangler login.")
    parts = result["result"]
    if len(parts) != 3 or not all(p.get("success") for p in parts):
        raise RuntimeError("Incomplete snapshot; the previous local data was preserved.")
    recap = build(*(part["results"] for part in parts))
    private = PRIVATE
    private.mkdir(exist_ok=True)
    (private / "snapshot.json").write_text(json.dumps(parts))
    temporary = ROOT / "data.next.json"
    temporary.write_text(json.dumps(recap, ensure_ascii=False, indent=2))
    temporary.replace(ROOT / "data.json")
    print(f'Refreshed: {recap["club"]["sessions"]} football days, {recap["club"]["matches"]} usable matches, {recap["club"]["players"]} players. Through {recap["last"]}.')


if __name__ == "__main__":
    main()
