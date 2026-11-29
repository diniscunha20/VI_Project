import * as d3 from 'd3'
import { useEffect, useMemo, useRef } from 'react'
import { esc, hideTip, keyButton, one, showTip, transition, useWidth } from '../chart'
import { BIN, binLabel, durationBin, fitState, fmtGames, fmtInt, fmtNum, N_BINS, type Filters, type Game } from '../data'

interface Bin {
  i: number
  label: string
  games: Game[] // sorted by rating, best first
  fit: number // inside every limit
  other: number // short enough, but outside another limit (complexity, rating, age)
}

const HEIGHT = 220
const M = { top: 34, right: 16, bottom: 46, left: 44 }
const GAP = 2 // surface gap between stacked segments

/** `highlight`: games selected in another chart; each bar then shows how many of them it holds (linked view). */
export function DurationView({ games, filters, selected, onSelect, highlight = null, fitLabel = 'cabe nos limites' }: {
  games: Game[]
  highlight?: Set<number> | null
  fitLabel?: string
  filters: Filters
  selected: number | null
  onSelect: (bin: number | null) => void
}) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)

  const withTime = useMemo(() => games.filter((g) => g.t && g.t > 0), [games])

  const bins: Bin[] = useMemo(
    () =>
      d3.range(N_BINS).map((i) => {
        const inBin = withTime
          .filter((g) => durationBin(g) === i)
          .sort((a, b) => (b.r ?? 0) - (a.r ?? 0))
        // this chart shows the duration limit, so a short game outside another limit is told apart from a long one
        const state = inBin.map((g) => fitState(g, filters, ['duration']))
        return {
          i,
          label: binLabel(i),
          games: inBin,
          fit: state.filter((st) => st === 'fit').length,
          other: state.filter((st) => st === 'other').length,
        }
      }),
    [withTime, filters],
  )
  const fitTotal = d3.sum(bins, (b) => b.fit)
  // linked selection from another chart (a bar picks its own class, which needs no overlay)
  const linked = highlight && selected == null ? highlight : null
  const selCount = useMemo(() => bins.map((b) => (linked ? b.games.filter((g) => linked.has(g.id)).length : 0)), [bins, linked])
  const otherTotal = d3.sum(bins, (b) => b.other)

  useEffect(() => {
    if (!width) {
      return
    }
    const w = width - M.left - M.right
    const h = HEIGHT - M.top - M.bottom
    const svg = d3.select(svgRef.current!).attr('viewBox', `0 0 ${width} ${HEIGHT}`)
    const t = transition(svg, 450)

    const x = d3.scaleBand<number>().domain(d3.range(N_BINS)).range([0, w]).paddingInner(0.04)
    const y = d3
      .scaleLinear()
      .domain([0, d3.max(bins, (b) => b.games.length) || 1])
      .nice()
      .range([h, 0])
    const step = x.step()
    const bw = x.bandwidth()
    // continuous minutes → px, for the median / limit reference lines
    const xMin = (m: number) => (Math.min(m, N_BINS * BIN) / BIN) * step - (step - bw) / 2

    const root = one(svg, 'g', 'root').attr('transform', `translate(${M.left},${M.top})`)

    one(root, 'g', 'axis y-axis')
      .transition(t)
      .call(d3.axisLeft(y).ticks(5).tickSize(-w).tickSizeOuter(0).tickFormat(d3.format('~s')))
      .call((g) => g.select('.domain').remove())
    one(root, 'text', 'axis-title y-title').attr('x', -M.left).attr('y', -18).text('nº de jogos')

    one(root, 'g', 'axis x-axis')
      .attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).tickSize(0).tickPadding(10).tickFormat((i) => bins[i].label))
    one(root, 'text', 'axis-title x-title')
      .attr('x', w / 2)
      .attr('y', h + 40)
      .attr('text-anchor', 'middle')
      .text('minutos')

    // bars, bottom to top: fits every limit (orange) · short enough but outside another limit (pale) · too long (grey)
    const bars = root
      .selectAll<SVGGElement, Bin>('g.bar')
        .data(bins, (b) => b.i)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'bar')
          g.append('rect').attr('class', 'seg-rest').attr('y', h).attr('height', 0)
          g.append('rect').attr('class', 'seg-other').attr('y', h).attr('height', 0)
          g.append('rect').attr('class', 'seg-fit').attr('y', h).attr('height', 0)
          g.append('rect').attr('class', 'seg-sel').attr('y', h).attr('height', 0)
          g.append('text').attr('class', 'bar-label').attr('y', h).attr('text-anchor', 'middle')
          g.append('rect').attr('class', 'hit') // generous hit target: the whole column
          return g
        })
          .attr('transform', (b) => `translate(${x(b.i)},0)`)
          .classed('is-selected', (b) => b.i === selected)
          .classed('is-dimmed', (b) => selected != null && b.i !== selected)
          .classed('is-linked', () => !!linked)

    bars
      .select('rect.seg-fit')
        .attr('width', bw)
        .transition(t)
        .attr('y', (b) => y(b.fit))
        .attr('height', (b) => h - y(b.fit))
    // each segment leaves a 2px surface gap above the one below it (when that one isn't empty)
    const seg = (lo: number, hi: number) => (lo === hi ? 0 : Math.max(0, y(lo) - y(hi) - (lo > 0 ? GAP : 0)))
    bars
      .select('rect.seg-other')
        .attr('width', bw)
        .transition(t)
        .attr('y', (b) => y(b.fit + b.other))
        .attr('height', (b) => seg(b.fit, b.fit + b.other))
    bars
      .select('rect.seg-rest')
        .attr('width', bw)
        .transition(t)
        .attr('y', (b) => y(b.games.length))
        .attr('height', (b) => seg(b.fit + b.other, b.games.length))
    // the selection made in another chart, as a narrow dark bar inside each column
    const sw = Math.max(6, bw * 0.36)
    bars
      .select('rect.seg-sel')
        .attr('x', (bw - sw) / 2)
        .attr('width', sw)
        .attr('rx', 2)
        .transition(t)
        .attr('y', (b) => y(selCount[b.i]))
        .attr('height', (b) => h - y(selCount[b.i]))
    bars
      .select('text.bar-label')
        .attr('x', bw / 2)
        .transition(t)
        .attr('y', (b) => y(b.games.length) - 6)
        .text((b) => (linked ? `${fmtInt(selCount[b.i])} / ${fmtInt(b.games.length)}` : fmtInt(b.games.length)))

    // reference lines
    const refs = [
      { id: 'limit', m: filters.maxDuration, label: `limite: ${filters.maxDuration} min`, ty: -18 },
    ].filter((r) => r.m > 0)
    const ref = root
      .selectAll<SVGGElement, (typeof refs)[number]>('g.ref')
      .data(refs, (r) => r.id)
      .join((enter) => {
        const g = enter.append('g').attr('class', (r) => `ref ref-${r.id}`)
        g.append('line').attr('y1', -14).attr('y2', h)
        g.append('text').attr('x', 5)
        return g
      })
        .raise()
    ref.select('text').attr('y', (r) => r.ty).text((r) => r.label)
    ref.transition(t).attr('transform', (r) => `translate(${xMin(r.m)},0)`)

    bars
      .select<SVGRectElement>('rect.hit')
      .attr('x', -(step - bw) / 2)
      .attr('width', step)
      .attr('height', h)
      .on('mousemove', (ev: MouseEvent, b) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${b.label} min</div>
          <div class="tip-row"><span>Jogos</span><b>${fmtInt(b.games.length)}</b></div>
          <div class="tip-row"><span><i class="sw sw-fit"></i>${esc(fitLabel[0].toUpperCase() + fitLabel.slice(1))}</span><b>${fmtInt(b.fit)}</b></div>
          ${b.other ? `<div class="tip-row"><span><i class="sw sw-other"></i>Falha outro limite</span><b>${fmtInt(b.other)}</b></div>` : ''}
          ${b.games.length - b.fit - b.other ? `<div class="tip-row"><span><i class="sw sw-rest"></i>Mais longos que o limite</span><b>${fmtInt(b.games.length - b.fit - b.other)}</b></div>` : ''}
          ${linked ? `<div class="tip-row"><span><i class="sw sw-sel"></i>Na seleção</span><b>${fmtInt(selCount[b.i])}</b></div>` : ''}
          ${b.games.length ? '<div class="tip-sub">Melhor nota</div>' : ''}
          ${b.games
            .slice(0, 3)
            .map((g) => `<div class="tip-row"><span>${esc(g.n)}</span><b>${fmtNum(g.r ?? 0)}</b></div>`)
            .join('')}
`,
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
      .on('click', (_, b) => onSelect(selected === b.i ? null : b.i))
    keyButton(
      bars,
      (b) => `${b.label} min: ${fmtGames(b.games.length)}, ${b.fit} dentro dos limites`,
      (b) => onSelect(selected === b.i ? null : b.i),
    )
    bars.attr('aria-pressed', (b) => String(selected === b.i))
  }, [width, bins, filters.maxDuration, selected, onSelect, wrapRef, fitLabel, linked, selCount])

  return (
    <section className="panel chart-panel">
      <h2>Duração</h2>
      <p className="sub">Nº de jogos por intervalo de duração. Clique numa barra para selecionar.</p>
      <div className="chart-wrap" ref={wrapRef}>
        <svg ref={svgRef} className="chart histogram" height={HEIGHT} role="img" aria-label="Histograma das durações" />
        <div className="tooltip" ref={tipRef} />
      </div>
      <div className="legend">
        <span>
          <i className="sw sw-fit" /> {fitLabel} ({fmtInt(fitTotal)})
        </span>
        {!filters.onlyFit && otherTotal > 0 && (
          <span title="Dura pouco o suficiente, mas está fora do limite de complexidade, nota ou idade">
            <i className="sw sw-other" /> falha outro limite ({fmtInt(otherTotal)})
          </span>
        )}
        {!filters.onlyFit && (
          <span>
            <i className="sw sw-rest" /> mais longo que o limite
          </span>
        )}
        <span>
          <i className="sw-line sw-line-accent" /> limite
        </span>
        {linked && (
          <span>
            <i className="sw sw-sel" /> na seleção ({fmtInt(d3.sum(selCount))})
          </span>
        )}
      </div>

    </section>
  )
}
