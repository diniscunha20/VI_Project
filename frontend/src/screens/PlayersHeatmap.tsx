import * as d3 from 'd3'
import { useEffect, useMemo, useRef } from 'react'
import { clip, esc, hatchPattern, hideTip, keyButton, one, POLL_FILL, showTip, transition, useWidth } from '../chart'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { anyPlayers, bestCounts, fitsNight, fmtCounts, fmtGames, fmtGroup, fmtNum, fmtPlayerCount, gameUrl, PLAYER_COUNTS, pollLevel, type Filters, type Game } from '../data'

const LEVEL = ['não recomendado', 'recomendado', 'melhor'] // BGG poll: Not recommended / Recommended / Best
// all rows show (scrolling inside the panel) up to MAX_ALL; past that (Ver tudo › todos os jogos) they page
const MAX_ALL = 60
const PAGE = 15
const ROW = 24
const HEAD = 26
const COVER = 30 // the "Bons para N" coverage row under the column labels
const SECTION = 20 // height of a "Seleção" / "No evento" label row
const GAP_BELOW = 2 // fewer good games than this for a player count = a gap in the event
// sequential blue for the coverage counts, the same hue as the poll's "melhor"
const COVER_LO = '#e3ecf5'
const COVER_HI = '#1f4e79'

type Line = { g: Game; y: number; pinned: boolean }
const NO_GAMES: Game[] = []

/**
 * `pinned`: games picked one by one in the charts. They sit on top, all of them, above the paginated `games`
 * (labelled `baseLabel`), so candidates can be compared with what's already there. With `pinnedOnly`, picked games
 * replace the list instead (Explorar, where the list is just "everything filtered").
 */
