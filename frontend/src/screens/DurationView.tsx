import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { esc, hideTip, one, showTip, transition, useWidth } from '../chart'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { bggUrl, fitsNight, fmtInt, fmtNum, fmtPlayers, type Filters, type Game } from '../data'

interface Bin {
  i: number
  label: string
  games: Game[] // sorted by rating, best first
  fit: number
}

const BIN = 30
const N_BINS = 7 // 0–30 … 150–180, > 180
const HEIGHT = 340
const M = { top: 34, right: 16, bottom: 46, left: 44 }
const GAP = 2 // between the orange and grey segments
const PAGE = 15

export function DurationView({ games, filters, scope }: { games: Game[]; filters: Filters; scope: string }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<number | null>(null)

  const withTime = useMemo(() => games.filter((g) => g.t && g.t > 0), [games])
  const median = d3.median(withTime, (g) => g.t!) ?? 0

  const bins: Bin[] = useMemo(
    () =>
      d3.range(N_BINS).map((i) => {
        const inBin = withTime
          .filter((g) => Math.min(N_BINS - 1, Math.ceil(g.t! / BIN) - 1) === i)
          .sort((a, b) => (b.r ?? 0) - (a.r ?? 0))
        return {
          i,
          label: i === N_BINS - 1 ? `> ${i * BIN}` : `${i * BIN}–${(i + 1) * BIN}`,
          games: inBin,
          fit: inBin.filter((g) => fitsNight(g, filters)).length,
        }
      }),
    [withTime, filters],
  )
  const fitTotal = d3.sum(bins, (b) => b.fit)

  useEffect(() => {
    if (!width) return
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
      .text('Duração em minutos →')

    // bars: orange segment (fits the night) stacked under the grey remainder
    const bars = root
      .selectAll<SVGGElement, Bin>('g.bar')
      .data(bins, (b) => b.i)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'bar')
        g.append('rect').attr('class', 'seg-rest').attr('y', h).attr('height', 0)
        g.append('rect').attr('class', 'seg-fit').attr('y', h).attr('height', 0)
        g.append('text').attr('class', 'bar-label').attr('y', h).attr('text-anchor', 'middle')
        g.append('rect').attr('class', 'hit') // generous hit target: the whole column
        return g
      })
      .attr('transform', (b) => `translate(${x(b.i)},0)`)
      .classed('is-selected', (b) => b.i === selected)
      .classed('is-dimmed', (b) => selected != null && b.i !== selected)

    bars
      .select('rect.seg-fit')
      .attr('width', bw)
      .transition(t)
      .attr('y', (b) => y(b.fit))
      .attr('height', (b) => h - y(b.fit))
    bars
      .select('rect.seg-rest')
      .attr('width', bw)
      .transition(t)
      .attr('y', (b) => y(b.games.length))
      .attr('height', (b) => Math.max(0, y(b.fit) - y(b.games.length) - (b.fit > 0 ? GAP : 0)))
    bars
      .select('text.bar-label')
      .attr('x', bw / 2)
      .transition(t)
      .attr('y', (b) => y(b.games.length) - 6)
      .text((b) => fmtInt(b.games.length))

    // reference lines
    const refs = [
      { id: 'median', m: median, label: `mediana ${Math.round(median)} min`, ty: -4 },
      { id: 'limit', m: filters.maxDuration, label: `limite da noite: ${filters.maxDuration} min`, ty: -18 },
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
          <div class="tip-row"><span><i class="sw sw-fit"></i>Cabem na noite</span><b>${fmtInt(b.fit)}</b></div>
          ${b.games.length ? '<div class="tip-sub">Melhor nota</div>' : ''}
          ${b.games
            .slice(0, 3)
            .map((g) => `<div class="tip-row"><span>${esc(g.n)}</span><b>${fmtNum(g.r ?? 0)}</b></div>`)
            .join('')}
`,
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
      .on('click', (_, b) => setSelected((s) => (s === b.i ? null : b.i)))
  }, [width, bins, median, filters.maxDuration, selected, wrapRef])

  const sel = selected != null ? bins[selected] : null
  // another bar or new filters → back to page 1
  const paged = usePagination(sel?.games ?? [], PAGE, `${selected}|${JSON.stringify(filters)}`)

  return (
    <section className="panel chart-panel">
      <h2>
        Duração · {fmtInt(withTime.length)} jogos
        {scope}
      </h2>
      <div className="chart-wrap" ref={wrapRef}>
        <svg ref={svgRef} className="chart histogram" height={HEIGHT} role="img" aria-label="Histograma das durações" />
        <div className="tooltip" ref={tipRef} />
      </div>
      <div className="legend">
        <span>
          <i className="sw sw-fit" /> cabe na noite ({fmtInt(fitTotal)})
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
              {sel.label} min · {fmtInt(sel.games.length)} jogos
            </h3>
            <button className="btn btn-small" onClick={() => setSelected(null)}>
              Fechar
            </button>
          </div>
          <table className="games">
            <thead>
              <tr>
                <th>Jogo</th>
                <th>Jogadores</th>
                <th className="num">Duração</th>
                <th className="num">Complexidade</th>
                <th className="num">Nota</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((g) => (
                <tr key={g.id} className={fitsNight(g, filters) ? 'fits' : ''}>
                  <td>
                    <a href={bggUrl(g)} target="_blank" rel="noreferrer">
                      {g.n}
                    </a>
                    {g.y ? <span className="muted"> ({g.y})</span> : null}
                  </td>
                  <td>{fmtPlayers(g)}</td>
                  <td className="num">{g.t} min</td>
                  <td className="num">{g.w ? fmtNum(g.w) : '—'}</td>
                  <td className="num">
                    <b>{g.r ? fmtNum(g.r) : '—'}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination pager={paged.pager} />
        </div>
      )}
    </section>
  )
}
