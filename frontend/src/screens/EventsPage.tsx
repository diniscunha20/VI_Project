import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { FilterBar } from '../components/FilterBar'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { binLabel, DEFAULT_FILTERS, durationBin, filterGames, fitsNight, fmtInt, fmtNum, fmtPlayers, type Filters, type Game } from '../data'
import type { LibraryApi } from '../library'
import { ComplexityView } from './ComplexityView'
import { DurationView } from './DurationView'
import { PlayersHeatmap } from './PlayersHeatmap'
import { ProgramEditor } from './ProgramEditor'
import { GameName } from './CollectionPage'

const PAGE = 25
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Create events, pick their games with the charts (only from the collection, ≤ 250 games) and run the tables. */
export function EventsPage({ lib }: { lib: LibraryApi }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // lives above the keyed editor so switching events keeps the filters
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [newName, setNewName] = useState('')
  const ev = lib.events.find((e) => e.id === selectedId) ?? lib.events[0] ?? null

  const create = () => {
    const name = newName.trim()
    if (!name) return
    setSelectedId(lib.createEvent(name))
    setNewName('')
  }

  return (
    <>
      <div className="event-bar">
        <h1 className="event-bar-title">Eventos</h1>
        {/* a dropdown, not tabs: it holds any number of events without overflowing */}
        {ev && (
          <div className="event-picker">
            <label className="select-label">
              <select aria-label="Evento" value={ev.id} onChange={(e) => setSelectedId(e.target.value)}>
                {lib.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.gameIds.length} jogos)
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn btn-small"
              onClick={() => confirm(`Apagar o evento “${ev.name}”? Os jogos continuam na coleção.`) && lib.deleteEvent(ev.id)}
            >
              Apagar evento
            </button>
          </div>
        )}
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault()
            create()
          }}
        >
          <input
            className="text-input"
            placeholder="Nome do novo evento"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button className="btn btn-small" type="submit" disabled={!newName.trim()}>
            Criar evento
          </button>
        </form>
      </div>

      {ev ? <EventEditor key={ev.id} lib={lib} eventId={ev.id} filters={filters} setFilters={setFilters} /> : <div className="panel status">Ainda não há eventos. Crie o primeiro acima.</div>}
    </>
  )
}

