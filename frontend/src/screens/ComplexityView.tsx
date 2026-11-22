import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { esc, hideTip, one, showTip, transition, useWidth } from '../chart'
import { gameUrl, fitsNight, hasMinRating, fmtInt, fmtNum, fmtPlayers, type Filters, type Game } from '../data'

type Domain = { x: [number, number]; y: [number, number] }
type Pt = { g: Game; fit: boolean; w: number; r: number }

const HEIGHT = 440
const M = { top: 28, right: 20, bottom: 46, left: 44 }
const SIZE = 8 // marker side (px)
const N_LABEL_FIT = 8
const N_LABEL_REST = 4

export function ComplexityView({ games, filters, scope, selectedIds }: { games: Game[]; filters: Filters; scope: string; selectedIds?: Set<number> }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  // zoom is remembered per filtered pool: a filter change resets it
  const [zoomState, setZoomState] = useState<{ pool: Game[]; d: Domain } | null>(null)
  const zoom = zoomState?.pool === games ? zoomState.d : null
  const [pinnedState, setPinned] = useState<Game | null>(null)

  const pts: Pt[] = useMemo(
    () =>
      games
        .filter((g) => g.w && g.r)
        .map((g) => ({ g, fit: selectedIds?.has(g.id) ?? fitsNight(g, filters), w: g.w!, r: g.r! }))
        // draw grey first so the orange games sit on top
        .sort((a, b) => Number(a.fit) - Number(b.fit) || a.r - b.r),
    [games, filters, selectedIds],
  )
  const nFit = pts.filter((p) => p.fit).length
  const corr = pts.length < 3 ? null : pearson(pts)
  const pinned = pts.find((p) => p.g.id === pinnedState?.id)?.g ?? null

  useEffect(() => {
    if (!width) return
    const w = width - M.left - M.right
    const h = HEIGHT - M.top - M.bottom
    const [lo = 5, hi = 8] = d3.extent(pts, (p) => p.r)
    const dom = zoom ?? { x: [1, 5], y: [Math.floor(lo * 2) / 2, Math.ceil(hi * 2) / 2] }
    const svg = d3.select(svgRef.current!).attr('viewBox', `0 0 ${width} ${HEIGHT}`)
    const t = transition(svg, 500)

    const x = d3.scaleLinear().domain(dom.x).range([0, w])
    const y = d3.scaleLinear().domain(dom.y).range([h, 0])
    const inView = (p: Pt) => p.w >= dom.x[0] && p.w <= dom.x[1] && p.r >= dom.y[0] && p.r <= dom.y[1]
    const visible = pts.filter(inView)

    one(one(one(svg, 'defs', 'defs'), 'clipPath', 'clip').attr('id', 'scatter-clip'), 'rect', 'clip-rect')
      .attr('x', -SIZE)
      .attr('y', -SIZE)
      .attr('width', w + SIZE * 2)
      .attr('height', h + SIZE * 2)

    const root = one(svg, 'g', 'root').attr('transform', `translate(${M.left},${M.top})`)

    one(root, 'g', 'axis x-axis')
      .attr('transform', `translate(0,${h})`)
      .transition(t)
      .call(
        d3
          .axisBottom(x)
          .ticks(zoom ? 8 : 4)
          .tickSize(-h)
          .tickPadding(8)
          .tickFormat((d) => fmtNum(+d, zoom ? 1 : 0)),
      )
      .call((g) => g.select('.domain').remove())
    one(root, 'g', 'axis y-axis')
      .transition(t)
      .call(d3.axisLeft(y).ticks(6).tickSize(-w).tickFormat((d) => fmtNum(+d)))
      .call((g) => g.select('.domain').remove())
    one(root, 'text', 'axis-title x-title')
      .attr('x', w / 2)
      .attr('y', h + 40)
      .attr('text-anchor', 'middle')
      .text('Complexidade: 1 leve → 5 pesado')
    one(root, 'text', 'axis-title y-title').attr('x', -M.left).attr('y', -14).text('Nota ↑')

    // complexity limit
    const lim = one(root, 'g', 'ref ref-limit ref-complexity')
    one(lim, 'line', 'ref-line').attr('y1', -10).attr('y2', h)
    one(lim, 'text', 'ref-text').attr('x', 5).attr('y', -14).text(`limite da noite: ${fmtNum(filters.maxComplexity)}`)
    const m = filters.maxComplexity
    lim
      .transition(t)
      .attr('transform', `translate(${x(m)},0)`)
      .style('opacity', m >= dom.x[0] && m <= dom.x[1] ? 1 : 0)

    // rating limit (horizontal), only when a minimum is set
    const rl = one(root, 'g', 'ref ref-limit ref-rating')
    one(rl, 'line', 'ref-line').attr('x1', 0).attr('x2', w)
    one(rl, 'text', 'ref-text').attr('x', w).attr('y', -5).attr('text-anchor', 'end').text(`nota mínima: ${fmtNum(filters.minRating)}`)
    const rm = filters.minRating
    rl.transition(t)
      .attr('transform', `translate(0,${y(rm)})`)
      .style('opacity', hasMinRating(filters) && rm >= dom.y[0] && rm <= dom.y[1] ? 1 : 0)

    // points
    const px = (p: Pt) => x(p.w) - SIZE / 2
    const py = (p: Pt) => y(p.r) - SIZE / 2
    one(root, 'g', 'plot')
      .attr('clip-path', 'url(#scatter-clip)')
      .selectAll<SVGRectElement, Pt>('rect.pt')
      .data(pts, (p) => p.g.id)
      .join(
        (enter) =>
          enter
            .append('rect')
            .attr('class', 'pt')
            .attr('width', SIZE)
            .attr('height', SIZE)
            .attr('rx', 1.5)
            .attr('x', px)
            .attr('y', py)
            .style('opacity', 0)
            .call((e) => e.transition(t).style('opacity', 1)),
        (update) => update,
        (exit) => exit.transition(t).style('opacity', 0).remove(),
      )
      .classed('fit', (p) => p.fit)
      .classed('pinned', (p) => p.g.id === pinned?.id)
      .order()
      .transition(t)
      .attr('x', px)
      .attr('y', py)

    // direct labels for the best-rated games (+ the pinned one), placed to avoid overlaps
    const byRating = [...visible].sort((a, b) => b.r - a.r)
    const candidates = [
      ...byRating.filter((p) => p.fit).slice(0, N_LABEL_FIT),
      ...byRating.filter((p) => !p.fit).slice(0, N_LABEL_REST),
    ]
    const pp = visible.find((p) => p.g.id === pinned?.id)
    if (pp && !candidates.includes(pp)) candidates.unshift(pp)
    const labels = placeLabels(
      candidates.map((p) => ({ id: p.g.id, text: p.g.n, fit: p.fit, cx: x(p.w), cy: y(p.r) })),
      visible.map((p) => [x(p.w), y(p.r)]),
      w,
      h,
    )
    root
      .selectAll<SVGTextElement, LabelOut>('text.pt-label')
      .data(labels, (l) => l.id)
      .join('text')
      .attr('class', (l) => `pt-label${l.fit ? ' fit' : ''}`)
      .attr('text-anchor', (l) => l.anchor)
      .attr('x', (l) => l.x)
      .attr('y', (l) => l.y)
      .text((l) => l.text)

    const ring = one(root, 'rect', 'hover-ring')
      .attr('width', SIZE + 6)
      .attr('height', SIZE + 6)
      .attr('rx', 3)
      .style('display', 'none')

    // interaction: brush to zoom, nearest-point hover/click via Delaunay
    const delaunay = d3.Delaunay.from(visible, (p) => x(p.w), (p) => y(p.r))
    const nearest = (ev: Event) => {
      if (!visible.length) return null
      const [mx, my] = d3.pointer(ev, root.node())
      const p = visible[delaunay.find(mx, my)]
      return Math.hypot(x(p.w) - mx, y(p.r) - my) <= 18 ? p : null
    }

    const brushG = one(root, 'g', 'brush')
    const brush = d3
      .brush()
      .extent([
        [0, 0],
        [w, h],
      ])
      .on('end', (ev: d3.D3BrushEvent<null>) => {
        if (!ev.sourceEvent) return
        const s = ev.selection as [[number, number], [number, number]] | null
        if (!s) {
          const p = nearest(ev.sourceEvent)
          setPinned((cur) => (p && cur?.id !== p.g.id ? p.g : null))
          return
        }
        brushG.call(brush.move, null)
        const [[x0, y0], [x1, y1]] = s
        if (x1 - x0 >= 6 && y1 - y0 >= 6)
          setZoomState({ pool: games, d: { x: [x.invert(x0), x.invert(x1)], y: [y.invert(y1), y.invert(y0)] } })
      })

    const hide = () => {
      ring.style('display', 'none')
      brushG.style('cursor', null)
      hideTip(tipRef.current)
    }

    brushG
      .call(brush)
      .on('mousemove.tip', (ev: MouseEvent) => {
        const p = nearest(ev)
        if (!p) return hide()
        const g = p.g
        ring.style('display', null).attr('x', px(p) - 3).attr('y', py(p) - 3)
        brushG.style('cursor', 'pointer')
        const row = (k: string, v: string) => `<div class="tip-row"><span>${k}</span>${v}</div>`
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(g.n)}${g.y ? ` <span class="muted">(${g.y})</span>` : ''}</div>` +
            row('Nota (bayesiana)', `<b>${fmtNum(p.r, 2)}</b>`) +
            row('Complexidade', `<b>${fmtNum(p.w, 2)}</b>`) +
            row('Duração', `<b>${g.t ? `${g.t} min` : '—'}</b>`) +
            row('Jogadores', `<b>${fmtPlayers(g)}</b>`) +
            row('Votos', `<b>${fmtInt(g.v)}</b>`) +
            row('Cabe na noite', `<b class="${p.fit ? 'accent' : ''}">${p.fit ? 'sim' : 'não'}</b>`),
        )
      })
      .on('mouseleave.tip', hide)
      .on('dblclick', () => setZoomState(null))
  }, [width, pts, zoom, filters, pinned, wrapRef, games])


  return (
    <section className="panel chart-panel">
      <div className="panel-head">
        <div>
          <h2>
            Complexidade × nota · {fmtInt(pts.length)} jogos
            {scope}
          </h2>
        </div>
        {zoom && (
          <button className="btn btn-small" onClick={() => setZoomState(null)}>
            Repor zoom
          </button>
        )}
      </div>
      <div className="chart-wrap" ref={wrapRef}>
        <svg ref={svgRef} className="chart scatter" height={HEIGHT} role="img" aria-label="Dispersão complexidade × nota" />
        <div className="tooltip" ref={tipRef} />
      </div>
      <div className="legend">
        <span>
          <i className="sw sw-fit" /> cabe na noite ({fmtInt(nFit)})
        </span>
        <span>
          <i className="sw sw-light" /> não cabe
        </span>
        <span>
          <i className="sw-line sw-line-accent" /> limites de complexidade e nota
        </span>
        {corr != null && <span>Pearson r = {fmtNum(corr, 2)}</span>}
      </div>

      {pinned && (
        <div className="pinned-card">
          <div>
            <div className="panel-kicker">{(selectedIds?.has(pinned.id) ?? fitsNight(pinned, filters)) ? 'Cabe na noite' : 'Não cabe na noite'}</div>
            <h3>
              <a href={gameUrl(pinned)}>
                {pinned.n}
              </a>{' '}
              {pinned.y && <span className="muted">({pinned.y})</span>}
            </h3>
            <p className="sub">
              {pinned.t} min · complexidade {fmtNum(pinned.w!, 2)} · nota {fmtNum(pinned.r!, 2)} · {fmtPlayers(pinned)}{' '}
              jogadores · {fmtInt(pinned.v)} votos
            </p>
            <p className="note">{pinned.c.join(' · ')}</p>
          </div>
          <button className="btn btn-small" onClick={() => setPinned(null)}>
            Fechar
          </button>
        </div>
      )}
    </section>
  )
}

function pearson(pts: Pt[]): number | null {
  const mx = d3.mean(pts, (p) => p.w)!
  const my = d3.mean(pts, (p) => p.r)!
  const sxy = d3.sum(pts, (p) => (p.w - mx) * (p.r - my))
  const sxx = d3.sum(pts, (p) => (p.w - mx) ** 2)
  const syy = d3.sum(pts, (p) => (p.r - my) ** 2)
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null
}

type Box = { x0: number; y0: number; x1: number; y1: number }
type LabelIn = { id: number; text: string; fit: boolean; cx: number; cy: number }
type LabelOut = LabelIn & { x: number; y: number; anchor: 'start' | 'end' }

/** Greedy placement: try right, left, above, below; drop a label if every slot collides. */
function placeLabels(items: LabelIn[], points: number[][], w: number, h: number): LabelOut[] {
  const CHAR = 6.2 // approx. px per char at 11px
  const LH = 12
  const off = SIZE / 2 + 4
  const boxes: Box[] = []
  const out: LabelOut[] = []
  const overlaps = (b: Box) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
  const pointsInside = (b: Box) => points.filter(([px, py]) => px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1).length

  for (const it of items) {
    const { cx, cy } = it
    const tw = it.text.length * CHAR
    const slots = [
      { x: cx + off, y: cy + 4, anchor: 'start', box: { x0: cx + off, y0: cy - LH / 2, x1: cx + off + tw, y1: cy + LH / 2 } },
      { x: cx - off, y: cy + 4, anchor: 'end', box: { x0: cx - off - tw, y0: cy - LH / 2, x1: cx - off, y1: cy + LH / 2 } },
      { x: cx - 2, y: cy - off - 2, anchor: 'start', box: { x0: cx - 2, y0: cy - off - LH, x1: cx - 2 + tw, y1: cy - off } },
      { x: cx - 2, y: cy + off + 10, anchor: 'start', box: { x0: cx - 2, y0: cy + off, x1: cx - 2 + tw, y1: cy + off + LH } },
    ] as const
    const ok = slots
      .filter(({ box: b }) => b.x0 >= 0 && b.x1 <= w && b.y0 >= 0 && b.y1 <= h && !overlaps(b))
      .sort((a, b) => pointsInside(a.box) - pointsInside(b.box))[0]
    if (!ok) continue
    boxes.push(ok.box, { x0: cx - SIZE / 2, y0: cy - SIZE / 2, x1: cx + SIZE / 2, y1: cy + SIZE / 2 })
    out.push({ ...it, x: ok.x, y: ok.y, anchor: ok.anchor })
  }
  return out
}
