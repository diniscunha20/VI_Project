import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { one, transition, useWidth } from '../chart'
import { fmtNum, gameUrl, type Game } from '../data'
import type { LibraryApi } from '../library'
import { compareUrl, similarGames } from '../similar'

const MAX_OTHERS = 3 // 4 cards side by side
const PLAYERS = [1, 2, 3, 4, 5, 6, 7, 8] // 8 = 8+
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Player counts the BGG community voted "best", within the box. */
function bestCounts(g: Game): number[] {
  const inBox = (c: number) => g.p0 != null && g.p1 != null && g.p0 <= c && (c === 8 ? g.p1 >= 8 : g.p1 >= c)
  return PLAYERS.filter((c) => inBox(c) && g.b?.[c - 1] === 2)
}
const fmtCounts = (cs: number[]) => {
  if (!cs.length) return '—'
  const label = (c: number) => (c === 8 ? '8+' : `${c}`)
  const contiguous = cs.every((c, i) => i === 0 || c === cs[i - 1] + 1)
  return contiguous && cs.length > 1 ? `${label(cs[0])}–${label(cs[cs.length - 1])}` : cs.map(label).join(', ')
}

type Scale = { key: 't' | 'w' | 'minAge' | 'r'; label: string; max: number; fmt: (v: number) => string }

/** Side-by-side cards on equal scales; the reference game's value is repeated as an orange tick on every card. */
export function ComparePage({ games, lib, refId }: { games: Game[]; lib: LibraryApi; refId: number | null }) {
  const ref = useMemo(() => (refId != null ? (games.find((g) => g.id === refId) ?? null) : null), [games, refId])
  // the other cards are always the most similar games: only the reference is chosen
  const others = useMemo(() => (ref ? similarGames(ref, games, MAX_OTHERS).map((s) => s.other) : []), [ref, games])

  const go = (g: Game) => (location.hash = compareUrl(g))

  if (!ref) {
    return (
      <section className="panel">
        <h2 className="panel-title">Escolha um jogo para comparar</h2>
        <p className="sub">Os jogos mais parecidos aparecem lado a lado, nas mesmas escalas.</p>
        <GamePicker games={games} placeholder="Nome do jogo, p.ex. Carcassonne" onPick={go} />
      </section>
    )
  }

  const cards = [ref, ...others]
  const maxT = Math.max(60, Math.ceil(Math.max(...cards.map((g) => g.t ?? 0)) / 30) * 30)
  const scales: Scale[] = [
    { key: 't', label: 'Duração', max: maxT, fmt: (v) => `${v} min` },
    { key: 'w', label: 'Complexidade', max: 5, fmt: (v) => `${fmtNum(v)} / 5` },
    { key: 'minAge', label: 'Idade', max: 18, fmt: (v) => `${v}+` },
    { key: 'r', label: 'Nota', max: 10, fmt: (v) => `${fmtNum(v)} / 10` },
  ]

  return (
    <section className="panel compare-page">
      <div className="panel-head">
        <h2 className="panel-title">Comparação lado a lado</h2>
        <span className="compare-count">{cards.length} títulos</span>
      </div>

      <div className="compare-tools">
        <label>
          <span>Jogo de referência</span>
          <GamePicker games={games} placeholder="Trocar jogo de referência" onPick={go} />
        </label>
      </div>

      <div className="compare-cards">
        {cards.map((g, i) => {
          const isRef = i === 0
          return (
            // the whole card opens the game's page
            <a key={g.id} href={gameUrl(g)} className={`compare-card${isRef ? ' is-ref' : ''}`}>
              <span className="kicker">{isRef ? 'Jogo de referência' : 'Jogo parecido'}</span>
              <h3>{g.n}</h3>
              <p className="compare-card-sub">
                {g.y ?? ''}
                {lib.ownedIds.has(g.id) && <span className="status-pill on small">Na coleção</span>}
              </p>

              <CardChart game={g} refGame={ref} isRef={isRef} scales={scales} />
            </a>
          )
        })}
      </div>
      <p className="note">A marca laranja indica o valor de {ref.n}, repetido em cada cartão para comparação direta.</p>
    </section>
  )
}

