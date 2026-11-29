# VI_Project — Ludoteca · Board game insights

D3.js views over the BoardGameGeek dataset (`data/database.sqlite`).

The charts only ever show **the collection** — the games Carlos owns (at most 250, the shelf capacity) —
never the full 13k-game dataset. Events are lists he creates, picking games from the collection.

Pages and views:
- **Eventos** (`#eventos`) — a *Por evento | Ver tudo* toggle at the top. *Ver tudo* (`#explorar`) shows the same charts with
  no event: *Coleção* (with the events each game is in) or *Todos os jogos* (the whole dataset, starting at ≥ 1000 votes,
  collection outlined, games can be added from the selection). Both views keep their state when switching.
  *Por evento*: create, rename and delete events (game nights, afternoons, days). Creating one asks for the
  date, start, length, expected people and the youngest participant; these seed the event's own limits and its program,
  and stay editable in the event's header. Each event has these tabs:
  - *Preparar* — one screen (fits 1440×900): the filter bar, then a 2×2 grid of equal-height panels.
    - *Duração* — histogram of playing time (30-min classes), orange = games that fit the event. Click a bar to select it.
    - *Complexidade × nota* — scatter of the collection; dragging selects a region; outlined = in the event. Click a point to select it.
    - *Seleção* — what was clicked, one line per game with an **Evento** checkbox: where games enter or leave the event.
    - The four panels are linked (one shared selection): a duration bar, a region dragged on the scatter, a "Bons para N"
      cell or games picked one by one all highlight the same games everywhere — dark bars inside the histogram, the rest
      faded on the scatter and heatmap — and list them in *Seleção*. Zooming the scatter is the separate *Aproximar* button.
    - *Jogadores ideais* — heatmap of the BGG player-count poll for every game in the event, inside the limits or not.
  - *Lista* — the collection table, for name/theme search and bulk add.
  - *Programa* — tables over the event's timeline, set up as groups arrive.
- **Comparar eventos** (`#comparar-eventos`) — every event side by side, aggregating the stats of all its games: one
  bar chart per metric (nº de jogos, average duration, complexity, BGG rating, minimum age, max players; tooltip with
  min / median / max) and a composition grid (rows = duration classes, complexity, game type or ideal player count;
  one column of bars per event, as % or count). Hovering an event highlights it in every chart; events can be toggled off.
  Clicking a bar lists that event's games in that class; clicking an event's name opens its Lista showing only its games (`#eventos?id=…`).
- **Coleção** (`#colecao`) — opens with *Cobertura da coleção*: a heatmap of player count (1–8+) × time available
  (cumulative: ≤ 30 … qualquer). Each cell counts the owned games BGG voters call best (or best/recommended) at that
  player count that fit in that time; fewer than 2 = a gap (orange outline). Clicking a cell lists the games. Then the owned games; add more by searching the BGG dataset by name. *Oportunidades de stock* (`#oportunidades`) suggests titles to buy:
  ranked bars per category, owned games (bar) vs a reference tick (the category's share of the 1500 most-voted BGG
  games × the collection size), orange below 75 % of it; it opens on the biggest gap, and clicking a bar lists that
  category's candidates (BGG owners vs wishlist).
- **Comparar jogos** (`#comparar`) and the game page (`#jogo?id=…`).

Filters: *Jogadores* (range) and *Votos* narrow the pool; *Duração*, *Complexidade*, *Nota mín.* and *Mais novo* (age)
are the event's limits — they mark games in orange instead of hiding them. Each event keeps its own limits.

The collection and events are saved in the browser (`localStorage`). On first open the starter library in
`frontend/src/seed.json` is loaded: ~220 games and three fully planned events (Halloween, Queima das Fitas, Dia da Criança)
with their details, limits, games and a filled-in program. A library saved before that seed existed gets its events
replaced by the seeded ones once (its collection is kept).

Every chart is drawn with D3. The clickable marks (duration bars, coverage and "Bons para N" cells, category bars,
Comparar eventos bars) are also keyboard buttons: Tab reaches them, Enter / Space acts like a click, and each has a
spoken label. Opening another page starts at the top.

## Running

The SQLite file (~150 MB) is too large for the browser, so it's exported once to a compact JSON:

```bash
python3 scripts/export_games.py   # writes frontend/public/data/games.json
cd frontend
npm install
npm run dev
```

Open http://localhost:5173/#eventos, #colecao or #comparar. Old `#duracao` / `#jogos` links open #eventos.
