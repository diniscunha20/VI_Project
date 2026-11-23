import { useMemo, useState } from 'react'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { fmtInt, fmtNum, fmtPlayers } from '../data'
import type { LibraryApi } from '../library'
import { ProgramEditor } from './ProgramEditor'
import { GameName } from './CollectionPage'

const PAGE = 25
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Create themed nights and pick their games — only from the collection (≤ 250 games). */
export function EventsPage({ lib, onShow }: { lib: LibraryApi; onShow: (eventId: string) => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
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
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Os meus eventos</h2>
            <p className="sub">Escolha os jogos de cada evento e organize as partidas por mesa.</p>
          </div>
        </div>
        <div className="event-bar">
          {lib.events.length > 0 && (
            <div className="segmented wrap" role="tablist" aria-label="Eventos">
              {lib.events.map((e) => (
                <button
                  key={e.id}
                  role="tab"
                  aria-selected={e.id === ev?.id}
                  className={e.id === ev?.id ? 'on' : ''}
                  onClick={() => setSelectedId(e.id)}
                >
                  {e.name} <span className="count">{e.gameIds.length}</span>
                </button>
              ))}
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
      </section>

      {ev ? <EventEditor key={ev.id} lib={lib} eventId={ev.id} onShow={onShow} /> : <div className="panel status">Ainda não há eventos. Crie o primeiro acima.</div>}
    </>
  )
}

function EventEditor({ lib, eventId, onShow }: { lib: LibraryApi; eventId: string; onShow: (eventId: string) => void }) {
  const ev = lib.events.find((e) => e.id === eventId)!
  const [view, setView] = useState<'games' | 'program'>('program')
  const [name, setName] = useState(ev.name)
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState('')
  const [onlyIn, setOnlyIn] = useState(false)
  const inEvent = useMemo(() => new Set(ev.gameIds), [ev.gameIds])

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
          <span className="sub">
            {fmtInt(ev.gameIds.length)} jogos no evento · {fmtInt(lib.owned.length)} na coleção
          </span>
        </div>
        <div className="toolbar">
          <button className="btn btn-small" disabled={!ev.gameIds.length} onClick={() => onShow(ev.id)}>
            Ver nos gráficos
          </button>
          <button
            className="btn btn-small btn-quiet"
            onClick={() => confirm(`Apagar o evento “${ev.name}”? Os jogos continuam na coleção.`) && lib.deleteEvent(ev.id)}
          >
            Apagar evento
          </button>
        </div>
      </div>

      <div className="segmented program-tabs" aria-label="Vista do evento">
        <button aria-pressed={view === 'games'} className={view === 'games' ? 'on' : ''} onClick={() => setView('games')}>Jogos do evento</button>
        <button aria-pressed={view === 'program'} className={view === 'program' ? 'on' : ''} onClick={() => setView('program')}>Programa</button>
      </div>
      {view === 'program' ? <ProgramEditor event={ev} owned={lib.owned} save={(program) => lib.setProgram(ev.id, program)} /> : <>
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
