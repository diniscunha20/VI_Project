# Eventos page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plan an event on one page: Eventos › Preparar (charts that add or remove games) and Programa (the existing table editor).

**Architecture:** The filter state moves from `App` into `EventsPage`. The charts get optional `eventIds` / `onToggle` props. The `#duracao` and `#jogos` pages and the event filter are deleted.

**Tech Stack:** React 19, TypeScript, D3 7, Vite.

**Spec:** `docs/superpowers/specs/2026-11-28-events-page-design.md`

## Global Constraints
- Portuguese copy. "noite" → "evento" in user-facing text.
- An event's games come only from the collection.
- No new dependencies and no new chart types.

## Review Focus
- An event with no games: Preparar shows a hint, and the charts still show the collection.
- Filters that empty the collection pool: one status message, no broken charts.
- Old links `#duracao` / `#jogos` open `#eventos`.
- Switching events keeps the filters (the state lives above the keyed `EventEditor`).
- The catalogue's `FilterBar` (Oportunidades) still uses `STOCK_FILTERS` defaults.

No test runner in the project. Each task is verified with `npm run build` (tsc + vite) and `npm run lint`, then in the browser.

### Task 1: Data and filter bar
**Files:** `src/data.ts`, `src/components/FilterBar.tsx`, `src/screens/StockOpportunities.tsx`
- [ ] Remove `ALL_EVENT` and `event` from `DEFAULT_FILTERS`. `filterGames(owned: Game[], f: Filters): Game[]` (no event param).
- [ ] `FilterBar` props: `{ filters, catalogue?: boolean, onChange }`. Delete the "Evento" row. Oportunidades passes `catalogue`.

### Task 2: Charts can toggle event games
**Files:** `src/screens/ComplexityView.tsx`, `src/screens/DurationView.tsx`, `src/App.css`
- [ ] Both take `eventIds?: Set<number>; onToggle?: (g: Game) => void`. `ComplexityView` drops `selectedIds` (its only caller is dead).
- [ ] Scatter: `.pt.in-event` gets an ink outline, plus a legend entry. The pinned card gets a "Adicionar ao evento" / "Tirar do evento" button.
- [ ] Duration drill table: the last column is the same button.

### Task 3: Eventos page and routing
**Files:** `src/App.tsx`, `src/screens/EventsPage.tsx`, delete `src/screens/EventCoverage.tsx`
- [ ] `EventsPage` owns `filters` plus a deferred copy. The `EventEditor` tabs are **Preparar** (default) and **Programa**.
- [ ] Preparar: `FilterBar`, `DurationView` + `ComplexityView` over `filterGames(lib.owned, shown)`, `PlayersHeatmap` over the event's games in that pool, then the existing picker table. Remove "Ver nos gráficos".
- [ ] `App`: drop `CHART_PAGES` and the filter state. The default page is `eventos`. Nav: Planear → Eventos; Ludoteca → Coleção, Comparar.

### Task 4: Copy and docs
- [ ] "na noite" → "no evento", "da noite" → "do evento" in the charts and the filter bar.
- [ ] README pages list and URLs, VIEWS.md note.