function EventEditor({ lib, eventId, filters, setFilters }: {
  lib: LibraryApi
  eventId: string
  filters: Filters
  setFilters: (f: Filters) => void
}) {
  const ev = lib.events.find((e) => e.id === eventId)!
  const [view, setView] = useState<'prepare' | 'list' | 'program'>('prepare')
  // sliders update on every drag step: charts render from a deferred copy so the thumb stays responsive
  const shown = useDeferredValue(filters)
  const [name, setName] = useState(ev.name)
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState('')
  const [onlyIn, setOnlyIn] = useState(false)
  const inEvent = useMemo(() => new Set(ev.gameIds), [ev.gameIds])
  const nFit = lib.owned.filter((g) => inEvent.has(g.id) && fitsNight(g, shown)).length

  // BGG themes present in the collection, most common first — a helper to find games, not a rule
  const themes = useMemo(() => {
    const n = new Map<string, number>()
    for (const g of lib.owned) for (const c of g.c) n.set(c, (n.get(c) ?? 0) + 1)
    return [...n].sort((a, b) => b[1] - a[1])
  }, [lib.owned])

  // stable alphabetical order: ticking a game must not move it to another page
  const rows = useMemo(() => {
    const t = norm(query.trim())
    return lib.owned
      .filter((g) => (!onlyIn || inEvent.has(g.id)) && (!theme || g.c.includes(theme)) && (!t || norm(g.n).includes(t)))
      .sort((a, b) => a.n.localeCompare(b.n))
  }, [lib.owned, query, theme, onlyIn, inEvent])
  // changing the filters goes back to page 1; ticking games keeps the page
  const paged = usePagination(rows, PAGE, `${query}|${theme}|${onlyIn}`)

  const toggle = (id: number) =>
    lib.setEventGames(ev.id, inEvent.has(id) ? ev.gameIds.filter((x) => x !== id) : [...ev.gameIds, id])
  const shownIds = rows.map((g) => g.id)
  const allShownIn = shownIds.length > 0 && shownIds.every((id) => inEvent.has(id))
  const toggleShown = () =>
    lib.setEventGames(
      ev.id,
      allShownIn ? ev.gameIds.filter((id) => !shownIds.includes(id)) : [...new Set([...ev.gameIds, ...shownIds])],
    )

  const rename = () => {
    const n = name.trim()
    if (n && n !== ev.name) lib.renameEvent(ev.id, n)
    else setName(ev.name)
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="event-title">
          <input
            className="text-input title-input"
            aria-label="Nome do evento"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={rename}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          {/* the two numbers Carlos plans by: how many games, and how many of them fit the limits (orange, as in the charts) */}
          <span className="chip">{fmtInt(ev.gameIds.length)} {ev.gameIds.length === 1 ? 'jogo' : 'jogos'}</span>
          <span className="chip chip-accent">{fmtInt(nFit)} cabem nos limites</span>
        </div>
        <div className="toolbar">
          <div className="segmented program-tabs" aria-label="Vista do evento">
            <button aria-pressed={view === 'prepare'} className={view === 'prepare' ? 'on' : ''} onClick={() => setView('prepare')}>Preparar</button>
            <button aria-pressed={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Lista</button>
            <button aria-pressed={view === 'program'} className={view === 'program' ? 'on' : ''} onClick={() => setView('program')}>Programa</button>
          </div>
        </div>
      </div>

      {view === 'program' ? <ProgramEditor event={ev} owned={lib.owned} save={(program) => lib.setProgram(ev.id, program)} />
      : view === 'prepare' ? <PrepareCharts owned={lib.owned} filters={filters} shown={shown} setFilters={setFilters} eventName={ev.name} inEvent={inEvent} onToggle={(g) => toggle(g.id)} />
      : <>
      <div className="toolbar picker-filters">
        <input className="text-input" type="search" placeholder="Procurar na coleção" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="select-label">
          <span>Tema BGG</span>
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="">Todos</option>
            {themes.map(([c, n]) => (
              <option key={c} value={c}>
                {c} ({n})
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyIn} onChange={(e) => setOnlyIn(e.target.checked)} /> Só os do evento
        </label>
        <button className="btn btn-small" disabled={!shownIds.length} onClick={toggleShown}>
          {allShownIn ? 'Tirar' : 'Pôr'} os {fmtInt(shownIds.length)} filtrados
        </button>
      </div>

      <table className="games picker">
        <thead>
          <tr>
            <th className="check-col" />
            <th>Jogo</th>
            <th>Jogadores</th>
            <th className="num">Duração</th>
            <th className="num">Complexidade</th>
            <th className="num">Nota</th>
            <th>Temas BGG</th>
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((g) => {
            const on = inEvent.has(g.id)
            return (
              <tr key={g.id} className={on ? 'fits' : ''} onClick={() => toggle(g.id)}>
                <td className="check-col">
                  <input type="checkbox" checked={on} onChange={() => toggle(g.id)} onClick={(e) => e.stopPropagation()} aria-label={`${g.n} no evento`} />
                </td>
                <td>
                  <GameName g={g} />
                </td>
                <td>{fmtPlayers(g)}</td>
                <td className="num">{g.t ? `${g.t} min` : '—'}</td>
                <td className="num">{g.w ? fmtNum(g.w) : '—'}</td>
                <td className="num">{g.r ? fmtNum(g.r) : '—'}</td>
                <td className="muted">{g.c.slice(0, 3).join(', ')}</td>
              </tr>
            )
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                Nenhum jogo da coleção com estes filtros.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <Pagination pager={paged.pager} />
      </>}
    </section>
  )
}

/** Charts over the filtered collection (top row); the event's games and whatever was clicked (bottom row). */
function PrepareCharts({ owned, filters, shown, setFilters, eventName, inEvent, onToggle }: {
  owned: Game[]
  filters: Filters
  shown: Filters
  setFilters: (f: Filters) => void
  eventName: string
  inEvent: Set<number>
  onToggle: (g: Game) => void
}) {
  const pool = useMemo(() => filterGames(owned, shown), [owned, shown])
  const eventPool = useMemo(() => pool.filter((g) => inEvent.has(g.id)), [pool, inEvent])
  // one selection for both charts: a duration class or a single game, shown in the same panel
  // a bar picks a whole duration class; points and heatmap rows build a list of games, one click adds, another removes
  const [sel, setSel] = useState<{ bin: number } | { ids: number[] } | null>(null)
  const bin = sel && 'bin' in sel ? sel.bin : null
  const pickedIds = useMemo(() => new Set(sel && 'ids' in sel ? sel.ids : []), [sel])
  const onSelect = useCallback((b: number | null) => setSel(b == null ? null : { bin: b }), [])
  const onPick = useCallback(
    (g: Game) =>
      setSel((s) => {
        const ids = s && 'ids' in s ? s.ids : []
        const next = ids.includes(g.id) ? ids.filter((id) => id !== g.id) : [...ids, g.id]
        return next.length ? { ids: next } : null
      }),
    [],
  )

  const picked =
    bin != null
      ? { title: `Jogos de ${binLabel(bin)} min`, games: pool.filter((g) => g.t && g.t > 0 && durationBin(g) === bin).sort((a, b) => (b.r ?? 0) - (a.r ?? 0)) }
      : pickedIds.size
        ? {
            title: pickedIds.size === 1 ? '1 jogo selecionado' : `${pickedIds.size} jogos selecionados`,
            // from the whole collection, so a picked game doesn't vanish when a filter changes
            games: [...pickedIds].map((id) => owned.find((g) => g.id === id)!).filter(Boolean),
          }
        : null

  return (
    <>
      <FilterBar filters={filters} onChange={setFilters} />
      {pool.length === 0 ? (
        <div className="panel status">Nenhum jogo corresponde a estes filtros. Experimente “Limpar”.</div>
      ) : (
        <div className="prepare-grid">
          <DurationView games={pool} filters={shown} selected={bin} onSelect={onSelect} />
          <ComplexityView games={pool} filters={shown} eventIds={inEvent} pickedIds={pickedIds} onPick={onPick} />
          <Selection picked={picked} filters={shown} inEvent={inEvent} onToggle={onToggle} onClose={() => setSel(null)} />
          {inEvent.size === 0 ? (
            <div className="panel status">Este evento ainda não tem jogos. Marque-os na seleção ao lado.</div>
          ) : (
            <PlayersHeatmap games={eventPool} filters={shown} scope={` · ${eventName}`} pickedIds={pickedIds} onPick={onPick} />
          )}
        </div>
      )}
    </>
  )
}

const SEL_PAGE = 5

/** What was clicked in a chart, with a checkbox per game: the one place where games enter or leave the event. */
function Selection({ picked, filters, inEvent, onToggle, onClose }: {
  picked: { title: string; games: Game[] } | null
  filters: Filters
  inEvent: Set<number>
  onToggle: (g: Game) => void
  onClose: () => void
}) {
  // adding a game to the list keeps the page; switching to a duration class starts at page 1
  const paged = usePagination(picked?.games ?? [], SEL_PAGE, picked?.title.startsWith('Jogos de') ? picked.title : 'list')
  return (
    <section className="panel chart-panel selection-panel">
      <div className="panel-head">
        <h2>{picked?.title ?? 'Seleção'}</h2>
        {picked && (
          <button className="btn btn-small btn-quiet" onClick={onClose}>
            Limpar seleção
          </button>
        )}
      </div>
      {!picked ? (
        <p className="sub">Clique numa barra da duração para ver os seus jogos, ou em pontos do gráfico e linhas dos jogadores para juntar vários aqui. Depois marque-os para o evento.</p>
      ) : (
        <>
          <table className="games compact">
            <thead>
              <tr>
                <th className="check-col">Evento</th>
                <th className="name-col">Jogo</th>
                <th className="w-players">Jogadores</th>
                <th className="num">Min</th>
                <th className="num">Compl.</th>
                <th className="num">Nota</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((g) => (
                <tr key={g.id} className={fitsNight(g, filters) ? 'fits' : ''}>
                  <td className="check-col">
                    <input type="checkbox" checked={inEvent.has(g.id)} onChange={() => onToggle(g)} aria-label={`${g.n} no evento`} />
                  </td>
                  <td className="name-col" title={g.n}>
                    <GameName g={g} />
                  </td>
                  <td>{fmtPlayers(g)}</td>
                  <td className="num">{g.t ?? '—'}</td>
                  <td className="num">{g.w ? fmtNum(g.w) : '—'}</td>
                  <td className="num">{g.r ? fmtNum(g.r) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination pager={paged.pager} />
        </>
      )}
    </section>
  )
}
