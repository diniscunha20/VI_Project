import * as d3 from 'd3'
import { useEffect, useRef } from 'react'
import { esc, hatchPattern, hideTip, one, POLL_FILL, showTip, transition, useWidth } from '../chart'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { anyPlayers, gameUrl, fitsNight, fmtNum, type Filters, type Game } from '../data'

const COLS = [1, 2, 3, 4, 5, 6, 7, 8] // 8 = 8+
const LEVEL = ['não recomendado', 'recomendado', 'melhor'] // BGG poll: Not recommended / Recommended / Best
const PAGE = 10
const ROW = 32
const HEAD = 30
const CHAR = 6.6 // approx. px per character at 12.5px, to shorten long names

const colLabel = (c: number) => (c === 8 ? '8+' : `${c}`)
const inBox = (g: Game, c: number) => g.p0 != null && g.p1 != null && g.p0 <= c && (c === 8 ? g.p1 >= 8 : g.p1 >= c)
const level = (g: Game, c: number) => (inBox(g, c) ? (g.b![c - 1] ?? null) : null)
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s)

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
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)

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
  const pageRows = paged.rows
  const pickedKey = pickedCols.join(',')

  useEffect(() => {
    if (!width || !svgRef.current) return
    const picks = new Set(pickedKey ? pickedKey.split(',').map(Number) : [])
    const height = HEAD + pageRows.length * ROW
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const t = transition(svg, 300)
    const hatch = hatchPattern(svg, 'heatmap')

    // columns: name | 8 poll cells | "melhor com" | nota
    const nameW = Math.round(width * 0.32)
    const bestW = Math.round(width * 0.13)
    const rateW = Math.round(width * 0.07)
    const x = d3.scaleBand<number>().domain(COLS).range([nameW, width - bestW - rateW]).paddingInner(0.08)
    const y = d3
      .scaleBand<number>()
      .domain(pageRows.map((g) => g.id))
      .range([HEAD, height])

    // chosen player counts: a soft band down each picked column
    one(svg, 'g', 'hm-bands')
      .selectAll('rect')
      .data(COLS.filter((c) => picks.has(c)), (c) => c as number)
      .join('rect')
      .attr('class', 'hm-band')
      .attr('x', (c) => x(c)! - (x.step() - x.bandwidth()) / 2)
      .attr('width', x.step())
      .attr('y', 0)
      .attr('height', height)

    // header
    const head = one(svg, 'g', 'hm-head')
    one(head, 'text', 'hm-h hm-h-game').attr('x', 0).attr('y', HEAD - 11).text('Jogo')
    head
      .selectAll<SVGTextElement, number>('text.hm-h-col')
      .data(COLS)
      .join('text')
      .attr('class', (c) => `hm-h hm-h-col${picks.has(c) ? ' picked' : ''}`)
      .attr('x', (c) => x(c)! + x.bandwidth() / 2)
      .attr('y', HEAD - 11)
      .attr('text-anchor', 'middle')
      .text(colLabel)
    head
      .selectAll<SVGLineElement, number>('line.hm-h-mark')
      .data(COLS.filter((c) => picks.has(c)))
      .join('line')
      .attr('class', 'hm-h-mark')
      .attr('x1', (c) => x(c)!)
      .attr('x2', (c) => x(c)! + x.bandwidth())
      .attr('y1', HEAD - 1)
      .attr('y2', HEAD - 1)
    one(head, 'text', 'hm-h hm-h-best').attr('x', width - bestW - rateW + 16).attr('y', HEAD - 11).text('Melhor com')
    one(head, 'text', 'hm-h hm-h-rate').attr('x', width).attr('y', HEAD - 11).attr('text-anchor', 'end').text('Nota')
    one(head, 'line', 'hm-rule').attr('x1', 0).attr('x2', width).attr('y1', HEAD).attr('y2', HEAD)

    // rows
    const row = one(svg, 'g', 'hm-rows')
      .selectAll<SVGGElement, Game>('g.hm-row')
      .data(pageRows, (g) => g.id)
      .join((enter) => {
        const r = enter
          .append('g')
          .attr('class', 'hm-row')
          .attr('transform', (g) => `translate(0,${y(g.id)})`)
          .style('opacity', 0)
        r.append('rect').attr('class', 'hm-row-bg')
        r.append('line').attr('class', 'hm-row-rule')
        r.append('a').attr('class', 'hm-name').append('text')
        r.append('g').attr('class', 'hm-cells')
        r.append('text').attr('class', 'hm-best')
        r.append('text').attr('class', 'hm-rate').attr('text-anchor', 'end')
        return r
      })
    row.transition(t).style('opacity', 1).attr('transform', (g) => `translate(0,${y(g.id)})`)

    row.select('rect.hm-row-bg').attr('width', width).attr('height', ROW)
    row.select('line.hm-row-rule').attr('x2', width).attr('y1', ROW).attr('y2', ROW)
    row
      .select('a.hm-name')
      .attr('href', (g) => gameUrl(g))
      .select('text')
      .attr('y', ROW / 2 + 4)
      .text((g) => clip(g.n, Math.floor((nameW - 12) / CHAR)))
    row.select('text.hm-best').attr('x', width - bestW - rateW + 16).attr('y', ROW / 2 + 4).text(bestWith)
    row
      .select('text.hm-rate')
      .attr('x', width)
      .attr('y', ROW / 2 + 4)
      .text((g) => (g.r ? fmtNum(g.r) : '—'))

    row
      .select('g.hm-cells')
      .selectAll<SVGRectElement, { g: Game; c: number; v: number | null }>('rect')
      .data((g) => COLS.map((c) => ({ g, c, v: level(g, c) })), (d) => d.c)
      .join('rect')
      .attr('x', (d) => x(d.c)!)
      .attr('y', 5)
      .attr('width', x.bandwidth())
      .attr('height', ROW - 10)
      .attr('rx', 3)
      .attr('class', (d) => `hm-cell${d.v == null ? ' none' : ''}`)
      .attr('fill', (d) => (d.v == null ? hatch : POLL_FILL[d.v]))
      .on('mousemove', (ev: MouseEvent, d) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(d.g.n)}</div><div class="tip-row"><span>${colLabel(d.c)} jogadores</span><b>${
            d.v == null ? 'fora da caixa / sem votos' : LEVEL[d.v]
          }</b></div>`,
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
  }, [width, pageRows, pickedKey, wrapRef])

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
          <div className="chart-wrap" ref={wrapRef}>
            <svg ref={svgRef} className="chart heatmap-svg" role="img" aria-label="Mapa de calor dos jogadores ideais" />
            <div className="tooltip" ref={tipRef} />
          </div>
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
