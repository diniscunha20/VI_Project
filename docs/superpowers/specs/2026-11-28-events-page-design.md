# Eventos: plan an event on one page

## Why
Today, planning an event (a game night, an afternoon or a whole day) is spread over three pages.
"Duração dos jogos" (`#duracao`) and "Escolher jogos" (`#jogos`) are where Carlos *judges* games.
"Eventos" (`#eventos`) is where he *adds* them, through a checkbox table, and "Ver nos gráficos"
sends him back to the charts. The aim is one place where the charts are used to choose the event's games.

## Goals
- One **Eventos** page per event, with two tabs:
  - **Preparar** (before the event): the filter bar plus the three existing charts. Each chart can add or
    remove a game from the event.
  - **Programa** (during the event): the existing `ProgramEditor`, unchanged. Tables are set up as groups arrive.
- Remove the `#duracao` and `#jogos` pages and the "Ver nos gráficos" round trip.

## Non-goals
- Events do **not** store their own limits or occasion details. The duration, complexity, players and
  rating sliders stay global, as they are now (Carlos confirmed).
- No new chart types: no coverage matrix and none of the VIEWS.md rebuild.
- No change to Coleção, Oportunidades, Ficha do jogo or Comparar. Comparar keeps its nav entry.
- An event's games still come only from the collection. The BGG library is used through Coleção / Oportunidades.

## Anti-goals
- Picking games still needs a separate table or page.
- The word "noite" in the UI: events can also be afternoons or whole days.

## Approaches
- **A. One Eventos page with Preparar / Programa tabs (chosen).** Reuses all three charts and the program
  editor, adds an add/remove action to the charts, and deletes two pages. It fixes the split between choosing
  games and the event itself.
- B. Tidy the current pages (merge the duration chart into Escolher jogos, add an "Adicionar ao evento"
  button). The smallest diff, but choosing and the event stay on separate pages, so the confusion remains.
- C. The full VIEWS.md "Listas" rebuild. More views and much more work than the navigation problem needs.

## Design
**Navigation.** Sidebar: *Planear* → **Eventos**; *Ludoteca* → Coleção, Comparar. `#duracao`, `#jogos` and an
empty hash all fall back to `#eventos`.

**Eventos page.** The event tabs, "Criar evento", rename and delete stay as they are now. Below them, two tabs:
**Preparar** (default) and **Programa**.

**Preparar tab**, top to bottom:
1. `FilterBar` **without** the "Evento" selector (the page already names the event). The night limits
   still mark games in orange and never hide them.
2. `DurationView` and `ComplexityView` over the **filtered collection**. The event's games are outlined on the scatter
   (`eventIds` prop), and the duration drill-down table shows each game's add or remove state.
3. `PlayersHeatmap` over the **event's games** (filtered the same way). The "jogos bons para N" summary row from
   VIEWS.md is not built (out of scope).
4. The current picker table ("Procurar na coleção", theme, "Pôr/Tirar os N filtrados") stays below the charts,
   for name search and bulk changes.

**Add / remove from a chart.** Clicking a point keeps opening the existing detail card (the pinned card in
`ComplexityView`, the selected-bar list in `DurationView`). That card gets an **Adicionar ao evento /
Tirar do evento** button, so there's no click conflict. The heatmap has no ✕: removing a game happens in the
cards and the table, which is enough. All of them call `lib.setEventGames`, as the table already does.

**Empty event.** The heatmap shows "Ainda sem jogos: clique num jogo nos gráficos para o adicionar".

## Left to the builder
- How the filters state reaches `EventsPage`: pass `filters` and `setFilters` from `App`, or move the state into it.
  The deferred copy (`useDeferredValue`) must still feed the charts.
- What to do with `Filters.event` / `ALL_EVENT` once the selector is gone. Remove them if nothing else reads them.
- Deleting dead code: `EventCoverage.tsx` (not imported anywhere) and the `CHART_PAGES` table in `App.tsx`.
- Updating `README.md` (pages list, URLs) and the matching rows of `mockups/VIEWS.md`.
- Copy is in Portuguese, matching the app.
