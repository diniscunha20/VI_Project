# VI_Project — Ludoteca · Board game insights

D3.js views over the BoardGameGeek dataset (`data/database.sqlite`).

The charts only ever show **the collection** — the games Carlos owns (at most 250, the shelf capacity) —
never the full 13k-game dataset. Events are lists he creates, picking games from the collection.

Pages and views:
- **Duração dos jogos** (`#duracao`) — histogram of playing time (30-min classes), orange = games that fit the night.
- **Escolher jogos** (`#jogos`)
  - *Complexidade × nota* — scatter of BGG complexity vs. bayesian rating, with brush-to-zoom.
  - *Jogadores ideais* — heatmap of the BGG player-count poll (best / recommended / not recommended) for the games that fit the night.
- **Coleção** (`#colecao`) — the owned games; add more by searching the BGG dataset by name (only search results are listed).
- **Eventos** (`#eventos`) — create, rename and delete events; tick which collection games belong to each.

Filters: *Evento* (whole collection or one event), *Jogadores* (range) and *Votos* narrow the pool;
*Duração máx.* and *Complexidade máx.* are the night's limits — they mark games in orange instead of hiding them.

The collection and events are saved in the browser (`localStorage`). On first open a starter library is
derived from the dataset (most-rated games + three starter events) so the charts aren't empty.

## Running

The SQLite file (~150 MB) is too large for the browser, so it's exported once to a compact JSON:

```bash
python3 scripts/export_games.py   # writes frontend/public/data/games.json
cd frontend
npm install
npm run dev
```

Open http://localhost:5173/#duracao, #jogos, #colecao or #eventos.
