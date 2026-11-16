# VI_Project — Ludoteca · Board game insights

D3.js views over the BoardGameGeek dataset (`data/database.sqlite`).

Implemented views:
- **Duração dos jogos** — histogram of playing time (30-min classes), orange = games that fit the night.
- **Complexidade × nota** — scatter of BGG complexity vs. bayesian rating, with brush-to-zoom.

## Running

The SQLite file (~150 MB) is too large for the browser, so it's exported once to a compact JSON:

```bash
python3 scripts/export_games.py   # writes frontend/public/data/games.json
cd frontend
npm install
npm run dev
```

Open http://localhost:5173/#duracao or http://localhost:5173/#complexidade.
