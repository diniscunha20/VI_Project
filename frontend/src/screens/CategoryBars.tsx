import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { clip, esc, hideTip, keyButton, one, showTip, transition, useWidth } from '../chart'
import { fmtInt } from '../data'

import { REFERENCE_TOP, SHORT, type CategoryRow } from '../categories'
const ROW = 22
const LABEL_W = 180
const VALUE_W = 92
const AXIS = 22

type Sort = 'gap' | 'owned' | 'name'

/**
 * Ranked bars: how many owned games carry each category (bar) against how many a collection of the same size
 * would carry if it mirrored the most-voted BGG games (tick). Orange = short of the reference; click picks it.
 */
export function CategoryBars({ rows, candidates, selected, onSelect }: {
  rows: CategoryRow[]
  candidates: Map<string, number> // titles outside the collection that match the filters, per category
  selected: string | null
  onSelect: (name: string) => void
}) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [sort, setSort] = useState<Sort>('gap')

  const shown = useMemo(() => {
    const by: Record<Sort, (a: CategoryRow, b: CategoryRow) => number> = {
      gap: (a, b) => b.expected - b.owned - (a.expected - a.owned),
      // fewest owned first (ties: the one with the larger reference, i.e. the bigger hole)
      owned: (a, b) => a.owned - b.owned || b.expected - a.expected,
      name: (a, b) => a.name.localeCompare(b.name),
    }
    return [...rows].sort(by[sort])
  }, [rows, sort])

  useEffect(() => {
    if (!width || !svgRef.current) {
      return
    }
    const height = shown.length * ROW + AXIS
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const t = transition(svg, 400)
    const max = d3.max(shown, (r) => Math.max(r.owned, r.expected)) ?? 1
    const x = d3.scaleLinear().domain([0, max]).nice().range([LABEL_W, width - VALUE_W])
    const y = (i: number) => i * ROW

    // axis: hairline grid + ticks at the bottom
    const ticks = x.ticks(5)
    const tk = one(svg, 'g', 'cb-axis')
      .selectAll<SVGGElement, number>('g')
        .data(ticks, (d) => d)
        .join((enter) => {
          const g = enter.append('g')
          g.append('line').attr('class', 'cb-grid')
          g.append('text').attr('class', 'cb-tick').attr('text-anchor', 'middle')
          return g
        })
          .attr('transform', (d) => `translate(${x(d)},0)`)
    tk.select('line').attr('y1', 0).attr('y2', height - AXIS)
    tk.select('text').attr('y', height - 6).text((d) => fmtInt(d))

    const row = one(svg, 'g', 'cb-rows')
      .selectAll<SVGGElement, CategoryRow>('g.cb-row')
        .data(shown, (r) => r.name)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'cb-row').attr('transform', (_, i) => `translate(0,${y(i)})`)
          g.append('rect').attr('class', 'cb-bg')
          g.append('text').attr('class', 'cb-name')
          g.append('rect').attr('class', 'cb-bar').attr('x', LABEL_W).attr('width', 0)
          g.append('line').attr('class', 'cb-ref').attr('x1', LABEL_W).attr('x2', LABEL_W) // grows from the axis start
          g.append('text').attr('class', 'cb-val')
          return g
        })
          .classed('short', (r) => r.owned < SHORT * r.expected)
          .classed('is-selected', (r) => r.name === selected)
    row.transition(t).attr('transform', (_, i) => `translate(0,${y(i)})`)
    row.select('rect.cb-bg').attr('x', 0).attr('width', width).attr('height', ROW)
    row
      .select('text.cb-name')
        .attr('x', LABEL_W - 10)
        .attr('y', ROW / 2 + 4)
        .attr('text-anchor', 'end')
        .text((r) => clip(r.name, LABEL_W - 16, 6.4))
    row
      .select('rect.cb-bar')
        .attr('y', 5)
        .attr('height', ROW - 10)
        .attr('rx', 2)
        .transition(t)
        .attr('width', (r) => Math.max(0, x(r.owned) - LABEL_W))
    row
      .select('line.cb-ref')
        .attr('y1', 2)
        .attr('y2', ROW - 2)
        .transition(t)
        .attr('x1', (r) => x(r.expected))
        .attr('x2', (r) => x(r.expected))
    // "12 / 18": owned / reference, outside the bars on the right
    row
      .select('text.cb-val')
        .attr('x', width - VALUE_W + 10)
        .attr('y', ROW / 2 + 4)
        .text((r) => `${fmtInt(r.owned)} / ${fmtInt(Math.round(r.expected))}`)

    row
      .on('mousemove', (ev: MouseEvent, r) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(r.name)}</div>` +
            `<div class="tip-row"><span>Na coleção</span><b>${fmtInt(r.owned)}</b></div>` +
            `<div class="tip-row"><span>Referência</span><b>${fmtInt(Math.round(r.expected))}</b></div>` +
            (r.owned < SHORT * r.expected
              ? `<div class="tip-sub accent">Faltam ~${fmtInt(Math.round(r.expected - r.owned))} para a referência</div>`
              : '') +
            `<div class="tip-row"><span>Candidatos fora da coleção</span><b>${fmtInt(candidates.get(r.name) ?? 0)}</b></div>` +
            '<div class="tip-sub">Clique para ver os candidatos</div>',
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
      .on('click', (_, r) => onSelect(r.name))
    keyButton(row, (r) => `${r.name}: ${r.owned} na coleção, referência ${Math.round(r.expected)}`, (r) => onSelect(r.name))
  }, [width, shown, selected, onSelect, candidates, wrapRef])

  return (
    <section className="panel chart-panel category-bars">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Categorias: coleção vs referência</h2>
          <p className="sub">
            Jogos por categoria na coleção vs. o esperado pelos {fmtInt(REFERENCE_TOP)} mais votados do BGG.
          </p>
        </div>
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Ordenar categorias">
            {(
              [
                ['gap', 'Maior falta'],
                ['owned', 'Menos na coleção'],
                ['name', 'Nome'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} aria-pressed={sort === k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="cb-scroll">
        <div className="chart-wrap" ref={wrapRef}>
          <svg ref={svgRef} className="chart cb-svg" role="img" aria-label="Categorias da coleção comparadas com a referência" />
          <div className="tooltip" ref={tipRef} />
        </div>
      </div>
      <div className="legend">
        <span>
          <i className="sw sw-rest" /> na coleção
        </span>
        <span>
          <i className="sw sw-fit" /> em falta (abaixo de {Math.round(SHORT * 100)}% da referência)
        </span>
        <span>
          <i className="sw-line sw-line-solid" /> referência
        </span>
      </div>
    </section>
  )
}
