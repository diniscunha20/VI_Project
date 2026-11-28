# Ludoteca — views and the reasoning behind them

Mockups: `ludoteca.excalidraw` (open in excalidraw.com → Open), preview `ludoteca.png`.
Regenerate with `python3 scripts/mockups.py`.

## Persona and concerns

**Carlos Mendes** runs a board-game café in Coimbra. He has room for **250 games on the shelf** and holds
themed nights. He isn't an analyst. He decides fast, at the counter or while planning a night.

| # | Concern | Where it's answered |
|---|---------|--------------------|
| C1 | What do I put on the tables for a themed night? (time slot, people per table, rules easy enough for staff to teach) | Listas |
| C2 | Does my collection cover the groups that show up? Where are the gaps? | Coleção (coverage) |
| C3 | Only 250 slots: what to buy, what to retire? | Catálogo BGG, Stock |
| C4 | A customer liked X — what do I recommend next? | Jogo (similar games) |

**Data model.** The **collection** (games Carlos owns) is the main list. **Lists** are created by Carlos
(name, date, description) and can only contain collection games. BGG themes are just a filter that *suggests*
games; they never define a list.

> **Implemented (2026-11-28):** planning lives on one **Eventos** page (Preparar: charts that add/remove games;
> Programa: tables). The separate *Duração dos jogos* and *Escolher jogos* pages were removed. See
> `docs/superpowers/specs/2026-11-28-events-page-design.md`.

## Interface conventions (why it looks like this)

- Standard app layout: top navigation, filters on the left, results in a sortable, paginated table, and actions
  at the top right of the page. There are no decorative cards or KPI tiles, because tables and plain section
  headings are what people expect from a catalogue or inventory tool.
- **Charts double as filters** instead of being separate dashboards. Examples: histograms inside the range
  filters, coverage cells that filter the table, and a brush on the density plot.
- **One accent colour (orange)** means "the current selection / the night's limits". Blue is used only for the
  BGG player-count vote. Everything else is grey.
- **Performance:** we never draw all 13 866 games as points. The catalogue is binned into a fixed grid (a few
  hundred cells, computed once). Individual points are drawn only for the collection (≤ 250). Tables are
  paginated, so the DOM stays small whatever the filter.

---

## 01 · Coleção — *What do I have, and for which groups am I missing games?* (C2)

| View | Idea |
|------|------|
| **Filter sidebar with histogram range sliders** (duration, complexity, rating) | A histogram above each slider shows how the collection is spread before you filter (the Airbnb/e-commerce price filter pattern). Selected bins are dark. This replaces the old standalone "Duração dos jogos" histogram, which now acts as a filter. |
| **Players toggle (1 … 8+)** | Filters by "plays well with N", using the BGG vote rather than the box's min–max, which is too optimistic. |
| **Themes / Lists checkboxes with counts** | Standard faceted search. "Em nenhuma lista" (in no list) finds games that take up shelf space without a planned use (leads to C3). |
| **Games table** | This is the main list. *Melhor com* (best with) comes from the poll. Row checkboxes allow bulk actions, such as adding to a list or removing from the collection. |
| **Coverage matrix** (player count × duration class, sequential blue) | Answers C2 directly: how many owned games are recommended for N players in each time slot. Cells with fewer than 2 games get an orange outline and appear in "Falhas" (gaps). **Procurar →** (search) opens the catalogue already filtered to that gap, which links C2 to C3. Clicking a cell filters the table. |

## 02 · Catálogo BGG — *What's missing? What should fill the free slots?* (C3)

| View | Idea |
|------|------|
| **Same filter sidebar** | Same component as Coleção, so nothing new to learn. Adds "hide games I own" and a minimum vote count to remove noisy ratings. |
| **Complexity × rating density (binned)** | Replaces the v1 scatter, which would lag with 13 866 points and overplot anyway. Each cell's grey level shows how many games fall in it. **Black dots = the collection** drawn on top, so Carlos sees which regions he already covers. Dragging selects a region (orange brush), which filters the table. |
| **Results table** (paginated) | Games in the brush that he doesn't own. Each row has an **Adicionar** (add) button that becomes "Adicionado ✓" (added). |
| **"Para encomendar" (to order) panel** | A to-order list. It shows how full the shelf will be afterwards (187 + 3 / 250) in orange on the capacity bar, so the 250 limit is always in view. |

