"""Export a compact games.json from data/database.sqlite for the frontend.

The SQLite file is ~150 MB, too big to ship to the browser, so we keep only
board games (no expansions) with at least MIN_VOTES ratings and the fields
the views need.

Usage: python3 scripts/export_games.py
"""
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "data" / "database.sqlite"
OUT = ROOT / "frontend" / "public" / "data" / "games.json"
MIN_VOTES = 30

QUERY = """
SELECT "game.id", "details.name", "details.yearpublished",
       "details.minplayers", "details.maxplayers", "details.playingtime",
       "stats.averageweight", "stats.bayesaverage", "stats.usersrated",
       "attributes.boardgamecategory"
FROM BoardGames
WHERE "game.type" = 'boardgame' AND "stats.usersrated" >= ?
"""


def split(s):
    return [x.strip() for x in s.split(",") if x.strip()] if s else []


def main():
    con = sqlite3.connect(DB)
    games = []
    for (gid, name, year, minp, maxp, time, weight, bayes, votes, cats) in con.execute(QUERY, (MIN_VOTES,)):
        games.append({
            "id": int(gid),
            "n": name,
            "y": year or None,
            "p0": minp or None,
            "p1": maxp or None,
            "t": time or None,
            "w": round(weight, 2) if weight else None,
            "r": round(bayes, 3) if bayes else None,
            "v": int(votes),
            "c": split(cats),
        })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(games, ensure_ascii=False, separators=(",", ":")))
    print(f"wrote {len(games)} games to {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
