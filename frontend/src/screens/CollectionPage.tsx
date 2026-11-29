import { useDeferredValue, useMemo, useState } from 'react'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { CAPACITY, gameUrl, fmtInt, fmtNum, fmtPlayers, type Game } from '../data'
import type { LibraryApi } from '../library'
import { Meter } from '../components/Meter'
import { CoverageMatrix } from './CoverageMatrix'

const RESULTS_PAGE = 15
const SHELF_PAGE = 25
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

type SortKey = 'n' | 'r' | 't' | 'w'
type CatSortKey = 'v' | 'n' | 'r'
const CAT_SORTS: { key: CatSortKey; label: string }[] = [
  { key: 'v', label: 'Mais votados' },
  { key: 'r', label: 'Nota' },
  { key: 'n', label: 'Nome' },
]
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'n', label: 'Nome' },
  { key: 'r', label: 'Nota' },
  { key: 't', label: 'Duração' },
  { key: 'w', label: 'Complexidade' },
]

/** The shelf (games Carlos owns) plus the full BGG catalogue to add from — both paginated, so 13k rows never render at once. */
export function CollectionPage({ games, lib }: { games: Game[]; lib: LibraryApi }) {
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query)
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<SortKey>('n')
  const [catSort, setCatSort] = useState<CatSortKey>('v')
  const [hideOwned, setHideOwned] = useState(false)
  const full = lib.owned.length >= CAPACITY

  // normalise names once, not on every keystroke
  const names = useMemo(() => new Map(games.map((g) => [g.id, norm(g.n)])), [games])
  const results = useMemo(() => {
    const t = norm(q.trim())
    const rows = games.filter((g) => (!t || names.get(g.id)!.includes(t)) && (!hideOwned || !lib.ownedIds.has(g.id)))
    return rows.sort((a, b) => (catSort === 'n' ? a.n.localeCompare(b.n) : (b[catSort] ?? 0) - (a[catSort] ?? 0)))
  }, [games, names, q, catSort, hideOwned, lib.ownedIds])

  const eventsOf = useMemo(() => {
    const m = new Map<number, string[]>()
    for (const e of lib.events) {
      for (const id of e.gameIds) {
        m.set(id, [...(m.get(id) ?? []), e.name])
      }
    }
    return m
  }, [lib.events])

  const shelf = useMemo(() => {
    const t = norm(filter.trim())
    const rows = t ? lib.owned.filter((g) => norm(g.n).includes(t)) : [...lib.owned]
    return rows.sort((a, b) => (sort === 'n' ? a.n.localeCompare(b.n) : (b[sort] ?? 0) - (a[sort] ?? 0)))
  }, [lib.owned, filter, sort])

  // a new query / filter / sort goes back to page 1; adding or removing a game keeps the page
  const found = usePagination(results, RESULTS_PAGE, `${q}|${catSort}|${hideOwned}`)
  const shelfPage = usePagination(shelf, SHELF_PAGE, `${filter}|${sort}`)

  return (
    <>
      {/* the question first (where are the gaps?), then the shelf and the catalogue to fill them */}
      <CoverageMatrix owned={lib.owned} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Catálogo BGG · {fmtInt(games.length)} jogos</h2>
            <p className="sub">Todos os jogos do dataset, para adicionar à coleção. Os eventos usam os jogos da coleção.</p>
          </div>
          <Capacity n={lib.owned.length} />
        </div>
        <div className="toolbar picker-filters">
          <input
            className="text-input search"
            type="search"
            placeholder="Procurar pelo nome, p.ex. Dixit"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="segmented small" role="radiogroup" aria-label="Ordenar catálogo por">
            {CAT_SORTS.map((s) => (
              <button key={s.key} role="radio" aria-checked={catSort === s.key} className={catSort === s.key ? 'on' : ''} onClick={() => setCatSort(s.key)}>
                {s.label}
              </button>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={hideOwned} onChange={(e) => setHideOwned(e.target.checked)} /> Esconder os da coleção
          </label>
        </div>
        {full && <p className="note accent">Prateleira cheia: retire um jogo para adicionar outro.</p>}
        <table className="games">
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Jogadores</th>
              <th className="num">Duração</th>
              <th className="num">Complexidade</th>
              <th className="num">Nota</th>
              <th className="num">Votos</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {found.rows.map((g) => {
              const has = lib.ownedIds.has(g.id)
              return (
                <tr key={g.id}>
                  <td>
                    <GameName g={g} />
                  </td>
                  <td>{fmtPlayers(g)}</td>
                  <td className="num">{g.t ? `${g.t} min` : '—'}</td>
                  <td className="num">{g.w ? fmtNum(g.w) : '—'}</td>
                  <td className="num">{g.r ? fmtNum(g.r) : '—'}</td>
                  <td className="num">{fmtInt(g.v)}</td>
                  <td className="num">
                    {has ? (
                      <span className="muted">Na coleção</span>
                    ) : (
                      <button className="btn btn-small" disabled={full} onClick={() => lib.addGame(g.id)}>
                        Adicionar
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
            {results.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Nenhum jogo encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination pager={found.pager} />
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Jogos na coleção · {fmtInt(lib.owned.length)}</h2>
          <div className="toolbar">
            <input
              className="text-input"
              type="search"
              placeholder="Filtrar a coleção"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <div className="segmented small" role="radiogroup" aria-label="Ordenar por">
              {SORTS.map((s) => (
                <button key={s.key} role="radio" aria-checked={sort === s.key} className={sort === s.key ? 'on' : ''} onClick={() => setSort(s.key)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <table className="games">
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Jogadores</th>
              <th className="num">Duração</th>
              <th className="num">Complexidade</th>
              <th className="num">Nota</th>
              <th>Eventos</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shelfPage.rows.map((g) => (
              <tr key={g.id}>
                <td>
                  <GameName g={g} />
                </td>
                <td>{fmtPlayers(g)}</td>
                <td className="num">{g.t ? `${g.t} min` : '—'}</td>
                <td className="num">{g.w ? fmtNum(g.w) : '—'}</td>
                <td className="num">{g.r ? fmtNum(g.r) : '—'}</td>
                <td className="muted">{eventsOf.get(g.id)?.join(', ') ?? '—'}</td>
                <td className="num">
                  <button
                    className="btn btn-small btn-quiet"
                    onClick={() => {
                      const evs = eventsOf.get(g.id)
                      if (!evs || confirm(`Retirar “${g.n}” da coleção? Também sai de: ${evs.join(', ')}.`)) {
                        lib.removeGame(g.id)
                      }
                    }}
                  >
                    Retirar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination pager={shelfPage.pager} />
      </section>
    </>
  )
}

export function GameName({ g }: { g: Game }) {
  return (
    <>
      <a href={gameUrl(g)} onClick={e => e.stopPropagation()}>
        {g.n}
      </a>
      {g.y ? <span className="muted"> ({g.y})</span> : null}
    </>
  )
}

function Capacity({ n }: { n: number }) {
  return (
    <div className="capacity" title={`${n} de ${CAPACITY} lugares ocupados`}>
      <span>
        <b>{fmtInt(n)}</b> / {CAPACITY} lugares
      </span>
      <Meter className="capacity-bar" value={n} max={CAPACITY} height={5} />
    </div>
  )
}
