import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GameTable } from '../components/GameTable'
import { escapeHtml, placeTip } from '../components/tooltip'
import { eventOf, fitsNight, fmtNum, type Filters, type Game } from '../data'
import { motion, useWidth } from '../hooks'

interface Props {
  games: Game[] // already filtered by event / players / votes
  filters: Filters
}

interface Bin {
  i: number
  label: string
  x0: number // minutes
  x1: number
  games: Game[]
  fit: number
}

const BIN = 30
const N_BINS = 7 // 0–30 … 150–180, > 180
const HEIGHT = 340
const M = { top: 34, right: 16, bottom: 46, left: 44 }

function binIndex(t: number) {
  return Math.min(N_BINS - 1, Math.max(0, Math.ceil(t / BIN) - 1))
}

export function DurationView({ games, filters }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<number | null>(null)

  const withTime = useMemo(() => games.filter((g) => g.t != null && g.t > 0), [games])
  const median = useMemo(() => d3.median(withTime, (g) => g.t!) ?? 0, [withTime])

  const bins: Bin[] = useMemo(() => {
    const out: Bin[] = d3.range(N_BINS).map((i) => ({
      i,
      label: i === N_BINS - 1 ? `> ${i * BIN}` : `${i * BIN}–${(i + 1) * BIN}`,
      x0: i * BIN,
      x1: (i + 1) * BIN,
      games: [],
      fit: 0,
    }))
    for (const g of withTime) out[binIndex(g.t!)].games.push(g)
    for (const b of out) {
      b.games.sort((a, c) => (c.r ?? 0) - (a.r ?? 0))
      b.fit = b.games.filter((g) => fitsNight(g, filters)).length
    }
    return out
  }, [withTime, filters])

  const fitTotal = d3.sum(bins, (b) => b.fit)

  useEffect(() => {
    if (!width || !svgRef.current) return
    const w = width - M.left - M.right
    const h = HEIGHT - M.top - M.bottom
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${HEIGHT}`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t = svg.transition().duration(motion(450)).ease(d3.easeCubicOut) as d3.Transition<any, any, any, any>

    const x = d3
      .scaleBand<number>()
      .domain(bins.map((b) => b.i))
      .range([0, w])
      .paddingInner(0.04)
    const y = d3
      .scaleLinear()
      .domain([0, d3.max(bins, (b) => b.games.length) || 1])
      .nice()
      .range([h, 0])
    // continuous minutes → px, for the median / limit reference lines
    const step = x.step()
    const xMin = (m: number) => Math.min(m, N_BINS * BIN) / BIN * step - (x.paddingInner() * step) / 2

    const root = svg
      .selectAll<SVGGElement, null>('g.root')
      .data([null])
      .join('g')
      .attr('class', 'root')
      .attr('transform', `translate(${M.left},${M.top})`)

    // grid + y axis
    root
      .selectAll<SVGGElement, null>('g.y-axis')
      .data([null])
      .join('g')
      .attr('class', 'axis y-axis')
      .transition(t)
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-w).tickSizeOuter(0)
          .tickFormat((d) => d3.format('~s')(d as number)),
      )
      .call((g) => g.select('.domain').remove())

    root
      .selectAll('text.y-title')
      .data([null])
      .join('text')
      .attr('class', 'axis-title y-title')
      .attr('x', -M.left)
      .attr('y', -18)
      .text('nº de jogos')

    // x axis
    root
      .selectAll<SVGGElement, null>('g.x-axis')
      .data([null])
      .join('g')
      .attr('class', 'axis x-axis')
      .attr('transform', `translate(0,${h})`)
      .call(
        d3
          .axisBottom(x)
          .tickSize(0)
          .tickPadding(10)
          .tickFormat((i) => bins[i as number].label),
      )

    root
      .selectAll('text.x-title')
      .data([null])
      .join('text')
      .attr('class', 'axis-title x-title')
      .attr('x', w / 2)
      .attr('y', h + 40)
      .attr('text-anchor', 'middle')
      .text('Duração em minutos →')

    // bars: orange segment (fits the night) stacked under the grey remainder
    const bars = root
      .selectAll<SVGGElement, Bin>('g.bar')
      .data(bins, (b) => b.i)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'bar')
        g.append('rect').attr('class', 'seg-rest').attr('y', h).attr('height', 0)
        g.append('rect').attr('class', 'seg-fit').attr('y', h).attr('height', 0)
        g.append('text').attr('class', 'bar-label').attr('y', h)
        g.append('rect').attr('class', 'hit')
        return g
      })
      .attr('transform', (b) => `translate(${x(b.i)},0)`)
      .classed('is-selected', (b) => b.i === selected)
      .classed('is-dimmed', (b) => selected != null && b.i !== selected)

    const bw = x.bandwidth()
    const GAP = 2
    bars
      .select<SVGRectElement>('rect.seg-fit')
      .attr('width', bw)
      .transition(t)
      .attr('y', (b) => y(b.fit))
      .attr('height', (b) => h - y(b.fit))
    bars
      .select<SVGRectElement>('rect.seg-rest')
      .attr('width', bw)
      .transition(t)
      .attr('y', (b) => y(b.games.length))
      .attr('height', (b) => {
        const rest = y(b.fit) - y(b.games.length) - (b.fit > 0 ? GAP : 0)
        return Math.max(0, rest)
      })
    bars
      .select<SVGTextElement>('text.bar-label')
      .attr('x', bw / 2)
      .attr('text-anchor', 'middle')
      .transition(t)
      .attr('y', (b) => y(b.games.length) - 6)
      .text((b) => b.games.length.toLocaleString('pt-PT'))

    // generous hit target: the whole column
    bars
      .select<SVGRectElement>('rect.hit')
      .attr('width', step)
      .attr('x', -(step - bw) / 2)
      .attr('y', 0)
      .attr('height', h)
      .on('mousemove', (ev: MouseEvent, b) => showTip(ev, b))
      .on('mouseleave', hideTip)
      .on('click', (_, b) => setSelected((s) => (s === b.i ? null : b.i)))

    // reference lines
    const refs = [
      { id: 'median', m: median, label: `mediana ${Math.round(median)} min`, cls: 'ref-median' },
      {
        id: 'limit',
        m: filters.maxDuration,
        label: `limite da noite: ${filters.maxDuration} min`,
        cls: 'ref-limit',
      },
    ].filter((r) => r.m > 0)
    const ref = root
      .selectAll<SVGGElement, (typeof refs)[number]>('g.ref')
      .data(refs, (r) => r.id)
      .join((enter) => {
        const g = enter.append('g').attr('class', (r) => `ref ${r.cls}`)
        g.append('line')
        g.append('text')
        return g
      })
    ref
      .transition(t)
      .attr('transform', (r) => `translate(${xMin(r.m)},0)`)
    ref.select('line').attr('y1', -14).attr('y2', h)
    ref
      .select('text')
      .attr('y', (r) => (r.id === 'limit' ? -18 : -4))
      .attr('x', 5)
      .text((r) => r.label)

    root.selectAll('g.ref').raise()
    root.selectAll('g.bar').each(function () {
      d3.select(this).select('rect.hit').raise()
    })

    function showTip(ev: MouseEvent, b: Bin) {
      const tip = tipRef.current
      const wrap = wrapRef.current
      if (!tip || !wrap) return
      const top = b.games.slice(0, 3)
      tip.innerHTML = `
        <div class="tip-title">${b.label} min</div>
        <div class="tip-row"><span>Jogos</span><b>${b.games.length.toLocaleString('pt-PT')}</b></div>
        <div class="tip-row"><span><i class="sw sw-fit"></i>Cabem na noite</span><b>${b.fit.toLocaleString('pt-PT')}</b></div>
        ${
          top.length
            ? `<div class="tip-sub">Melhor nota</div>${top
                .map((g) => `<div class="tip-row"><span>${escapeHtml(g.n)}</span><b>${fmtNum(g.r ?? 0)}</b></div>`)
                .join('')}`
            : ''
        }
        <div class="tip-hint">clique para ${selected === b.i ? 'fechar' : 'ver a lista'}</div>`
      placeTip(tip, wrap, ev)
    }
    function hideTip() {
      if (tipRef.current) tipRef.current.style.opacity = '0'
    }
  }, [width, bins, median, filters.maxDuration, selected, wrapRef])

  const sel = selected != null ? bins[selected] : null
  const ev = eventOf(filters)

  return (
    <section className="panel chart-panel">
      <h2>
        Distribuição das durações · {withTime.length.toLocaleString('pt-PT')} jogos
        {ev.categories ? ` de ${ev.label}` : ''}
      </h2>
      <p className="sub">
        Nº de jogos por classes iguais de 30 minutos · <b className="accent">laranja</b> = cabe na noite (≤{' '}
        {filters.maxDuration} min e complexidade ≤ {fmtNum(filters.maxComplexity)}) ·{' '}
        <b>{fitTotal.toLocaleString('pt-PT')}</b> jogos
      </p>
      <div className="chart-wrap" ref={wrapRef}>
        <svg ref={svgRef} className="chart histogram" height={HEIGHT} role="img" aria-label="Histograma das durações" />
        <div className="tooltip" ref={tipRef} />
      </div>
      <div className="legend">
        <span>
          <i className="sw sw-fit" /> cabe na noite
        </span>
        <span>
          <i className="sw sw-rest" /> não cabe
        </span>
        <span>
          <i className="sw-line" /> mediana
        </span>
        <span>
          <i className="sw-line sw-line-accent" /> limite da noite
        </span>
      </div>

      {sel && (
        <div className="drill">
          <div className="drill-head">
            <h3>
              {sel.label} min · {sel.games.length.toLocaleString('pt-PT')} jogos
            </h3>
            <button className="btn btn-small" onClick={() => setSelected(null)}>
              Fechar
            </button>
          </div>
          <GameTable games={sel.games.slice(0, 15)} filters={filters} />
          {sel.games.length > 15 && (
            <p className="note">A mostrar os 15 com melhor nota de {sel.games.length.toLocaleString('pt-PT')}.</p>
          )}
        </div>
      )}

      <p className="note foot">
        Duração indicada pelo editor: numa 1.ª partida, com explicação de regras, costuma ser maior. Clique numa barra
        para ver os jogos dessa classe. {games.length - withTime.length > 0 && `${games.length - withTime.length} jogos sem duração não aparecem.`}
      </p>
    </section>
  )
}