## 03 · Listas — *Does this list work for the night?* (C1)

Master-detail: the lists on the left, the selected list on the right. Planning happens inside the list, not on a
separate page.

| View | Idea |
|------|------|
| **"Condições da noite" bar** (people per table, max duration, max complexity) | These are *limits*, not filters. They mark what fits without removing games, because Carlos may still choose a long game deliberately. Summary: "9 de 10 jogos cabem" (9 of 10 games fit). |
| **Games × ideal players table (heatmap)** | The core view for C1. One row per game, one column per player count, coloured by the BGG vote. The columns for the night's table size are highlighted in orange. The bottom row, *Jogos bons para N* (games good for N), shows player counts the list can't serve (orange when < 2). Duration and complexity above the limits turn orange in the same row. |
| **Sugestões da coleção** (suggestions) | Owned games with similar themes that fit the conditions but aren't in the list yet. Lists grow from the collection, never from the whole catalogue. |
| **Duration bar chart + limit line** | Shows how long the night's games are, against the time slot. It's small and secondary because the table already shows each game's duration. |
| **Complexity × rating scatter** (list over the collection) | At most 250 points, so a scatter is fine here. It shows whether the list is the *easy, well-rated* part of the collection. The orange band marks the complexity limit, which stands for how much teaching staff have to do. Hovering a point highlights its table row. |

## 04 · Nova lista (modal) — creating a custom list (C1)

A standard modal dialog with name, date or frequency, and description, followed by a **table of collection games
with checkboxes**. Theme, players, duration and complexity only narrow down the table, and Carlos ticks what goes
in. Each row shows the vote for 1…8+ as a mini strip, so he can judge it without leaving the dialog. "Noutras listas"
(in other lists) shows how many lists already use the game.

## 05 · Jogo — *Should I put it on a table, recommend it, or buy something like it?* (C4, C3)

| View | Idea |
|------|------|
| **Header** (one line of facts, collection status, which lists it's in, "Adicionar a lista" (add to list)) | A normal product-page header. It answers "do I have it, and where do I use it?". |
| **"Com quantos jogadores?" bars** | The BGG vote for each player count. It's the first thing staff need when a group sits down. |
| **"Comparado com a tua coleção" strip plots** (duration, complexity, rating) | Each grey dot is a game he owns, and the orange dot is this one, with a percentile label. It answers "is this game unusual on my shelf, or redundant?". The dashed line marks the complexity limit used in his lists. |
| **"Jogos semelhantes" table** with inline bars | Replaces the v1 star plots. Comparing lengths along one baseline is more accurate than comparing angles or areas, and a table also shows *whether he owns it* and has an action: **Abrir** (open) to recommend it, **Adicionar** (add) to buy it. The orange tick on each bar is this game's value. |

## 06 · Stock — *What to buy, what to retire?* (C3)

| View | Idea |
|------|------|
| **Themes: collection vs. reference** (bar + reference tick) | Bars show how many games he owns per theme. The tick shows how many there would be in 250 slots at the theme's share of the 1 500 most-voted BGG games. Orange values mark themes under 75 % of the reference, i.e. candidates to buy. |
| **Procura × posse (demand vs. ownership)** dumbbell (log scale) | BGG users who own the game (○) vs. users who want it (●). Games at the top are wanted a lot: keep them, or buy a second copy. Games at the bottom are saturated: candidates to retire. *Note: demand numbers are illustrative.* |
| **"Candidatos a retirar" (candidates to retire) table** | Owned games in no list, sorted by rating, each with a reason. The decision stays with Carlos ("Adicionar a lista" or "Retirar"). This is the end of the loop that started with the "Em nenhuma lista" filter on Coleção. |

## Assumptions in the mockups
- The "owned" collection is a stand-in: the 187 most-rated BGG games. A real inventory would be stored separately
  (e.g. `owned.json` or browser storage).
- The export stores only the **most voted** option per player count (best / recommended / not), not percentages.
  That's why the poll is drawn in 3 categories.