/** Search the whole catalogue by name; suggestions sorted by number of votes. */
function GamePicker({ games, onPick, placeholder }: { games: Game[]; onPick: (g: Game) => void; placeholder: string }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const matches = useMemo(() => {
    const t = norm(q.trim())
    if (t.length < 2) return []
    return games
      .filter((g) => norm(g.n).includes(t))
      .sort((a, b) => b.v - a.v)
      .slice(0, 8)
  }, [games, q])

  const pick = (g: Game) => {
    setQ('')
    setOpen(false)
    onPick(g)
  }

  return (
    <div className="picker-box">
      <input
        className="text-input"
        type="search"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => e.key === 'Enter' && matches[0] && pick(matches[0])}
      />
      {open && matches.length > 0 && (
        <ul className="picker-menu" role="listbox">
          {matches.map((g) => (
            <li key={g.id} role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(g)}>
              {g.n} {g.y ? <span className="muted">({g.y})</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const METRIC_H = 40
const PLAYERS_H = 58
const TRACK = 8

/** One card's bars, drawn with D3: equal scales on every card, the reference value as an orange tick. */
function CardChart({ game, refGame, isRef, scales }: { game: Game; refGame: Game; isRef: boolean; scales: Scale[] }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!width || !svgRef.current) return
    const height = scales.length * METRIC_H + PLAYERS_H
    const svg = d3.select(svgRef.current).attr('width', width).attr('height', height)
    const t = transition(svg, 450)

    // metric bars
    const row = svg
      .selectAll<SVGGElement, Scale>('g.cmp-row')
      .data(scales, (s) => s.key)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'cmp-row')
        g.append('text').attr('class', 'cmp-name').attr('y', 12)
        g.append('text').attr('class', 'cmp-value').attr('y', 12).attr('text-anchor', 'end')
        g.append('rect').attr('class', 'cmp-bg').attr('y', 20).attr('height', TRACK).attr('rx', TRACK / 2)
        g.append('rect').attr('class', 'cmp-bar').attr('y', 20).attr('height', TRACK).attr('rx', TRACK / 2).attr('width', 0)
        g.append('line').attr('class', 'cmp-tick').attr('y1', 15).attr('y2', 20 + TRACK + 5)
        return g
      })
      .attr('transform', (_, i) => `translate(0,${i * METRIC_H})`)
    const x = (s: Scale) => d3.scaleLinear().domain([0, s.max]).range([0, width]).clamp(true)
    row.select('text.cmp-name').text((s) => s.label)
    row
      .select('text.cmp-value')
      .attr('x', width)
      .text((s) => (game[s.key] ? s.fmt(game[s.key]!) : '—'))
    row.select('rect.cmp-bg').attr('width', width)
    row
      .select('rect.cmp-bar')
      .classed('is-ref', isRef)
      .transition(t)
      .attr('width', (s) => x(s)(game[s.key] ?? 0))
    row
      .select('line.cmp-tick')
      .style('display', (s) => (isRef || !refGame[s.key] ? 'none' : ''))
      .transition(t)
      .attr('x1', (s) => x(s)(refGame[s.key] ?? 0))
      .attr('x2', (s) => x(s)(refGame[s.key] ?? 0))

    // ideal player counts: markers on a 1–8+ track (band per count)
    const p = one(svg, 'g', 'cmp-players').attr('transform', `translate(0,${scales.length * METRIC_H + 8})`)
    const px = d3.scaleBand<number>().domain(PLAYERS).range([0, width])
    const best = bestCounts(game)
    one(p, 'text', 'cmp-ideal').attr('y', 12).text(`Ideal: ${fmtCounts(best)} jogadores`)
    one(p, 'rect', 'cmp-bg').attr('y', 28).attr('height', 4).attr('rx', 2).attr('width', width)
    p.selectAll<SVGRectElement, number>('rect.cmp-pill')
      .data(best, (c) => c as number)
      .join('rect')
      .attr('class', `cmp-pill${isRef ? ' is-ref' : ''}`)
      .attr('y', 21)
      .attr('width', 9)
      .attr('height', 18)
      .attr('rx', 4)
      .attr('x', (c) => px(c)! + px.bandwidth() / 2 - 4.5)
    p.selectAll<SVGLineElement, number>('line.cmp-tick')
      .data(isRef ? [] : bestCounts(refGame), (c) => c as number)
      .join('line')
      .attr('class', 'cmp-tick')
      .attr('y1', 21)
      .attr('y2', 39)
      .attr('x1', (c) => px(c)! + px.bandwidth() / 2)
      .attr('x2', (c) => px(c)! + px.bandwidth() / 2)
    one(p, 'text', 'cmp-axis cmp-axis-min').attr('x', 0).attr('y', PLAYERS_H - 10).text('1')
    one(p, 'text', 'cmp-axis cmp-axis-max').attr('x', width).attr('y', PLAYERS_H - 10).attr('text-anchor', 'end').text('8+')
  }, [width, game, refGame, isRef, scales])

  return (
    <div ref={wrapRef} className="cmp-chart">
      <svg ref={svgRef} role="img" aria-label={`Duração, complexidade, idade, nota e jogadores ideais de ${game.n}`} />
    </div>
  )
}

