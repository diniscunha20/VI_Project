import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { FilterBar } from '../components/FilterBar'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import {
  AGE_RANGE,
  clock,
  EVENT_DURATION,
  eventDuration,
  eventFilters,
  eventStart,
  filterGames,
  fitsNight,
  fmtDate,
  fmtInt,
  fmtNum,
  fmtPlayers,
  parseClock,
  type Filters,
  type Game,
} from '../data'
import type { EventDetails, LibraryApi } from '../library'
import { useChartSelection } from '../selection'
import { ExplorePage } from './ExplorePage'
import { ComplexityView } from './ComplexityView'
import { DurationView } from './DurationView'
import { PlayersHeatmap } from './PlayersHeatmap'
import { ProgramEditor } from './ProgramEditor'
import { GameName } from './CollectionPage'

const PAGE = 25
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Create events, pick their games with the charts (only from the collection, ≤ 250 games) and run the tables.
 * "Ver tudo" (#explorar) shows the same charts with no event. Both views stay mounted, so switching keeps the
 * chosen event, the filters and the selection on each side.
 */
export function EventsPage({ lib, games, view, eventId = null }: {
  lib: LibraryApi
  games: Game[]
  view: 'evento' | 'tudo'
  /** `#eventos?id=…` (e.g. from Comparar eventos): open that event's Lista, showing only its games */
  eventId?: string | null
}) {
  const [selectedId, setSelectedId] = useState<string | null>(eventId)
  const [creating, setCreating] = useState(false)
  // lives here, not in the editor (which is keyed by event): switching events keeps Preparar / Lista / Programa
  const [tab, setTab] = useState<EventTab>(eventId ? 'list' : 'prepare')
  // the event opened from a link (its Lista starts on "Só os do evento"); bumped so the same event reopens that way
  const [linked, setLinked] = useState<{ id: string; n: number } | null>(eventId ? { id: eventId, n: 0 } : null)
  // a new id in the link while the page is open: follow it
  const [prevEventId, setPrevEventId] = useState(eventId)
  if (eventId !== prevEventId) {
    setPrevEventId(eventId)
    if (eventId) {
      setSelectedId(eventId)
      setTab('list')
      setLinked((l) => ({ id: eventId, n: (l?.n ?? 0) + 1 }))
    }
  }
  const pick = (id: string) => {
    setSelectedId(id)
    setLinked(null)
  }
  const ev = lib.events.find((e) => e.id === selectedId) ?? lib.events[0] ?? null
  const byEvent = view === 'evento'

  return (
    <>
      <div className="event-bar">
        <h1 className="event-bar-title">Eventos</h1>
        <nav className="segmented view-toggle" aria-label="Vista">
          <a href="#eventos" className={byEvent ? 'on' : ''} aria-current={byEvent ? 'page' : undefined}>
            Por evento
          </a>
          <a href="#explorar" className={!byEvent ? 'on' : ''} aria-current={!byEvent ? 'page' : undefined}>
            Ver tudo
          </a>
        </nav>
      </div>

      <div className="view-pane" hidden={byEvent}>
        <ExplorePage games={games} lib={lib} />
      </div>
      <div className="view-pane" hidden={!byEvent}>
        {/* same place as "Coleção | Todos os jogos" in Ver tudo: what the charts below are about */}
        {!creating && (
          <div className="explore-bar event-row">
            {/* a dropdown, not tabs: it holds any number of events without overflowing */}
            {ev && (
              <div className="event-picker">
                <label className="select-label">
                  <select aria-label="Evento" value={ev.id} onChange={(e) => pick(e.target.value)}>
                    {lib.events.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                        {e.date ? ` · ${fmtDate(e.date)}` : ''} ({e.gameIds.length} jogos)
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
            <button className="btn btn-small btn-primary" onClick={() => setCreating(true)}>
              + Novo evento
            </button>
          </div>
        )}
      {creating || !ev ? (
        <NewEventForm
          canCancel={!!ev}
          onCancel={() => setCreating(false)}
          onCreate={(details) => {
            pick(lib.createEvent(details))
            setTab('prepare') // a new event starts by choosing games with the charts
            setCreating(false)
          }}
        />
      ) : (
        <EventEditor
          key={linked?.id === ev.id ? `${ev.id}|link${linked.n}` : ev.id}
          lib={lib}
          eventId={ev.id}
          view={tab}
          setView={setTab}
          onlyEvent={linked?.id === ev.id}
        />
      )}
      </div>
    </>
  )
}

const AGE_OPTIONS = [AGE_RANGE.max, 4, 6, 8, 10, 12, 14, 16]
const today = () => new Date().toISOString().slice(0, 10)

/** Step 1 of planning: when, how long, how many people and for whom. The limits and the program start from here. */
function NewEventForm({ canCancel, onCancel, onCreate }: { canCancel: boolean; onCancel: () => void; onCreate: (d: EventDetails) => void }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState(today)
  const [start, setStart] = useState('16:00')
  const [duration, setDuration] = useState('120')
  const [people, setPeople] = useState('12')
  const [age, setAge] = useState(AGE_RANGE.max)

  return (
    <form
      className="panel new-event"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) {
          return
        }
        onCreate({ name: name.trim(), date: date || undefined, start: parseClock(start), duration: Number(duration), people: Number(people) || undefined, age })
      }}
    >
      <h2 className="panel-title">Novo evento</h2>
      <p className="sub">Quando é, quanto tempo dura e quem vem. Os limites dos jogos e o programa partem daqui, e pode mudá-los depois.</p>
      <div className="event-fields">
        <label className="field field-wide">
          <span>Nome</span>
          <input className="text-input" required autoFocus placeholder="ex.: Noite de jogos de festa" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Data</span>
          <input className="text-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Início</span>
          <input className="text-input" type="time" required value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span>Duração (min)</span>
          <input className="text-input" type="number" required {...EVENT_DURATION} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        <label className="field">
          <span>Pessoas esperadas</span>
          <input className="text-input" type="number" min="1" max="500" value={people} onChange={(e) => setPeople(e.target.value)} />
        </label>
        <label className="field">
          <span>Participante mais novo</span>
          <select className="text-input" value={age} onChange={(e) => setAge(Number(e.target.value))}>
            {AGE_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {a >= AGE_RANGE.max ? 'Só adultos' : `${a} anos`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="toolbar new-event-actions">
        <button className="btn btn-primary" type="submit" disabled={!name.trim()}>
          Criar e escolher jogos
        </button>
        {canCancel && (
          <button className="btn" type="button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}

/** A field that saves on blur or Enter, so a half-typed time or number never reaches the event. */
function DetailInput({ label, value, onSave, ...input }: { label: string; value: string; onSave: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [draft, setDraft] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setDraft(value)
  }
  return (
    <label className="detail">
      <span>{label}</span>
      <input
        className="text-input"
        {...input}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => (e.target.checkValidity() && draft !== value ? onSave(draft) : setDraft(value))}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  )
}

type EventTab = 'prepare' | 'list' | 'program'

/**
 * One event: its details and limits, and the three tabs — Preparar (linked charts), Lista (table) and
 * Programa (tables over the evening). Every change is saved to the event through lib.
 */
function EventEditor({ lib, eventId, view, setView, onlyEvent = false }: {
  lib: LibraryApi
  eventId: string
  view: EventTab
  setView: (t: EventTab) => void
  /** start the Lista on "Só os do evento" */
  onlyEvent?: boolean
}) {
  const ev = lib.events.find((e) => e.id === eventId)!
  // each event keeps its own limits
  const filters = useMemo(() => eventFilters(ev), [ev])
  const setFilters = useCallback((f: Filters) => lib.setEventFilters(eventId, f), [lib, eventId])
  // "Limpar" goes back to what the event's details suggest; the age comes from who's coming, so it stays
  const defaults = useMemo(() => ({ ...eventFilters({ ...ev, filters: undefined }), age: filters.age }), [ev, filters.age])
  const start = eventStart(ev)
  const duration = eventDuration(ev)
  // the event can't get shorter than its busiest table
  const byId = useMemo(() => new Map(lib.owned.map((g) => [g.id, g])), [lib.owned])
  const busiest = Math.max(EVENT_DURATION.min, ...(ev.program?.tables ?? []).map((t) => t.gameIds.reduce((s, id) => s + (byId.get(id)?.t ?? 0), 0)))
  // sliders update on every drag step: charts render from a deferred copy so the thumb stays responsive
  const shown = useDeferredValue(filters)
  const [name, setName] = useState(ev.name)
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState('')
  const [onlyIn, setOnlyIn] = useState(onlyEvent)
  const inEvent = useMemo(() => new Set(ev.gameIds), [ev.gameIds])
  const nFit = lib.owned.filter((g) => inEvent.has(g.id) && fitsNight(g, shown)).length

  // BGG themes present in the collection, most common first — a helper to find games, not a rule
  const themes = useMemo(() => {
    const n = new Map<string, number>()
    for (const g of lib.owned) {
      for (const c of g.c) {
        n.set(c, (n.get(c) ?? 0) + 1)
      }
    }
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
    if (n && n !== ev.name) {
      lib.updateEvent(ev.id, { name: n })
    } else {
      setName(ev.name)
    }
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
      <div className="event-details">
        <DetailInput label="Data" type="date" value={ev.date ?? ''} onSave={(v) => lib.updateEvent(ev.id, { date: v || undefined })} />
        <DetailInput label="Início" type="time" required value={clock(start)} onSave={(v) => lib.updateEvent(ev.id, { start: parseClock(v) })} />
        <DetailInput
          label="Duração (min)"
          type="number"
          required
          {...EVENT_DURATION}
          min={busiest}
          title={busiest > EVENT_DURATION.min ? `Pelo menos ${busiest} min: é o que já está marcado na mesa mais cheia` : undefined}
          value={String(duration)}
          onSave={(v) => lib.updateEvent(ev.id, { duration: Number(v) })}
        />
        <span className="detail-until">até às {clock(start + duration)}</span>
        <DetailInput label="Pessoas" type="number" min="1" max="500" value={ev.people ? String(ev.people) : ''} placeholder="—" onSave={(v) => lib.updateEvent(ev.id, { people: Number(v) || undefined })} />
      </div>

      {view === 'program' ? <ProgramEditor event={ev} owned={lib.owned} save={(program) => lib.setProgram(ev.id, program)} />
      : view === 'prepare' ? <PrepareCharts owned={lib.owned} filters={filters} defaults={defaults} shown={shown} setFilters={setFilters} eventName={ev.name} inEvent={inEvent} onToggle={(g) => toggle(g.id)} />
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
function PrepareCharts({ owned, filters, defaults, shown, setFilters, eventName, inEvent, onToggle }: {
  owned: Game[]
  filters: Filters
  defaults: Filters
  shown: Filters
  setFilters: (f: Filters) => void
  eventName: string
  inEvent: Set<number>
  onToggle: (g: Game) => void
}) {
  const pool = useMemo(() => filterGames(owned, shown), [owned, shown])
  // the event's games, all of them: one added on purpose stays listed even when a limit leaves it out
  const eventPool = useMemo(() => owned.filter((g) => inEvent.has(g.id)), [owned, inEvent])
  // one selection shared by all four panels (brushing & linking): any chart sets it, every chart highlights it
  const byId = useMemo(() => new Map(owned.map((g) => [g.id, g])), [owned])
  const sel = useChartSelection({ pool, byId, counted: eventPool })
  const { bin, pickedIds, pickedGames, picked, highlight, onSelect, onPick } = sel

  return (
    <>
      <FilterBar filters={filters} defaults={defaults} onChange={setFilters} />
      {pool.length === 0 ? (
        <div className="panel status">Nenhum jogo corresponde a estes filtros. Experimente “Limpar”.</div>
      ) : (
        <div className="prepare-grid">
          <DurationView games={pool} filters={shown} selected={bin} onSelect={onSelect} highlight={highlight} />
          <ComplexityView
            games={pool}
            filters={shown}
            eventIds={inEvent}
            pickedIds={pickedIds}
            onPick={onPick}
            highlight={highlight}
            region={sel.region}
            onRegion={sel.onRegion}
          />
          <Selection picked={picked} filters={shown} inEvent={inEvent} onToggle={onToggle} onClose={sel.clear} />
          {inEvent.size === 0 && !pickedGames.length ? (
            <div className="panel status">Este evento ainda não tem jogos. Marque-os na seleção ao lado.</div>
          ) : (
            // picked candidates on top, the event's games below: does the candidate fill a gap?
            <PlayersHeatmap
              games={eventPool}
              filters={shown}
              scope={` · ${eventName}`}
              pickedIds={pickedIds}
              onPick={onPick}
              pinned={pickedGames}
              highlight={highlight}
              count={sel.count}
              onCount={sel.onCount}
              keepAll
            />
          )}
        </div>
      )}
    </>
  )
}

const SEL_PAGE = 5

/** What was clicked in a chart. In an event, a checkbox per game is the one place where games enter or leave it;
 *  elsewhere `action` replaces that column (e.g. the collection status when exploring). */
export function Selection({ picked, filters, inEvent, onToggle, onClose, action, hint }: {
  picked: { title: string; games: Game[] } | null
  filters: Filters
  inEvent?: Set<number>
  onToggle?: (g: Game) => void
  onClose: () => void
  action?: { label: string; render: (g: Game) => React.ReactNode }
  hint?: string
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
        <p className="sub">{hint ?? 'Clique numa barra da duração, arraste uma região no gráfico de complexidade, clique num “Bons para N” ou em pontos e linhas para juntar jogos. A seleção destaca-se em todos os gráficos; depois marque-os para o evento.'}</p>
      ) : (
        <>
          <table className="games compact">
            <thead>
              <tr>
                <th className={action ? 'action-col' : 'check-col'}>{action?.label ?? 'Evento'}</th>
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
                  {action ? (
                    <td className="action-col">{action.render(g)}</td>
                  ) : (
                    <td className="check-col">
                      <input type="checkbox" checked={!!inEvent?.has(g.id)} onChange={() => onToggle?.(g)} aria-label={`${g.n} no evento`} />
                    </td>
                  )}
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
