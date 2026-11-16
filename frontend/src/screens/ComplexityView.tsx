import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { escapeHtml, placeTip } from '../components/tooltip'
import { bggUrl, eventOf, fitsNight, fmtNum, type Filters, type Game } from '../data'
import { motion, useWidth } from '../hooks'

interface Props {
  games: Game[]
  filters: Filters
}

type Domain = { x: [number, number]; y: [number, number] }

const HEIGHT = 440
const M = { top: 28, right: 20, bottom: 46, left: 44 }
const SIZE = 8 // marker side (px)
const N_LABEL_FIT = 8
const N_LABEL_REST = 4

export function ComplexityView({ games, filters }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  // zoom and pinned game are remembered per filtered pool: a filter change resets them
  const [zoomState, setZoomState] = useState<{ pool: Game[]; d: Domain } | null>(null)
  const zoom = zoomState?.pool === games ? zoomState.d : null
  const [pinnedState, setPinned] = useState<Game | null>(null)

  const pts = useMemo(
    () =>
      games
        .filter((g) => g.w != null && g.w > 0 && g.r != null && g.r > 0)
        .map((g) => ({ g, fit: fitsNight(g, filters) }))
        // draw grey first so the orange games sit on top
        .sort((a, b) => Number(a.fit) - Number(b.fit) || (a.g.r ?? 0) - (b.g.r ?? 0)),
    [games, filters],
  )
  const nFit = pts.filter((p) => p.fit).length
  const corr = useMemo(() => pearson(pts.map((p) => [p.g.w!, p.g.r!])), [pts])

  const fullDomain: Domain = useMemo(() => {
    const ry = d3.extent(pts, (p) => p.g.r!) as [number, number]
    const lo = ry[0] ?? 5
    const hi = ry[1] ?? 8
    return { x: [1, 5], y: [Math.floor(lo * 2) / 2, Math.ceil(hi * 2) / 2] }
  }, [pts])

  const pinned = pinnedState && pts.some((p) => p.g.id === pinnedState.id) ? pinnedState : null

  useEffect(() => {
    if (!width || !svgRef.current) return
    const w = width - M.left - M.right
    const h = HEIGHT - M.top - M.bottom
    const dom = zoom ?? fullDomain
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${HEIGHT}`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t = svg.transition().duration(motion(500)).ease(d3.easeCubicOut) as d3.Transition<any, any, any, any>

    const x = d3.scaleLinear().domain(dom.x).range([0, w])
    const y = d3.scaleLinear().domain(dom.y).range([h, 0])

    const root = svg
      .selectAll<SVGGElement, null>('g.root')
      .data([null])
      .join('g')
      .attr('class', 'root')
      .attr('transform', `translate(${M.left},${M.top})`)

    svg
      .selectAll('defs')
      .data([null])
      .join('defs')
      .selectAll('clipPath')
      .data([null])
      .join('clipPath')
      .attr('id', 'scatter-clip')
      .selectAll('rect')
      .data([null])
      .join('rect')
      .attr('x', -SIZE)
      .attr('y', -SIZE)
      .attr('width', w + SIZE * 2)
      .attr('height', h + SIZE * 2)

    root
      .selectAll<SVGGElement, null>('g.x-axis')
      .data([null])
      .join('g')
      .attr('class', 'axis x-axis')
      .attr('transform', `translate(0,${h})`)
      .transition(t)
      .call(d3.axisBottom(x).ticks(zoom ? 8 : 4).tickSize(-h).tickSizeOuter(0).tickPadding(8).tickFormat((d) => fmtNum(+d, zoom ? 1 : 0)))
      .call((g) => g.select('.domain').remove())
    root
      .selectAll<SVGGElement, null>('g.y-axis')
      .data([null])
      .join('g')
      .attr('class', 'axis y-axis')
      .transition(t)
      .call(d3.axisLeft(y).ticks(6).tickSize(-w).tickSizeOuter(0).tickFormat((d) => fmtNum(+d)))
      .call((g) => g.select('.domain').remove())

    root
      .selectAll('text.x-title')
      .data([null])
      .join('text')
      .attr('class', 'axis-title x-title')
      .attr('x', w / 2)
      .attr('y', h + 40)
      .attr('text-anchor', 'middle')
      .text('Complexidade: 1 leve → 5 pesado')
    root
      .selectAll('text.y-title')
      .data([null])
      .join('text')
      .attr('class', 'axis-title y-title')
      .attr('x', -M.left)
      .attr('y', -14)
      .text('Nota ↑')

    // complexity limit
    const lim = root
      .selectAll<SVGGElement, number>('g.ref-limit')
      .data([filters.maxComplexity])
      .join((enter) => {
        const g = enter.append('g').attr('class', 'ref ref-limit')
        g.append('line')
        g.append('text')
        return g
      })
    lim.select('line').attr('y1', -10).attr('y2', h)
    lim
      .select('text')
      .attr('x', 5)
      .attr('y', -14)
      .text((d) => `limite da noite: ${fmtNum(d)}`)
    lim
      .transition(t)
      .attr('transform', (d) => `translate(${x(d)},0)`)
      .style('opacity', (d) => (d >= dom.x[0] && d <= dom.x[1] ? 1 : 0))

    // points
    const plot = root
      .selectAll<SVGGElement, null>('g.plot')
      .data([null])
      .join('g')
      .attr('class', 'plot')
      .attr('clip-path', 'url(#scatter-clip)')

    plot
      .selectAll<SVGRectElement, (typeof pts)[number]>('rect.pt')
      .data(pts, (p) => p.g.id)
      .join(
        (enter) =>
          enter
            .append('rect')
            .attr('class', 'pt')
            .attr('width', SIZE)
            .attr('height', SIZE)
            .attr('rx', 1.5)
            .attr('x', (p) => x(p.g.w!) - SIZE / 2)
            .attr('y', (p) => y(p.g.r!) - SIZE / 2)
            .style('opacity', 0)
            .call((e) => e.transition(t).style('opacity', 1)),
        (update) => update,
        (exit) => exit.transition(t).style('opacity', 0).remove(),
      )
      .classed('fit', (p) => p.fit)
      .classed('pinned', (p) => p.g.id === pinned?.id)
      .order()
      .transition(t)
      .attr('x', (p) => x(p.g.w!) - SIZE / 2)
      .attr('y', (p) => y(p.g.r!) - SIZE / 2)

    // direct labels for the best-rated games, placed greedily to avoid overlaps
    const inView = (p: (typeof pts)[number]) =>
      p.g.w! >= dom.x[0] && p.g.w! <= dom.x[1] && p.g.r! >= dom.y[0] && p.g.r! <= dom.y[1]
    const byRating = [...pts].filter(inView).sort((a, b) => b.g.r! - a.g.r!)
    const candidates = [
      ...byRating.filter((p) => p.fit).slice(0, N_LABEL_FIT),
      ...byRating.filter((p) => !p.fit).slice(0, N_LABEL_REST),
    ]
    if (pinned && !candidates.some((p) => p.g.id === pinned.id)) {
      const pp = pts.find((p) => p.g.id === pinned.id)
      if (pp && inView(pp)) candidates.unshift(pp)
    }
    const labels = placeLabels(
      candidates.map((p) => ({ id: p.g.id, text: p.g.n, fit: p.fit, cx: x(p.g.w!), cy: y(p.g.r!) })),
      pts.filter(inView).map((p) => [x(p.g.w!), y(p.g.r!)] as [number, number]),
      w,
      h,
    )
    root
      .selectAll<SVGTextElement, (typeof labels)[number]>('text.pt-label')
      .data(labels, (l) => l.id)
      .join('text')
      .attr('class', (l) => `pt-label${l.fit ? ' fit' : ''}`)
      .attr('text-anchor', (l) => l.anchor)
      .attr('x', (l) => l.x)
      .attr('y', (l) => l.y)
      .text((l) => l.text)

    // hover ring
    const ring = root
      .selectAll<SVGRectElement, null>('rect.hover-ring')
      .data([null])
      .join('rect')
      .attr('class', 'hover-ring')
      .attr('width', SIZE + 6)
      .attr('height', SIZE + 6)
      .attr('rx', 3)
      .style('display', 'none')

    // interaction: brush to zoom, nearest-point hover/click via Delaunay
    const visible = pts.filter(inView)
    const delaunay = d3.Delaunay.from(
      visible,
      (p) => x(p.g.w!),
      (p) => y(p.g.r!),
    )
    const nearest = (mx: number, my: number) => {
      if (!visible.length) return null
      const i = delaunay.find(mx, my)
      const p = visible[i]
      const dist = Math.hypot(x(p.g.w!) - mx, y(p.g.r!) - my)
      return dist <= 18 ? p : null
    }

    const brush = d3
      .brush<null>()
      .extent([
        [0, 0],
        [w, h],
      ])
      .on('end', (ev: d3.D3BrushEvent<null>) => {
        const s = ev.selection as [[number, number], [number, number]] | null
        if (!ev.sourceEvent) return
        if (s) {
          const [[x0, y0], [x1, y1]] = s
          brushG.call(brush.move, null)
          if (x1 - x0 < 6 || y1 - y0 < 6) return
          setZoomState({ pool: games, d: { x: [x.invert(x0), x.invert(x1)], y: [y.invert(y1), y.invert(y0)] } })
        } else {
          const [mx, my] = d3.pointer(ev.sourceEvent, root.node())
          const p = nearest(mx, my)
          setPinned((cur) => (p && cur?.id !== p.g.id ? p.g : null))
        }
      })

    const brushG = root
      .selectAll<SVGGElement, null>('g.brush')
      .data([null])
      .join('g')
      .attr('class', 'brush')
      .call(brush)

    brushG
      .on('mousemove.tip', (ev: MouseEvent) => {
        const [mx, my] = d3.pointer(ev, root.node())
        const p = nearest(mx, my)
        if (!p) return hide()
        ring
          .style('display', null)
          .attr('x', x(p.g.w!) - SIZE / 2 - 3)
          .attr('y', y(p.g.r!) - SIZE / 2 - 3)
        brushG.style('cursor', 'pointer')
        const g = p.g
        tipRef.current!.innerHTML = `
          <div class="tip-title">${escapeHtml(g.n)}${g.y ? ` <span class="muted">(${g.y})</span>` : ''}</div>
          <div class="tip-row"><span>Nota (bayesiana)</span><b>${fmtNum(g.r!, 2)}</b></div>
          <div class="tip-row"><span>Complexidade</span><b>${fmtNum(g.w!, 2)}</b></div>
          <div class="tip-row"><span>Duração</span><b>${g.t ? `${g.t} min` : '—'}</b></div>
          <div class="tip-row"><span>Jogadores</span><b>${g.p0 === g.p1 ? g.p0 : `${g.p0}–${g.p1}`}</b></div>
          <div class="tip-row"><span>Votos</span><b>${g.v.toLocaleString('pt-PT')}</b></div>
          <div class="tip-row"><span>Cabe na noite</span><b class="${p.fit ? 'accent' : ''}">${p.fit ? 'sim' : 'não'}</b></div>`
        placeTip(tipRef.current!, wrapRef.current!, ev)
      })
      .on('mouseleave.tip', hide)
      .on('dblclick', () => setZoomState(null))

    function hide() {
      ring.style('display', 'none')
      brushG.style('cursor', null)
      if (tipRef.current) tipRef.current.style.opacity = '0'
    }
  }, [width, pts, zoom, fullDomain, filters.maxComplexity, pinned, wrapRef, games])

  const ev = eventOf(filters)

  return (
    <section className="panel chart-panel">
      <div className="panel-head">
        <div>
          <h2>
            Complexidade × nota bayesiana · {pts.length.toLocaleString('pt-PT')} jogos
            {ev.categories ? ` de ${ev.label}` : ''}
          </h2>
          <p className="sub">
            <b className="accent">Laranja</b> = cabe na noite (complexidade ≤ {fmtNum(filters.maxComplexity)} e ≤{' '}
            {filters.maxDuration} min) · <b>{nFit.toLocaleString('pt-PT')}</b> jogos · nomes só nos principais
          </p>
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
          <i className="sw sw-fit" /> cabe na noite
        </span>
        <span>
          <i className="sw sw-light" /> não cabe
        </span>
        <span>
          <i className="sw-line sw-line-accent" /> limite de complexidade
        </span>
        <span className="muted">Arraste para ampliar · duplo clique para repor · clique num jogo para fixar</span>
      </div>

      {pinned && (
        <div className="pinned-card">
          <div>
            <div className="panel-kicker">{fitsNight(pinned, filters) ? 'Cabe na noite' : 'Não cabe na noite'}</div>
            <h3>
              <a href={bggUrl(pinned)} target="_blank" rel="noreferrer">
                {pinned.n}
              </a>{' '}
              {pinned.y && <span className="muted">({pinned.y})</span>}
            </h3>
            <p className="sub">
              {pinned.t} min · complexidade {fmtNum(pinned.w!, 2)} · nota {fmtNum(pinned.r!, 2)} ·{' '}
              {pinned.p0 === pinned.p1 ? pinned.p0 : `${pinned.p0}–${pinned.p1}`} jogadores ·{' '}
              {pinned.v.toLocaleString('pt-PT')} votos
            </p>
            <p className="note">{pinned.c.join(' · ')}</p>
          </div>
          <button className="btn btn-small" onClick={() => setPinned(null)}>
            Fechar
          </button>
        </div>
      )}

      <p className="note foot">
        Correlação ≠ causalidade: os jogos pesados têm notas altas sobretudo porque quem vota no BGG são entusiastas.
        {corr != null && ` Correlação de Pearson neste conjunto: r = ${fmtNum(corr, 2)}.`}
      </p>
    </section>
  )
}

function pearson(xy: [number, number][]): number | null {
  if (xy.length < 3) return null
  const mx = d3.mean(xy, (d) => d[0])!
  const my = d3.mean(xy, (d) => d[1])!
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (const [a, b] of xy) {
    sxy += (a - mx) * (b - my)
    sxx += (a - mx) ** 2
    syy += (b - my) ** 2
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null
}

interface LabelIn {
  id: number
  text: string
  fit: boolean
  cx: number
  cy: number
}
interface LabelOut extends LabelIn {
  x: number
  y: number
  anchor: 'start' | 'end'
}

/** Greedy placement: try right, left, above, below; drop a label if every slot collides. */
function placeLabels(items: LabelIn[], points: [number, number][], w: number, h: number): LabelOut[] {
  const CHAR = 6.2 // approx. px per char at 11px
  const LH = 12
  const boxes: { x0: number; y0: number; x1: number; y1: number }[] = []
  const out: LabelOut[] = []
  const overlaps = (b: (typeof boxes)[number]) =>
    boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
  const pointsInside = (b: (typeof boxes)[number]) =>
    points.reduce((n, [px, py]) => n + (px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1 ? 1 : 0), 0)

  for (const it of items) {
    const tw = it.text.length * CHAR
    const off = SIZE / 2 + 4
    const slots: { x: number; y: number; anchor: 'start' | 'end'; box: (typeof boxes)[number] }[] = [
      { x: it.cx + off, y: it.cy + 4, anchor: 'start', box: { x0: it.cx + off, y0: it.cy - LH / 2, x1: it.cx + off + tw, y1: it.cy + LH / 2 } },
      { x: it.cx - off, y: it.cy + 4, anchor: 'end', box: { x0: it.cx - off - tw, y0: it.cy - LH / 2, x1: it.cx - off, y1: it.cy + LH / 2 } },
      { x: it.cx - 2, y: it.cy - off - 2, anchor: 'start', box: { x0: it.cx - 2, y0: it.cy - off - LH, x1: it.cx - 2 + tw, y1: it.cy - off } },
      { x: it.cx - 2, y: it.cy + off + 10, anchor: 'start', box: { x0: it.cx - 2, y0: it.cy + off, x1: it.cx - 2 + tw, y1: it.cy + off + LH } },
    ]
    const ok = slots
      .filter((s) => s.box.x0 >= 0 && s.box.x1 <= w && s.box.y0 >= 0 && s.box.y1 <= h && !overlaps(s.box))
      .sort((a, b) => pointsInside(a.box) - pointsInside(b.box))[0]
    if (!ok) continue
    boxes.push(ok.box, { x0: it.cx - SIZE / 2, y0: it.cy - SIZE / 2, x1: it.cx + SIZE / 2, y1: it.cy + SIZE / 2 })
    out.push({ ...it, x: ok.x, y: ok.y, anchor: ok.anchor })
  }
  return out
}
