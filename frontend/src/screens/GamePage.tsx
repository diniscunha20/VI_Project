import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { esc, hatchPattern, hideTip, one, POLL_FILL, showTip, transition, useWidth } from '../chart'
import { CAPACITY, bggUrl, fmtInt, fmtNum, fmtPlayers, gameUrl, type Game } from '../data'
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
const COLS = [1, 2, 3, 4, 5, 6, 7, 8] // 8 = 8+
const colLabel = (c: number) => (c === 8 ? '8+' : `${c}`)

function Cover({ game }: { game: Game }) {
  const [cover, setCover] = useState(game.thumbnail)
  useEffect(() => {
    if (!game.picture) return
    const controller = new AbortController()
    fetch(`/bgg-cover/${game.picture}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return
        const url = (await response.json()).images?.medium?.url
        if (!controller.signal.aborted && typeof url === 'string' && url.startsWith('https://cf.geekdo-images.com/')) setCover(url)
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
            <p className="note">{events.length ? `Nos eventos: ${events.map((e) => e.name).join(', ')}` : 'Ainda não está em nenhum evento.'}</p>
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

/** Compact 1–8+ row (same colours as the "Jogadores ideais" heatmap): the number sits in its cell. */
function PlayerCells({ game }: { game: Game }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const poll = game.b ?? game.exactPoll?.slice(0, 8) ?? null
  const inBox = (c: number) => game.p0 != null && game.p1 != null && game.p0 <= c && (c === 8 ? game.p1 >= 8 : game.p1 >= c)
  const level = (c: number) => (inBox(c) ? (poll?.[c - 1] ?? null) : null)
  const best = COLS.filter((c) => level(c) === 2)

  useEffect(() => {
    if (!svgRef.current || !poll) return
    const W = 30
    const GAP = 3
    const H = 26
    const lvl = (c: number) =>
      game.p0 != null && game.p1 != null && game.p0 <= c && (c === 8 ? game.p1 >= 8 : game.p1 >= c) ? (poll[c - 1] ?? null) : null
    const svg = d3
      .select(svgRef.current)
      .attr('width', COLS.length * (W + GAP) - GAP)
      .attr('height', H)
    const hatch = hatchPattern(svg, 'players')
    const cell = svg
      .selectAll<SVGGElement, number>('g.pc')
      .data(COLS)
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
      .text(colLabel)
    cell
      .on('mousemove', (ev: MouseEvent, c) => {
        const v = lvl(c)
        showTip(tipRef.current!, wrapRef.current!, ev, `<div class="tip-row"><span>${colLabel(c)} jogadores</span><b>${v == null ? 'fora da caixa' : POLL_LABEL[v]}</b></div>`)
      })
      .on('mouseleave', () => hideTip(tipRef.current))
  }, [game, poll])

  if (!poll) return null
  return (
    <div className="hero-players">
      <div className="hero-players-label">
        Melhor com <b>{best.length ? best.map(colLabel).join(', ') : '—'}</b>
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
  /** how the game ranks, phrased for Carlos */
  rank: (below: number) => string
}
const DURATION_CAP = 240
const METRICS: Metric[] = [
  {
    key: 'r',
    label: 'Nota BGG',
    domain: (v) => [Math.floor(Math.min(...v, 6) * 2) / 2, Math.ceil(Math.max(...v, 8) * 2) / 2],
    fmt: (v) => fmtNum(v),
    rank: (p) => `melhor que ${p}% da coleção`,
  },
  {
    key: 'w',
    label: 'Complexidade',
    domain: () => [1, 5],
    fmt: (v) => fmtNum(v),
    rank: (p) => `mais pesado que ${p}%`,
  },
  {
    key: 't',
    label: 'Duração',
    domain: () => [0, DURATION_CAP],
    fmt: (v) => (v >= DURATION_CAP ? `${DURATION_CAP}+ min` : `${v} min`),
    rank: (p) => `mais longo que ${p}%`,
  },
]
const STRIP_H = 46
const PAD = { left: 8, right: 8 }
const HIT = 14 // px: hover/click only snaps to a dot this close to the pointer

/** Where the game sits among the games Carlos owns: every owned game is a faint dot, the median a tick. */
function CollectionCompare({ game, owned }: { game: Game; owned: Game[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const others = owned.filter((g) => g.id !== game.id)

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Comparado com a coleção</h2>
        <div className="compare-key">
          <span><i className="k-game" /> este jogo</span>
          <span><i className="k-median" /> mediana</span>
          <span><i className="k-dot" /> {fmtInt(others.length)} jogos da coleção</span>
        </div>
      </div>
      <div ref={ref} className="compare">
        {others.length === 0 ? (
          <p className="note">A coleção está vazia.</p>
        ) : (
          width > 0 &&
          METRICS.map((m) => <CompareStrip key={m.key} metric={m} game={game} others={others} width={width} />)
        )}
      </div>
    </section>
  )
}

function CompareStrip({ metric: m, game, others, width }: { metric: Metric; game: Game; others: Game[]; width: number }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const value = game[m.key]
  const below = useMemo(() => {
    const vals = others.map((g) => g[m.key]).filter((v): v is number => v != null && v > 0)
    return value != null && vals.length ? Math.round((100 * vals.filter((v) => v < value).length) / vals.length) : null
  }, [others, m, value])

  useEffect(() => {
    if (!svgRef.current || !width) return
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
    if (value != null) mark.transition(t).attr('transform', `translate(${x(cap(value))},0)`)

    const ring = one(svg, 'circle', 'compare-hover').attr('r', 5).style('display', 'none')

    // hover/click snap to the nearest dot, only when it's close: no clicking on empty space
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
        if (hover) location.hash = gameUrl(hover.g)
      })
  }, [width, others, m, value])

  return (
    <div className="compare-row">
      <div className="compare-head">
        <span>{m.label}</span>
        <b>{value != null ? m.fmt(value) : 'Sem dados'}</b>
        {below != null && <span className="muted">{m.rank(below)}</span>}
      </div>
      <div className="chart-wrap compare-plot" ref={wrapRef}>
        <svg ref={svgRef} role="img" aria-label={`${m.label}: ${value != null ? m.fmt(value) : 'sem dados'}`} />
        <div className="tooltip" ref={tipRef} />
      </div>
    </div>
  )
}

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
      <CollectionCompare game={game} owned={lib.owned} />
      <Similar game={game} games={games} lib={lib} />
    </>
  )
}
