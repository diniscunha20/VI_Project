"""Export a compact games.json from data/database.sqlite for the frontend.

The SQLite file is ~150 MB, too big to ship to the browser, so we keep only
board games (no expansions) with at least MIN_VOTES ratings and the fields
the views need.

Usage: python3 scripts/export_games.py
"""
import argparse
import json
import re
from datetime import date
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "data" / "database.sqlite"
OUT = ROOT / "frontend" / "public" / "data" / "games.json"
MIN_VOTES = 30

QUERY = """
SELECT "game.id", "details.name", "details.yearpublished",
       "polls.language_dependence", "details.minage", "details.minplayers", "details.maxplayers", "details.playingtime",
       "stats.averageweight", "stats.bayesaverage", "stats.usersrated",
       "details.image", "attributes.boardgamemechanic", "stats.wishing", "stats.owned", "attributes.boardgamecategory",
       "polls.suggested_numplayers.1", "polls.suggested_numplayers.2",
       "polls.suggested_numplayers.3", "polls.suggested_numplayers.4",
       "polls.suggested_numplayers.5", "polls.suggested_numplayers.6",
       "polls.suggested_numplayers.7", "polls.suggested_numplayers.8",
       "polls.suggested_numplayers.9", "polls.suggested_numplayers.10",
       "polls.suggested_numplayers.Over",
       "stats.family.strategygames.pos", "stats.family.familygames.pos", "stats.family.partygames.pos",
       "stats.family.thematic.pos", "stats.family.wargames.pos", "stats.family.abstracts.pos",
       "stats.family.childrensgames.pos", "stats.family.cgs.pos"
FROM BoardGames
WHERE "game.type" = 'boardgame' AND "stats.usersrated" >= ?
"""


def split(s):
    return [x.strip() for x in s.split(",") if x.strip()] if s else []


# BGG "suggested number of players" poll: winning answer per player count
POLL = {"NotRecommended": 0, "Recommended": 1, "Best": 2}


def best_players(poll):
    """Poll level for 1..7 players and 8+ (best answer among 8, 9, 10, Over)."""
    levels = [POLL.get(v) for v in poll]
    over = [x for x in levels[7:] if x is not None]
    out = levels[:7] + [max(over) if over else None]
    return out if any(x is not None for x in out) else None


def read_records(path):
    return json.loads(path.read_text()) if path.is_file() else {}


def is_count(value):
    return type(value) is int and value >= 0


def stock_fields(gid, shop, end):
    record = shop.get(str(gid), {})
    if (is_count(record.get("copies")) and record["copies"] > 0
            and is_count(record.get("available")) and record["available"] <= record["copies"]
            and all(isinstance(record.get(key), list) and len(record[key]) == 2
                    and all(is_count(v) for v in record[key]) for key in ("requests", "uses"))):
        return {"shop": {**record, "end": end}}
    return {}


# BGG's game types ("subdomains"), in the order of the rank columns at the end of QUERY
KINDS = ["strategy", "family", "party", "thematic", "war", "abstract", "children", "customizable"]


def kinds(ranks):
    """The types the game is ranked in, best position first (7 Wonders: #1 family, #33 strategy)."""
    ranked = [(pos, kind) for kind, pos in zip(KINDS, ranks) if pos]
    return [kind for _, kind in sorted(ranked)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end", type=date.fromisoformat, default=date.today(),
                        help="Last observation date (YYYY-MM-DD)")
    args = parser.parse_args()
    shop = read_records(ROOT / "data" / "shop" / f"{args.end}.json")
    con = sqlite3.connect(DB)
    thumbnails = read_records(ROOT / "scripts" / "bgg_thumbnails.json")
    games = []
    for (gid, name, year, language, age, minp, maxp, time, weight, bayes, votes, image, mechanics, wishlist, owners, cats, *rest) in con.execute(QUERY, (MIN_VOTES,)):
        poll, ranks = rest[:11], rest[11:]
        picture = re.search(r"/pic(\d+)\.", image or "")
        games.append({
            "id": int(gid),
            "n": name,
            "picture": picture[1] if picture else None,
            "thumbnail": thumbnails.get(str(gid)),
            "mechanics": split(mechanics),
            "y": year or None,
            "languageDependence": language,
            "minAge": age if age and age > 0 else None,
            "p0": minp or None,
            "p1": maxp or None,
            "t": time or None,
            "w": round(weight, 2) if weight else None,
            "r": round(bayes, 3) if bayes else None,
            "v": int(votes),
            "wishlist": int(wishlist) if wishlist is not None else None,
            "owners": int(owners) if owners is not None else None,
            "c": split(cats),
            "k": kinds(ranks),
            "b": best_players(poll),
            "exactPoll": [POLL.get(v) for v in poll[:10]],
            **stock_fields(gid, shop, args.end.isoformat()),
        })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(games, ensure_ascii=False, separators=(",", ":")))
    print(f"wrote {len(games)} games to {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
