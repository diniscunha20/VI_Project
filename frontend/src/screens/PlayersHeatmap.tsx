import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { anyPlayers, bggUrl, fitsNight, fmtNum, type Filters, type Game } from '../data'

const COLS = [1, 2, 3, 4, 5, 6, 7, 8] // 8 = 8+
const LEVEL = ['não recomendado', 'recomendado', 'melhor'] // BGG poll: Not recommended / Recommended / Best
const PAGE = 10

const colLabel = (c: number) => (c === 8 ? '8+' : `${c}`)
const inBox = (g: Game, c: number) => g.p0 != null && g.p1 != null && g.p0 <= c && (c === 8 ? g.p1 >= 8 : g.p1 >= c)
const level = (g: Game, c: number) => (inBox(g, c) ? (g.b![c - 1] ?? null) : null)

/** "3–4", "2, 5", "—": the counts the BGG community voted best. */
function bestWith(g: Game): string {
  const best = COLS.filter((c) => level(g, c) === 2)
  if (!best.length) return '—'
  const runs: number[][] = []
  for (const c of best) {
    const last = runs[runs.length - 1]
    if (last && c === last[last.length - 1] + 1) last.push(c)
    else runs.push([c])
  }
  return runs.map((r) => (r.length > 1 ? `${colLabel(r[0])}–${colLabel(r[r.length - 1])}` : colLabel(r[0]))).join(', ')
}

export function PlayersHeatmap({ games, filters, scope }: { games: Game[]; filters: Filters; scope: string }) {
  const any = anyPlayers(filters)
  const picked = (c: number) => !any && c >= filters.minPlayers && c <= filters.maxPlayers
  const pickedCols = COLS.filter(picked)
  // with a player range chosen, games that play best at those counts come first; then by rating
  const score = (g: Game) => pickedCols.reduce((s, c) => s + (level(g, c) ?? -1), 0)
  const rows = games
    .filter((g) => g.b && fitsNight(g, filters))
    .sort((a, b) => score(b) - score(a) || (b.r ?? 0) - (a.r ?? 0))
  // any filter change goes back to page 1
  const paged = usePagination(rows, PAGE, JSON.stringify(filters))

  return (
    <section className="panel chart-panel">
      <h2>
        Jogadores ideais · {rows.length} jogos{scope} que cabem na noite
      </h2>
      <p className="sub">
        Votação da comunidade BGG por nº de jogadores.
        {any ? ' Ordenado por nota.' : ` Ordenado pelo melhor para ${pickedCols.map(colLabel).join(', ')} jogadores.`}
      </p>
      {rows.length === 0 ? (
        <p className="status">Nenhum jogo cabe na noite.</p>
      ) : (
        <>
          <table className="heatmap">
            <thead>
              <tr>
                <th className="hm-game">Jogo</th>
                {COLS.map((c) => (
                  <th key={c} className={`hm-col${picked(c) ? ' picked' : ''}`}>
                    {colLabel(c)}
                  </th>
                ))}
                <th className="hm-best">Melhor com</th>
                <th className="hm-rating">Nota</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((g) => (
                <tr key={g.id}>
                  <th className="hm-game" scope="row">
                    <a href={bggUrl(g)} target="_blank" rel="noreferrer">
                      {g.n}
                    </a>
                  </th>
                  {COLS.map((c) => {
                    const v = level(g, c)
                    const what = v == null ? 'fora da caixa ou sem votos' : LEVEL[v]
                    return (
                      <td
                        key={c}
                        className={`hm-cell${picked(c) ? ' picked' : ''}`}
                        title={`${g.n} · ${colLabel(c)} jogadores: ${what}`}
                      >
                        <span className={v == null ? 'lv-none' : `lv-${v}`} aria-label={what} />
                      </td>
                    )
                  })}
                  <td className="hm-best">{bestWith(g)}</td>
                  <td className="hm-rating">{g.r ? fmtNum(g.r) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination pager={paged.pager} />
        </>
      )}
      <div className="legend">
        <span>
          <i className="sw lv-2" /> melhor
        </span>
        <span>
          <i className="sw lv-1" /> recomendado
        </span>
        <span>
          <i className="sw lv-0" /> não recomendado
        </span>
        <span>
          <i className="sw lv-none" /> fora da caixa / sem votos
        </span>
        <span>
          <i className="sw sw-picked" /> nº de jogadores escolhido
        </span>
      </div>
    </section>
  )
}
