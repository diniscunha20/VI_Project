# VI_Project — Ludoteca · Board game insights

D3.js views over the BoardGameGeek dataset (`data/database.sqlite`).

The charts only ever show **the collection** — the games Carlos owns (at most 250, the shelf capacity) —
never the full 13k-game dataset. Events are lists he creates, picking games from the collection.

Pages and views:
- **Eventos** (`#eventos`) — create, rename and delete events (game nights, afternoons, days). Each event has two tabs:
  - *Preparar* — one screen (fits 1440×900): the filter bar, then a 2×2 grid of equal-height panels.
    - *Duração* — histogram of playing time (30-min classes), orange = games that fit the event. Click a bar to select it.
    - *Complexidade × nota* — scatter of the collection, brush-to-zoom; outlined = in the event. Click a point to select it.
    - *Seleção* — what was clicked, one line per game with an **Evento** checkbox: where games enter or leave the event.
    - *Jogadores ideais* — heatmap of the BGG player-count poll for the event's games.
  - *Lista* — the collection table, for name/theme search and bulk add.
  - *Programa* — tables over the event's timeline, set up as groups arrive.
- **Coleção** (`#colecao`) — the owned games; add more by searching the BGG dataset by name. *Oportunidades de stock* (`#oportunidades`) suggests titles to buy.
- **Comparar jogos** (`#comparar`) and the game page (`#jogo?id=…`).

Filters: *Jogadores* (range) and *Votos* narrow the pool; *Duração máx.*, *Complexidade máx.* and *Nota mín.* are the
event's limits — they mark games in orange instead of hiding them.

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

Open http://localhost:5173/#eventos, #colecao or #comparar. Old `#duracao` / `#jogos` links open #eventos.