export function PlayersHeatmap({
  games,
  filters,
  scope,
  pickedIds,
  onPick,
  pinned = NO_GAMES,
  pinnedOnly = false,
  baseLabel = 'No evento',
  empty = 'Nenhum jogo do evento cabe nos limites.',
  highlight = null,
  count = null,
  onCount,
  keepAll = false,
}: {
  /** list every game given, also those outside the limits: an event's own games were chosen on purpose */
  keepAll?: boolean
  /** linked selection from any chart: rows outside it fade */
  highlight?: Set<number> | null
  /** the player count picked in the coverage row, and how to pick one */
  count?: number | null
  onCount?: (c: number) => void
  games: Game[]
  filters: Filters
  scope: string
  empty?: string
  pickedIds?: Set<number>
  onPick?: (g: Game) => void
  pinned?: Game[]
  pinnedOnly?: boolean
  baseLabel?: string
}) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const headRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)

  const any = anyPlayers(filters)
  const picked = (c: number) => !any && c >= filters.minPlayers && c <= filters.maxPlayers
  const pickedCols = PLAYER_COUNTS.filter(picked)
  // with a player range chosen, games that play best at those counts come first; then by rating
  const score = (g: Game) => pickedCols.reduce((s, c) => s + (pollLevel(g, c) ?? -1), 0)
  // with a linked selection, its games come first (the rest fade below), so they're never lost in the scroll
  const lit = (g: Game) => Number(!!highlight?.has(g.id))
  const sorted = (list: Game[]) => [...list].sort((a, b) => lit(b) - lit(a) || score(b) - score(a) || (b.r ?? 0) - (a.r ?? 0))
  const onlyPinned = pinnedOnly && pinned.length > 0
  const pinnedIds = new Set(pinned.map((g) => g.id))
  // picked games show even outside the limits: they were chosen on purpose
  const top = onlyPinned ? NO_GAMES : pinned
  const fitting = useMemo(() => games.filter((g) => g.b && (keepAll || fitsNight(g, filters))), [games, filters, keepAll])
  const rows = onlyPinned ? sorted(pinned) : sorted(fitting.filter((g) => !pinnedIds.has(g.id)))
  // any filter change (or a different selection, when it is the list) goes back to page 1
  const paged = usePagination(rows, rows.length > MAX_ALL ? PAGE : Math.max(rows.length, 1), JSON.stringify(filters) + (onlyPinned ? [...pinnedIds].join() : ''))

  // coverage: per player count, how many of the listed games BGG voters call best / recommended at that count
  const coverage = useMemo(() => {
    const list = onlyPinned ? pinned : fitting
    return PLAYER_COUNTS.map((c) => {
      const best = list.filter((g) => pollLevel(g, c) === 2)
      const rec = list.filter((g) => pollLevel(g, c) === 1)
      return { c, best, rec, n: best.length + rec.length }
    })
  }, [onlyPinned, pinned, fitting])
  const pageRows = paged.rows
  const pickedKey = pickedCols.join(',')

  // vertical layout: [Seleção label, picked rows] [base label, page rows]; labels only when both groups show
  const { lines, labels, height } = useMemo(() => {
    const labelled = top.length > 0 && pageRows.length > 0
    const lines: Line[] = []
    const labels: { text: string; y: number }[] = []
    let y = 0
    if (top.length) {
      if (labelled) {
        labels.push({ text: 'Seleção', y })
        y += SECTION
      }
      for (const g of top) {
        lines.push({ g, y, pinned: true })
        y += ROW
      }
    }
    if (pageRows.length) {
      if (labelled) {
        labels.push({ text: baseLabel, y: y + 4 })
        y += SECTION + 4
      }
      for (const g of pageRows) {
        lines.push({ g, y, pinned: onlyPinned })
        y += ROW
      }
    }
    return { lines, labels, height: y }
  }, [top, pageRows, baseLabel, onlyPinned])
  // in "only picked" mode a click would make the row vanish under the pointer, so rows don't toggle there
  const clickable = onPick && !onlyPinned ? onPick : undefined

  useEffect(() => {
    if (!width || !svgRef.current || !headRef.current) {
      return
    }
    const picks = new Set(pickedKey ? pickedKey.split(',').map(Number) : [])
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const headH = HEAD + COVER
    const hsvg = d3.select(headRef.current).attr('viewBox', `0 0 ${width} ${headH}`).attr('height', headH)
    const t = transition(svg, 300)
    const hatch = hatchPattern(svg, 'heatmap')

    // columns: name | 8 poll cells | "melhor com" | nota
    const nameW = Math.round(width * 0.32)
    const bestW = Math.round(width * 0.13)
    const rateW = Math.round(width * 0.07)
    const x = d3.scaleBand<number>().domain(PLAYER_COUNTS).range([nameW, width - bestW - rateW]).paddingInner(0.08)

    // chosen player counts: a soft band down each picked column (in the fixed header and in the rows)
    for (const [target, hgt] of [[svg, height], [hsvg, headH]] as const) {
      one(target, 'g', 'hm-bands')
        .selectAll('rect')
          .data(PLAYER_COUNTS.filter((c) => picks.has(c)), (c) => c as number)
          .join('rect')
            .attr('class', 'hm-band')
            .attr('x', (c) => x(c)! - (x.step() - x.bandwidth()) / 2)
            .attr('width', x.step())
            .attr('y', 0)
            .attr('height', hgt)
    }

    // header (fixed above the scrolling rows)
    const head = one(hsvg, 'g', 'hm-head')
    one(head, 'text', 'hm-h hm-h-game').attr('x', 0).attr('y', HEAD - 11).text('Jogo')
    head
      .selectAll<SVGTextElement, number>('text.hm-h-col')
        .data(PLAYER_COUNTS)
        .join('text')
          .attr('class', (c) => `hm-h hm-h-col${picks.has(c) ? ' picked' : ''}`)
          .attr('x', (c) => x(c)! + x.bandwidth() / 2)
          .attr('y', HEAD - 11)
          .attr('text-anchor', 'middle')
          .text(fmtPlayerCount)
    head
      .selectAll<SVGLineElement, number>('line.hm-h-mark')
        .data(PLAYER_COUNTS.filter((c) => picks.has(c)))
        .join('line')
          .attr('class', 'hm-h-mark')
          .attr('x1', (c) => x(c)!)
          .attr('x2', (c) => x(c)! + x.bandwidth())
          .attr('y1', HEAD - 1)
          .attr('y2', HEAD - 1)
    one(head, 'text', 'hm-h hm-h-best').attr('x', width - bestW - rateW + 16).attr('y', HEAD - 11).text('Melhor com')
    one(head, 'text', 'hm-h hm-h-rate').attr('x', width).attr('y', HEAD - 11).attr('text-anchor', 'end').text('Nota')

    // coverage row: one cell per player count, darker = more good games; an orange outline marks a gap
    const maxN = Math.max(GAP_BELOW, ...coverage.map((d) => d.n))
    const shade = d3.scaleLinear<string>().domain([0, maxN]).range([COVER_LO, COVER_HI]).interpolate(d3.interpolateLab)
    one(head, 'text', 'hm-cover-label').attr('x', 0).attr('y', HEAD + COVER / 2 + 4).text('Bons para N')
    const cov = head
      .selectAll<SVGGElement, (typeof coverage)[number]>('g.hm-cover')
      .data(coverage, (d) => d.c)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'hm-cover')
        g.append('rect')
        g.append('text').attr('text-anchor', 'middle')
        return g
      })
        .attr('transform', (d) => `translate(${x(d.c)},${HEAD + 3})`)
        .classed('gap', (d) => d.n < GAP_BELOW)
        .classed('is-picked', (d) => d.c === count)
    cov.select('rect').attr('width', x.bandwidth()).attr('height', COVER - 8).attr('rx', 3).attr('fill', (d) => shade(d.n))
    cov
      .select('text')
        .attr('x', x.bandwidth() / 2)
        .attr('y', (COVER - 8) / 2 + 4)
        .attr('class', (d) => (d.n > maxN * 0.55 ? 'on-dark' : ''))
        .text((d) => d.n)
    cov
      .on('mousemove', (ev: MouseEvent, d) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${fmtGroup(d.c)}</div>` +
            `<div class="tip-row"><span><i class="sw lv-2"></i>Melhor</span><b>${d.best.length}</b></div>` +
            `<div class="tip-row"><span><i class="sw lv-1"></i>Recomendado</span><b>${d.rec.length}</b></div>` +
            (d.n < GAP_BELOW ? '<div class="tip-sub accent">Poucos jogos bons para este grupo</div>' : '') +
            d.best
              .slice(0, 4)
              .map((g) => `<div class="tip-row"><span>${esc(g.n)}</span></div>`)
              .join('') +
            (onCount ? '<div class="tip-sub">Clique para selecionar estes jogos</div>' : ''),
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
      .on('click', (_, d) => onCount?.(d.c))
    if (onCount) {
      keyButton(cov, (d) => `Bons para ${fmtGroup(d.c)}: ${fmtGames(d.n)}`, (d) => onCount(d.c))
    }
    one(head, 'line', 'hm-rule').attr('x1', 0).attr('x2', width).attr('y1', headH - 1).attr('y2', headH - 1)

    one(svg, 'g', 'hm-sections')
      .selectAll<SVGTextElement, (typeof labels)[number]>('text')
      .data(labels, (l) => l.text)
      .join('text')
        .attr('class', 'hm-section')
        .attr('x', 0)
        .attr('y', (l) => l.y + SECTION - 6)
        .text((l) => l.text)

    // rows
    const row = one(svg, 'g', 'hm-rows')
      .selectAll<SVGGElement, Line>('g.hm-row')
        .data(lines, (l) => l.g.id)
        .join((enter) => {
          const r = enter
            .append('g')
            .attr('class', 'hm-row')
            .attr('transform', (l) => `translate(0,${l.y})`)
            .style('opacity', 0)
          r.append('rect').attr('class', 'hm-row-bg')
          r.append('rect').attr('class', 'hm-pin')
          r.append('line').attr('class', 'hm-row-rule')
          r.append('a').attr('class', 'hm-name').append('text')
          r.append('g').attr('class', 'hm-cells')
          r.append('text').attr('class', 'hm-best')
          r.append('text').attr('class', 'hm-rate').attr('text-anchor', 'end')
          return r
        })
    row.transition(t).style('opacity', 1).attr('transform', (l) => `translate(0,${l.y})`)
    // clicking a row adds the game to the selection panel (or removes it); the name still opens the game page
    row
      .classed('is-picked', (l) => !!pickedIds?.has(l.g.id))
      .classed('is-pinned', (l) => l.pinned)
      .classed('dim', (l) => !!highlight && !l.pinned && !highlight.has(l.g.id))
      .style('cursor', () => (clickable ? 'pointer' : null))
      .on('click', (_, l) => clickable?.(l.g))
    row.select('a.hm-name').on('click', (ev: MouseEvent) => ev.stopPropagation())
    // picked games carry an orange bar on the left, like the selected rows in the tables
    row.select('rect.hm-pin').attr('width', 3).attr('height', ROW - 6).attr('y', 3).attr('x', 0).style('display', (l) => (l.pinned ? null : 'none'))

    row.select('rect.hm-row-bg').attr('width', width).attr('height', ROW)
    row.select('line.hm-row-rule').attr('x2', width).attr('y1', ROW).attr('y2', ROW)
    row
      .select('a.hm-name')
        .attr('href', (l) => gameUrl(l.g))
        .select('text')
          .attr('x', (l) => (l.pinned ? 9 : 0))
          .attr('y', ROW / 2 + 4)
          .text((l) => clip(l.g.n, nameW - (l.pinned ? 21 : 12)))
    row.select('text.hm-best').attr('x', width - bestW - rateW + 16).attr('y', ROW / 2 + 4).text((l) => fmtCounts(bestCounts(l.g)))
    row
      .select('text.hm-rate')
        .attr('x', width)
        .attr('y', ROW / 2 + 4)
        .text((l) => (l.g.r ? fmtNum(l.g.r) : '—'))

    row
      .select('g.hm-cells')
      .selectAll<SVGRectElement, { g: Game; c: number; v: number | null }>('rect')
      .data((l) => PLAYER_COUNTS.map((c) => ({ g: l.g, c, v: pollLevel(l.g, c) })), (d) => d.c)
      .join('rect')
      .attr('x', (d) => x(d.c)!)
      .attr('y', 4)
      .attr('width', x.bandwidth())
      .attr('height', ROW - 8)
      .attr('rx', 3)
      .attr('class', (d) => `hm-cell${d.v == null ? ' none' : ''}`)
      .attr('fill', (d) => (d.v == null ? hatch : POLL_FILL[d.v]))
      .on('mousemove', (ev: MouseEvent, d) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(d.g.n)}</div><div class="tip-row"><span>${fmtGroup(d.c)}</span><b>${
            d.v == null ? 'fora da caixa / sem votos' : LEVEL[d.v]
          }</b></div>`,
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
  }, [width, lines, labels, height, coverage, pickedKey, pickedIds, clickable, wrapRef, highlight, count, onCount])

  return (
    <section className="panel chart-panel">
      <h2>Jogadores ideais{scope}</h2>
      <p className="sub">Votação do BGG por nº de jogadores. Clique em “Bons para N” para selecionar.</p>
      {lines.length === 0 ? (
        <p className="status">{empty}</p>
      ) : (
        <>
          <div className="chart-wrap" ref={wrapRef}>
            <svg ref={headRef} className="chart heatmap-svg heatmap-head" role="img" aria-label="Quantos jogos são bons para cada número de jogadores" />
            <div className="hm-scroll">
              <svg ref={svgRef} className="chart heatmap-svg" role="img" aria-label="Mapa de calor dos jogadores ideais" />
            </div>
            <div className="tooltip" ref={tipRef} />
          </div>
          {rows.length > MAX_ALL && <Pagination pager={paged.pager} />}
        </>
      )}
      <div className="legend">
        <span title="Linha &quot;Bons para N&quot;: jogos com votação melhor ou recomendado; contorno laranja = menos de 2">
          <i className="sw sw-cover" /> nº de jogos bons
        </span>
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
          <i className="sw lv-none" /> sem dados
        </span>
        <span>
          <i className="sw sw-picked" /> jogadores pedidos
        </span>
        {(top.length > 0 || onlyPinned) && (
          <span>
            <i className="sw sw-pin" /> selecionado
          </span>
        )}
      </div>
    </section>
  )
}
