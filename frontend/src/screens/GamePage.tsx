import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { esc, hatchPattern, hideTip, one, POLL_FILL, showTip, transition, useWidth } from '../chart'
import { CAPACITY, bestCounts, bggUrl, eventFilters, fitsNight, fmtCounts, fmtKinds, fmtInt, fmtNum, fmtPlayerCount, fmtPlayers, gameUrl, PLAYER_COUNTS, pollLevel, type Game } from '../data'
import type { LibraryApi } from '../library'
import { compareUrl, similarGames } from '../similar'

const LANGUAGE: Record<string, string> = {
  No: 'Sem texto',
  Some: 'Pouco texto',
  Moderate: 'Texto moderado',
  Extensive: 'Muito texto',
  Unplayable: 'Depende do idioma',
}
const POLL_LABEL = ['não recomendado', 'recomendado', 'melhor']

function Cover({ game }: { game: Game }) {
  const [cover, setCover] = useState(game.thumbnail)
  useEffect(() => {
    if (!game.picture) {
      return
    }
    const controller = new AbortController()
    fetch(`/bgg-cover/${game.picture}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          return
        }
        const url = (await response.json()).images?.medium?.url
        if (!controller.signal.aborted && typeof url === 'string' && url.startsWith('https://cf.geekdo-images.com/')) {
          setCover(url)
        }
      })
      .catch(() => {
        /* Keep the catalogue thumbnail if the image service is offline. */
      })
    return () => controller.abort()
  }, [game.picture])

  return (
    <div className="game-cover">
      {cover ? (
        <img src={cover} alt={`Capa de ${game.n}`} onError={() => setCover(cover === game.thumbnail ? null : game.thumbnail)} />
      ) : (
        <span aria-label="Sem capa">{game.n.slice(0, 1)}</span>
      )}
    </div>
  )
}

/** The game's identity and Carlos's decision in one place: facts on the left, collection status on the right. */
function Hero({ game, lib }: { game: Game; lib: LibraryApi }) {
  const owned = lib.ownedIds.has(game.id)
  const full = lib.owned.length >= CAPACITY
  const events = lib.events.filter((e) => e.gameIds.includes(game.id))
  const facts = [
    { label: 'Jogadores', value: game.p0 && game.p1 ? fmtPlayers(game) : '—' },
    { label: 'Duração', value: game.t ? `${game.t} min` : '—' },
    { label: 'Complexidade', value: game.w ? fmtNum(game.w) : '—', unit: '/ 5' },
    { label: 'Nota BGG', value: game.r ? fmtNum(game.r) : '—', unit: '/ 10' },
  ]
  const meta = [
    game.minAge && `${game.minAge}+ anos`,
    game.languageDependence && LANGUAGE[game.languageDependence],
    `${fmtInt(game.v)} votos`,
    game.owners && `${fmtInt(game.owners)} donos no BGG`,
    game.wishlist && `${fmtInt(game.wishlist)} em wishlists`,
  ].filter(Boolean)

  return (
    <section className="panel game-hero">
      <Cover game={game} />
      <div className="game-hero-main">
        <dl className="game-kpis">
          {facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>
                {f.value}
                {f.unit && f.value !== '—' && <span> {f.unit}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <PlayerCells game={game} />
        <p className="game-meta">{meta.join(' · ')}</p>
        {game.c.length > 0 && (
          <ul className="tags" aria-label="Categorias">
            {game.c.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {!!game.mechanics?.length && (
          <ul className="tags tags-quiet" aria-label="Mecânicas">
            {game.mechanics.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </div>
      <aside className="game-status">
        <div className={`status-pill${owned ? ' on' : ''}`}>{owned ? 'Na coleção' : 'Fora da coleção'}</div>
        {owned ? (
          <>
            <GameEvents game={game} lib={lib} />
            <button
              className="btn btn-small btn-quiet"
              onClick={() =>
                (!events.length || confirm(`Retirar “${game.n}” da coleção? Também sai de: ${events.map((e) => e.name).join(', ')}.`)) &&
                lib.removeGame(game.id)
              }
            >
              Retirar da coleção
            </button>
          </>
        ) : (
          <>
            <p className="note">{full ? 'Prateleira cheia: retire um jogo primeiro.' : `${CAPACITY - lib.owned.length} lugares livres na prateleira.`}</p>
            <button className="btn btn-small" disabled={full} onClick={() => lib.addGame(game.id)}>
              Adicionar à coleção
            </button>
          </>
        )}
        <a className="btn btn-small game-compare" href={compareUrl(game)}>
          Encontrar parecidos
        </a>
        <a className="game-bgg" href={bggUrl(game)} target="_blank" rel="noreferrer">
          Ver no BoardGameGeek ↗
        </a>
      </aside>
    </section>
  )
}

/** Which events the game is in (each removable) and a menu to add it to another one. Only for owned games. */
function GameEvents({ game, lib }: { game: Game; lib: LibraryApi }) {
  const inEvents = lib.events.filter((e) => e.gameIds.includes(game.id))
  const others = lib.events.filter((e) => !e.gameIds.includes(game.id))
  const add = (id: string) => {
    const ev = lib.events.find((e) => e.id === id)
    if (ev) {
      lib.setEventGames(ev.id, [...ev.gameIds, game.id])
    }
  }

  if (!lib.events.length) {
    return (
    <p className="note">
      Ainda não há eventos. <a href="#eventos">Criar um evento</a>
    </p>
  )
  }
  return (
    <div className="game-events">
      {inEvents.length ? (
        <ul className="event-chips" aria-label="Eventos com este jogo">
          {inEvents.map((e) => (
            <li key={e.id}>
              {e.name}
              <button type="button" aria-label={`Tirar de ${e.name}`} title={`Tirar de ${e.name}`} onClick={() => lib.setEventGames(e.id, e.gameIds.filter((id) => id !== game.id))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">Ainda não está em nenhum evento.</p>
      )}
      {others.length > 0 && (
        // a select that acts on choice and resets: one control for any number of events
        <select className="text-input event-add" aria-label="Adicionar a um evento" value="" onChange={(e) => add(e.target.value)}>
          <option value="" disabled>
            + Adicionar a um evento…
          </option>
          {others.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {fitsNight(game, eventFilters(e)) ? '' : ' · fora dos limites'}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

/** Compact 1–8+ row (same colours as the "Jogadores ideais" heatmap): the number sits in its cell. */
function PlayerCells({ game }: { game: Game }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const hasPoll = !!(game.b ?? game.exactPoll)

  useEffect(() => {
    if (!svgRef.current || !hasPoll) {
      return
    }
    const W = 30
    const GAP = 3
    const H = 26
    const lvl = (c: number) => pollLevel(game, c)
    const svg = d3
      .select(svgRef.current)
        .attr('width', PLAYER_COUNTS.length * (W + GAP) - GAP)
        .attr('height', H)
    const hatch = hatchPattern(svg, 'players')
    const cell = svg
      .selectAll<SVGGElement, number>('g.pc')
        .data(PLAYER_COUNTS)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'pc')
          g.append('rect').attr('width', W).attr('height', H).attr('rx', 3)
          g.append('text')
            .attr('x', W / 2)
            .attr('y', H / 2 + 4)
            .attr('text-anchor', 'middle')
          return g
        })
          .attr('transform', (_, i) => `translate(${i * (W + GAP)},0)`)
    cell
      .select('rect')
        .attr('fill', (c) => {
          const v = lvl(c)
          return v == null ? hatch : POLL_FILL[v]
        })
        .attr('class', (c) => (lvl(c) == null ? 'none' : ''))
    cell
      .select('text')
        .attr('class', (c) => `lv-text-${lvl(c) ?? 'none'}`)
        .text(fmtPlayerCount)
    cell
      .on('mousemove', (ev: MouseEvent, c) => {
        const v = lvl(c)
        showTip(tipRef.current!, wrapRef.current!, ev, `<div class="tip-row"><span>${fmtPlayerCount(c)} jogadores</span><b>${v == null ? 'fora da caixa' : POLL_LABEL[v]}</b></div>`)
      })
      .on('mouseleave', () => hideTip(tipRef.current))
  }, [game, hasPoll])

  if (!hasPoll) {
    return null
  }
  return (
    <div className="hero-players">
      <div className="hero-players-label">
        Melhor com <b>{fmtCounts(bestCounts(game))}</b>
        <span className="muted"> jogadores</span>
      </div>
      <div className="chart-wrap player-cells-wrap" ref={wrapRef}>
        <svg ref={svgRef} className="player-cells-svg" role="img" aria-label="Votação BGG por nº de jogadores" />
        <div className="tooltip" ref={tipRef} />
      </div>
      <div className="player-key">
        <span><i className="lv-2" /> melhor</span>
        <span><i className="lv-1" /> recomendado</span>
        <span><i className="lv-0" /> não</span>
      </div>
    </div>
  )
}

type Metric = {
  key: 'r' | 'w' | 't'
  label: string
  domain: (vals: number[]) => [number, number]
  fmt: (v: number) => string
  /** how the game ranks against the compared group ("da coleção", "do evento"…), phrased for Carlos */
  rank: (below: number, of: string) => string
}
const DURATION_CAP = 240
const METRICS: Metric[] = [
  {
    key: 'r',
    label: 'Nota BGG',
    domain: (v) => [Math.floor(Math.min(...v, 6) * 2) / 2, Math.ceil(Math.max(...v, 8) * 2) / 2],
    fmt: (v) => fmtNum(v),
    rank: (p, of) => `melhor que ${p}% ${of}`,
  },
  {
    key: 'w',
    label: 'Complexidade',
    domain: () => [1, 5],
    fmt: (v) => fmtNum(v),
    rank: (p, of) => `mais pesado que ${p}% ${of}`,
  },
  {
    key: 't',
    label: 'Duração',
    domain: () => [0, DURATION_CAP],
    fmt: (v) => (v >= DURATION_CAP ? `${DURATION_CAP}+ min` : `${v} min`),
    rank: (p, of) => `mais longo que ${p}% ${of}`,
  },
]
const STRIP_H = 46
const PAD = { left: 8, right: 8 }
const HIT = 14 // px: hover/click only snaps to a dot this close to the pointer

/** What the game is compared with: always games Carlos owns, all of them or a subset. */
type CompareRef = { value: string; label: string; of: string; others: Game[]; empty: string }

function compareRefs(game: Game, lib: LibraryApi): CompareRef[] {
  const owned = lib.owned.filter((g) => g.id !== game.id)
  return [
    { value: 'colecao', label: 'a coleção', of: 'da coleção', others: owned, empty: 'A coleção não tem outros jogos.' },
    ...lib.events.map((ev) => {
      const ids = new Set(ev.gameIds)
      return {
        value: `evento:${ev.id}`,
        label: `o evento “${ev.name}”`,
        of: 'do evento',
        others: owned.filter((g) => ids.has(g.id)),
        empty: `O evento “${ev.name}” não tem outros jogos.`,
      }
    }),
    ...game.c.map((c) => ({
      value: `categoria:${c}`,
      label: `a categoria ${c}`,
      of: 'da categoria',
      others: owned.filter((g) => g.c.includes(c)),
      empty: `Não há outros jogos de ${c} na coleção.`,
    })),
  ]
}

/** Where the game sits among a group of owned games: every game is a faint dot, the median a tick. */
function CollectionCompare({ game, lib }: { game: Game; lib: LibraryApi }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [choice, setChoice] = useState('colecao')
  const refs = useMemo(() => compareRefs(game, lib), [game, lib])
  // a deleted event falls back to the whole collection
  const cur = refs.find((r) => r.value === choice) ?? refs[0]
  const events = refs.filter((r) => r.value.startsWith('evento:'))
  const cats = refs.filter((r) => r.value.startsWith('categoria:'))
  const others = cur.others

  return (
    <section className="panel">
      <div className="panel-head">
        <label className="select-label compare-title">
          <h2 className="panel-title">Comparado com</h2>
          <select value={cur.value} onChange={(e) => setChoice(e.target.value)}>
            <option value="colecao">a coleção ({fmtInt(refs[0].others.length)})</option>
            {events.length > 0 && (
              <optgroup label="Eventos">
                {events.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label} ({fmtInt(r.others.length)})
                  </option>
                ))}
              </optgroup>
            )}
            {cats.length > 0 && (
              <optgroup label="Mesma categoria, na coleção">
                {cats.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label} ({fmtInt(r.others.length)})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <div className="compare-key">
          <span><i className="k-game" /> este jogo</span>
          <span><i className="k-median" /> mediana</span>
          <span><i className="k-dot" /> {fmtInt(others.length)} jogos {cur.of}</span>
        </div>
      </div>
      <div ref={ref} className="compare">
        {others.length === 0 ? (
          <p className="note">{cur.empty}</p>
        ) : (
          width > 0 &&
          METRICS.map((m) => <CompareStrip key={m.key} metric={m} game={game} others={others} of={cur.of} width={width} />)
        )}
      </div>
    </section>
  )
}

/**
 * Strip plot of one metric (rating, complexity or duration): every compared game is a grey dot,
 * the median a tick and this game the orange dot, with its percentile written above.
 * metric: what to plot; game: this game; others: the games it is compared with; of: their label; width: px.
 */
function CompareStrip({ metric: m, game, others, of, width }: { metric: Metric; game: Game; others: Game[]; of: string; width: number }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const value = game[m.key]
  const below = useMemo(() => {
    const vals = others.map((g) => g[m.key]).filter((v): v is number => v != null && v > 0)
    return value != null && vals.length ? Math.round((100 * vals.filter((v) => v < value).length) / vals.length) : null
  }, [others, m, value])

  useEffect(() => {
    if (!svgRef.current || !width) {
      return
    }
    const cap = (v: number) => (m.key === 't' ? Math.min(v, DURATION_CAP) : v)
    const withValue = others.filter((g) => g[m.key] != null && g[m.key]! > 0)
    const vals = withValue.map((g) => cap(g[m.key]!))
    const [d0, d1] = m.domain(value != null ? [...vals, value] : vals)
    const x = d3.scaleLinear().domain([d0, d1]).range([PAD.left, width - PAD.right]).clamp(true)
    // deterministic vertical jitter so overlapping dots stay visible
    const jitter = (id: number) => 10 + (((id * 2654435761) % 1000) / 1000) * (STRIP_H - 20)
    const pts = withValue.map((g) => ({ g, x: x(cap(g[m.key]!)), y: jitter(g.id) }))
    const median = d3.median(vals)

    const svg = d3.select(svgRef.current).attr('width', width).attr('height', STRIP_H + 18)
    const t = transition(svg, 400)

    one(svg, 'g', 'axis cs-axis')
      .attr('transform', `translate(0,${STRIP_H})`)
      .call(
        d3
          .axisBottom(x)
          .ticks(m.key === 't' ? 6 : 5)
          .tickSize(0)
          .tickPadding(6)
          .tickFormat((v) => (m.key === 't' ? (+v >= DURATION_CAP ? `${v}+` : `${v}`) : fmtNum(+v, Number.isInteger(+v) ? 0 : 1))),
      )
      .call((g) => g.select('.domain').attr('class', 'domain compare-base'))

    one(svg, 'g', 'cs-dots')
      .selectAll<SVGCircleElement, (typeof pts)[number]>('circle')
      .data(pts, (p) => p.g.id)
      .join((enter) => enter.append('circle').attr('class', 'compare-dot').attr('r', 3).attr('cy', (p) => p.y).attr('cx', (p) => p.x))
        .transition(t)
        .attr('cx', (p) => p.x)
        .attr('cy', (p) => p.y)

    one(svg, 'line', 'compare-median')
      .attr('y1', 4)
      .attr('y2', STRIP_H)
      .style('display', median == null ? 'none' : '')
      .transition(t)
      .attr('x1', x(median ?? 0))
      .attr('x2', x(median ?? 0))

    const mark = one(svg, 'g', 'compare-game').style('display', value == null ? 'none' : '')
    one(mark, 'line', 'cg-line').attr('y1', 4).attr('y2', STRIP_H)
    one(mark, 'circle', 'cg-dot').attr('cy', STRIP_H / 2).attr('r', 6.5)
    if (value != null) {
      mark.transition(t).attr('transform', `translate(${x(cap(value))},0)`)
    }

    const ring = one(svg, 'circle', 'compare-hover').attr('r', 5).style('display', 'none')

    // hover/click snap to the nearest dot, only when it's close: no clicking on empty space
    // Nearest-point lookup with delaunay.find, from: https://d3js.org/d3-delaunay/delaunay#delaunay_find
    // (modified: ignores points more than a few px away)
    const delaunay = d3.Delaunay.from(pts, (p) => p.x, (p) => p.y)
    let hover: (typeof pts)[number] | null = null
    svg
      .on('mousemove', (ev: MouseEvent) => {
        const [mx, my] = d3.pointer(ev)
        const p = pts.length ? pts[delaunay.find(mx, my)] : null
        hover = p && Math.hypot(p.x - mx, p.y - my) <= HIT ? p : null
        svg.classed('is-hovering', !!hover)
        if (!hover) {
          ring.style('display', 'none')
          return hideTip(tipRef.current)
        }
        ring.style('display', null).attr('cx', hover.x).attr('cy', hover.y).raise()
        showTip(tipRef.current!, wrapRef.current!, ev, `<div class="tip-title">${esc(hover.g.n)}</div><div class="tip-row"><span>${m.label}</span><b>${m.fmt(hover.g[m.key]!)}</b></div>`)
      })
      .on('mouseleave', () => {
        hover = null
        svg.classed('is-hovering', false)
        ring.style('display', 'none')
        hideTip(tipRef.current)
      })
      .on('click', () => {
        if (hover) {
          location.hash = gameUrl(hover.g)
        }
      })
  }, [width, others, m, value])

  return (
    <div className="compare-row">
      <div className="compare-head">
        <span>{m.label}</span>
        <b>{value != null ? m.fmt(value) : 'Sem dados'}</b>
        {below != null && <span className="muted">{m.rank(below, of)}</span>}
      </div>
      <div className="chart-wrap compare-plot" ref={wrapRef}>
        <svg ref={svgRef} role="img" aria-label={`${m.label}: ${value != null ? m.fmt(value) : 'sem dados'}`} />
        <div className="tooltip" ref={tipRef} />
      </div>
    </div>
  )
}

/** Table of the games most similar to this one (shared mechanics and categories), with add / compare actions. */
function Similar({ game, games, lib }: { game: Game; games: Game[]; lib: LibraryApi }) {
  const similar = useMemo(() => similarGames(game, games), [game, games])
  const full = lib.owned.length >= CAPACITY
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Jogos parecidos</h2>
          <p className="sub">Mesmas mecânicas e categorias, duração e complexidade parecidas.</p>
        </div>
        <a className="btn btn-small" href={compareUrl(game)}>
          Comparar lado a lado →
        </a>
      </div>
      <table className="games">
        <thead>
          <tr>
            <th>Jogo</th>
            <th>Em comum</th>
            <th>Jogadores</th>
            <th className="num">Duração</th>
            <th className="num">Complexidade</th>
            <th className="num">Nota</th>
            <th className="num">Coleção</th>
          </tr>
        </thead>
        <tbody>
          {similar.map(({ other }) => {
            const shared = [
              ...(other.mechanics ?? []).filter((tag) => game.mechanics?.includes(tag)),
              ...other.c.filter((tag) => game.c.includes(tag)),
            ]
            const has = lib.ownedIds.has(other.id)
            return (
              <tr key={other.id}>
                <td>
                  <a href={gameUrl(other)}>{other.n}</a>
                  {other.y ? <span className="muted"> ({other.y})</span> : null}
                  {fmtKinds(other) && <span className="row-kind">{fmtKinds(other)}</span>}
                </td>
                <td className="muted">{shared.slice(0, 3).join(', ') || '—'}</td>
                <td>{other.p0 && other.p1 ? fmtPlayers(other) : '—'}</td>
                <td className="num">{other.t ? `${other.t} min` : '—'}</td>
                <td className="num">{other.w ? fmtNum(other.w) : '—'}</td>
                <td className="num">{other.r ? fmtNum(other.r) : '—'}</td>
                <td className="num">
                  {has ? (
                    <span className="status-pill on small">Na coleção</span>
                  ) : (
                    <button className="btn btn-small" disabled={full} onClick={() => lib.addGame(other.id)}>
                      Adicionar
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

export function GamePage({ game, games, lib }: { game: Game; games: Game[]; lib: LibraryApi }) {
  return (
    <>
      <Hero game={game} lib={lib} />
      <CollectionCompare game={game} lib={lib} />
      <Similar game={game} games={games} lib={lib} />
    </>
  )
}
