import * as d3 from 'd3'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { clip, esc, hideTip, keyButton, one, showTip, transition, useWidth } from '../chart'
import { binLabel, durationBin, fmtDate, fmtGames, fmtInt, fmtNum, fmtPlayerCount, fmtPlayers, gameUrl, KIND_LABEL, N_BINS, PLAYER_COUNTS, pollLevel, type Game, type Kind, type LudoEvent } from '../data'
import type { LibraryApi } from '../library'

/** An event with its games looked up (games no longer in the dataset are dropped). */
const eventUrl = (ev: LudoEvent) => `#eventos?id=${encodeURIComponent(ev.id)}`
const openEvent = (ev: LudoEvent) => {
  location.hash = eventUrl(ev)
}

type EvGames = { ev: LudoEvent; games: Game[] }

// ---------- summary metrics: one bar chart per metric, one bar per event ----------

type Metric = {
  id: string
  title: string
  /** value for one event; null = no game has the data */
  value: (gs: Game[]) => number | null
  fmt: (x: number) => string
  /** what the tooltip adds under the value (min–max, etc.) */
  detail?: (gs: Game[]) => string
  /** upper end of the axis (so 1–5 complexity isn't stretched to the largest event) */
  max?: number
}

const vals = (gs: Game[], f: (g: Game) => number | null | undefined) =>
  gs.map(f).filter((x): x is number => x != null && x > 0)
const mean = (xs: number[]) => (xs.length ? d3.mean(xs)! : null)
const range = (xs: number[], fmt: (x: number) => string) =>
  xs.length ? `mín. ${fmt(d3.min(xs)!)} · mediana ${fmt(d3.median(xs)!)} · máx. ${fmt(d3.max(xs)!)}` : 'sem dados'

const METRICS: Metric[] = [
  { id: 'n', title: 'Jogos no evento', value: (gs) => gs.length, fmt: fmtInt },
  {
    id: 't',
    title: 'Duração média (min)',
    value: (gs) => mean(vals(gs, (g) => g.t)),
    fmt: (x) => fmtInt(Math.round(x)),
    detail: (gs) => range(vals(gs, (g) => g.t), (x) => `${fmtInt(x)} min`),
  },
  {
    id: 'w',
    title: 'Complexidade média (1–5)',
    value: (gs) => mean(vals(gs, (g) => g.w)),
    fmt: (x) => fmtNum(x),
    detail: (gs) => range(vals(gs, (g) => g.w), (x) => fmtNum(x)),
    max: 5,
  },
  {
    id: 'r',
    title: 'Nota BGG média',
    value: (gs) => mean(vals(gs, (g) => g.r)),
    fmt: (x) => fmtNum(x),
    detail: (gs) => range(vals(gs, (g) => g.r), (x) => fmtNum(x)),
    max: 10,
  },
  {
    id: 'a',
    title: 'Idade mínima média (anos)',
    value: (gs) => mean(vals(gs, (g) => g.minAge)),
    fmt: (x) => fmtNum(x),
    detail: (gs) => range(vals(gs, (g) => g.minAge), (x) => `${fmtInt(x)} anos`),
  },
  {
    id: 'p',
    title: 'Máximo de jogadores (média)',
    value: (gs) => mean(vals(gs, (g) => g.p1 && Math.min(g.p1, 8))),
    fmt: (x) => fmtNum(x),
    detail: (gs) => range(vals(gs, (g) => g.p1 && Math.min(g.p1, 8)), (x) => fmtPlayerCount(x)),
  },
]

const ROW = 26
const LABEL_W = 120
const VALUE_W = 44

/**
 * Small horizontal bar chart of one metric (e.g. average duration) with one bar per event.
 * metric: what to measure; data: the events and their games; hover/onHover: the event highlighted in every chart.
 */
function MetricBars({ metric, data, hover, onHover }: {
  metric: Metric
  data: EvGames[]
  hover: string | null
  onHover: (id: string | null) => void
}) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!width || !svgRef.current) {
      return
    }
    const rows = data.map((d) => ({ ...d, v: metric.value(d.games) }))
    const height = rows.length * ROW
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const t = transition(svg, 400)
    const max = metric.max ?? (d3.max(rows, (r) => r.v ?? 0) || 1)
    const x = d3.scaleLinear().domain([0, max]).range([LABEL_W, width - VALUE_W])

    one(svg, 'line', 'ec-base').attr('x1', LABEL_W).attr('x2', LABEL_W).attr('y1', 0).attr('y2', height)

    const row = one(svg, 'g', 'ec-rows')
      .selectAll<SVGGElement, (typeof rows)[number]>('g.ec-row')
      .data(rows, (r) => r.ev.id)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'ec-row')
        g.append('rect').attr('class', 'ec-bg')
        g.append('text').attr('class', 'ec-name')
        g.append('rect').attr('class', 'ec-bar').attr('x', LABEL_W).attr('width', 0)
        g.append('text').attr('class', 'ec-val')
        return g
      })
        .attr('transform', (_, i) => `translate(0,${i * ROW})`)
        .classed('is-hover', (r) => r.ev.id === hover)
        .classed('dim', (r) => hover != null && r.ev.id !== hover)
    row.select('rect.ec-bg').attr('width', width).attr('height', ROW)
    row
      .select('text.ec-name')
        .attr('x', LABEL_W - 10)
        .attr('y', ROW / 2 + 4)
        .attr('text-anchor', 'end')
        .text((r) => clip(r.ev.name, LABEL_W - 14, 6.6))
    row
      .select('rect.ec-bar')
        .attr('y', 6)
        .attr('height', ROW - 12)
        .attr('rx', 2)
        .transition(t)
        .attr('width', (r) => (r.v == null ? 0 : Math.max(0, x(r.v) - LABEL_W)))
    row
      .select('text.ec-val')
        .attr('y', ROW / 2 + 4)
        .text((r) => (r.v == null ? '—' : metric.fmt(r.v)))
        .transition(t)
        .attr('x', (r) => (r.v == null ? LABEL_W : x(r.v)) + 6)

    row
      .on('mouseenter', (_, r) => onHover(r.ev.id))
      .on('mousemove', (ev: MouseEvent, r) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(r.ev.name)}</div>` +
            `<div class="tip-row"><span>${esc(metric.title)}</span><b>${r.v == null ? '—' : metric.fmt(r.v)}</b></div>` +
            (metric.detail ? `<div class="tip-sub">${esc(metric.detail(r.games))}</div>` : '') +
            `<div class="tip-sub">${fmtGames(r.games.length)} · clique para ver os jogos do evento</div>`,
        ),
      )
      .on('mouseleave', () => {
        hideTip(tipRef.current)
        onHover(null)
      })
      .on('click', (_, r) => openEvent(r.ev))
    keyButton(row, (r) => `${r.ev.name}, ${metric.title}: ${r.v == null ? 'sem dados' : metric.fmt(r.v)}. Abrir o evento`, (r) => openEvent(r.ev))
  }, [width, data, metric, hover, onHover, wrapRef])

  return (
    <div className="ec-metric">
      <h3 className="ec-metric-title">{metric.title}</h3>
      <div className="chart-wrap" ref={wrapRef}>
        <svg ref={svgRef} className="chart ec-svg" role="img" aria-label={`${metric.title} por evento`} />
        <div className="tooltip" ref={tipRef} />
      </div>
    </div>
  )
}

// ---------- composition: rows = classes, one column of bars per event ----------

type Aspect = 'duracao' | 'complexidade' | 'tipo' | 'jogadores'
type ClassDef = { key: string; label: string; has: (g: Game) => boolean }

const WEIGHT_CLASSES: [number, number, string][] = [
  [1, 2, 'Leve (1–2)'],
  [2, 3, 'Média (2–3)'],
  [3, 4, 'Pesada (3–4)'],
  [4, 5.01, 'Muito pesada (4–5)'],
]

const ASPECTS: Record<Aspect, { label: string; note: string; classes: ClassDef[] }> = {
  duracao: {
    label: 'Duração',
    note: 'Duração de cada jogo, em minutos.',
    classes: d3.range(N_BINS).map((i) => ({ key: `d${i}`, label: `${binLabel(i)} min`, has: (g) => !!g.t && g.t > 0 && durationBin(g) === i })),
  },
  complexidade: {
    label: 'Complexidade',
    note: 'Complexidade média do BGG.',
    classes: WEIGHT_CLASSES.map(([a, b, label]) => ({ key: label, label, has: (g) => !!g.w && g.w >= a && g.w < b })),
  },
  tipo: {
    label: 'Tipo de jogo',
    note: 'Um jogo pode ter mais de um tipo, por isso as percentagens podem somar mais de 100%.',
    classes: (Object.keys(KIND_LABEL) as Kind[]).map((k) => ({ key: k, label: KIND_LABEL[k], has: (g) => !!g.k?.includes(k) })),
  },
  jogadores: {
    label: 'Jogadores ideais',
    note: 'Jogos votados como melhores ou recomendados para N jogadores. Um jogo conta em vários números.',
    classes: PLAYER_COUNTS.map((c) => ({
      key: `p${c}`,
      label: `${fmtPlayerCount(c)} ${c === 1 ? 'jogador' : 'jogadores'}`,
      has: (g) => (pollLevel(g, c) ?? 0) >= 1,
    })),
  },
}

const C_ROW = 24
const C_LABEL_W = 130
const C_HEAD = 26
const C_GAP = 18

/** A composition cell: one class of games in one event. */
type Pick = { ev: string; cl: string }

/**
 * Small multiples: for each event, the share (or count) of its games in each class of the chosen aspect
 * (duration, complexity, game type or ideal players). Clicking a bar picks that cell and lists its games.
 */
function CompositionGrid({ data, aspect, share, hover, onHover, picked, onPick }: {
  data: EvGames[]
  aspect: Aspect
  share: boolean
  hover: string | null
  onHover: (id: string | null) => void
  picked: Pick | null
  onPick: (p: Pick) => void
}) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!width || !svgRef.current) {
      return
    }
    const { classes } = ASPECTS[aspect]
    const cells = data.flatMap((d, ci) =>
      classes.map((cl, ri) => {
        const n = d.games.filter(cl.has).length
        return { ev: d.ev, total: d.games.length, cl, ci, ri, n, v: share ? (d.games.length ? n / d.games.length : 0) : n }
      }),
    )
    const height = C_HEAD + classes.length * C_ROW
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const t = transition(svg, 400)
    const colW = Math.max(60, (width - C_LABEL_W - C_GAP * (data.length - 1)) / Math.max(1, data.length))
    const colX = (ci: number) => C_LABEL_W + ci * (colW + C_GAP)
    const VAL = 40 // room for the value after the longest bar
    const max = d3.max(cells, (c) => c.v) || 1
    const bw = d3.scaleLinear().domain([0, max]).range([0, colW - VAL])
    const fmt = (c: (typeof cells)[number]) => (share ? `${Math.round(c.v * 100)}%` : fmtInt(c.n))

    // row bands + labels
    const rowSel = one(svg, 'g', 'ec-crows')
      .selectAll<SVGGElement, ClassDef>('g.ec-crow')
        .data(classes, (c) => c.key)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'ec-crow')
          g.append('rect').attr('class', 'ec-band')
          g.append('text').attr('class', 'ec-name')
          return g
        })
          .attr('transform', (_, i) => `translate(0,${C_HEAD + i * C_ROW})`)
    rowSel
      .select('rect.ec-band')
        .attr('width', width)
        .attr('height', C_ROW)
        .attr('class', (_, i) => `ec-band${i % 2 ? ' odd' : ''}`)
    rowSel
      .select('text.ec-name')
        .attr('x', C_LABEL_W - 10)
        .attr('y', C_ROW / 2 + 4)
        .attr('text-anchor', 'end')
        .text((c) => c.label)

    // column headers + baselines
    const col = one(svg, 'g', 'ec-cols')
      .selectAll<SVGGElement, EvGames>('g.ec-col')
        .data(data, (d) => d.ev.id)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'ec-col')
          g.append('text').attr('class', 'ec-head')
          g.append('line').attr('class', 'ec-base')
          return g
        })
          .attr('transform', (_, ci) => `translate(${colX(ci)},0)`)
          .classed('is-hover', (d) => d.ev.id === hover)
          .classed('dim', (d) => hover != null && d.ev.id !== hover)
          .on('mouseenter', (_, d) => onHover(d.ev.id))
          .on('mouseleave', () => onHover(null))
          .on('click', (_, d) => openEvent(d.ev))
    keyButton(col, (d) => `Abrir ${d.ev.name}`, (d) => openEvent(d.ev))
    col
      .select('text.ec-head')
        .attr('y', 14)
        .text((d) => clip(`${d.ev.name} (${d.games.length})`, colW, 6.8))
    col.select('line.ec-base').attr('y1', C_HEAD - 4).attr('y2', height)

    // bars
    const cell = one(svg, 'g', 'ec-cells')
      .selectAll<SVGGElement, (typeof cells)[number]>('g.ec-cell')
      .data(cells, (c) => `${c.ev.id}-${c.cl.key}`)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'ec-cell')
        g.append('rect').attr('class', 'ec-hit')
        g.append('rect').attr('class', 'ec-bar').attr('width', 0)
        g.append('text').attr('class', 'ec-val')
        return g
      })
        .attr('transform', (c) => `translate(${colX(c.ci)},${C_HEAD + c.ri * C_ROW})`)
        .classed('is-hover', (c) => c.ev.id === hover)
        .classed('dim', (c) => hover != null && c.ev.id !== hover)
        .classed('is-picked', (c) => !!picked && picked.ev === c.ev.id && picked.cl === c.cl.key)
    cell.select('rect.ec-hit').attr('width', colW).attr('height', C_ROW)
    cell
      .select('rect.ec-bar')
        .attr('y', 5)
        .attr('height', C_ROW - 10)
        .attr('rx', 2)
        .transition(t)
        .attr('width', (c) => bw(c.v))
    cell
      .select('text.ec-val')
        .attr('y', C_ROW / 2 + 4)
        .text(fmt)
        .transition(t)
        .attr('x', (c) => bw(c.v) + 5)

    cell
      .on('mouseenter', (_, c) => onHover(c.ev.id))
      .on('mousemove', (ev: MouseEvent, c) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(c.ev.name)} · ${esc(c.cl.label)}</div>` +
            `<div class="tip-row"><span>Jogos</span><b>${fmtInt(c.n)} de ${fmtInt(c.total)}</b></div>` +
            `<div class="tip-row"><span>Percentagem</span><b>${c.total ? Math.round((c.n / c.total) * 100) : 0}%</b></div>` +
            (c.n ? '<div class="tip-sub">Clique para ver os jogos</div>' : ''),
        ),
      )
      .on('mouseleave', () => {
        hideTip(tipRef.current)
        onHover(null)
      })
      .on('click', (_, c) => onPick({ ev: c.ev.id, cl: c.cl.key }))
    keyButton(cell, (c) => `${c.ev.name}, ${c.cl.label}: ${c.n} de ${fmtGames(c.total)}`, (c) => onPick({ ev: c.ev.id, cl: c.cl.key }))
  }, [width, data, aspect, share, hover, onHover, picked, onPick, wrapRef])

  return (
    <div className="chart-wrap" ref={wrapRef}>
      <svg ref={svgRef} className="chart ec-svg ec-grid-svg" role="img" aria-label={`${ASPECTS[aspect].label} dos jogos de cada evento`} />
      <div className="tooltip" ref={tipRef} />
    </div>
  )
}

// ---------- page ----------

/** Comparar eventos: picks which events to compare and links the summary bars and the composition grid. */
export function EventComparePage({ lib, games }: { lib: LibraryApi; games: Game[] }) {
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games])
  const all = useMemo(
    () =>
      [...lib.events]
        .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
        .map((ev) => ({ ev, games: ev.gameIds.map((id) => byId.get(id)).filter((g): g is Game => !!g) })),
    [lib.events, byId],
  )
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const data = useMemo(() => all.filter((d) => !hidden.has(d.ev.id)), [all, hidden])
  const [hover, setHover] = useState<string | null>(null)
  const [aspect, setAspect] = useState<Aspect>('duracao')
  const [share, setShare] = useState(true)
  const [pick, setPick] = useState<Pick | null>(null)
  const onPick = useCallback((p: Pick) => setPick((cur) => (cur && cur.ev === p.ev && cur.cl === p.cl ? null : p)), [])
  // the picked cell, if it still exists (its event shown, its class in the current aspect)
  const detail = useMemo(() => {
    if (!pick) {
      return null
    }
    const d = data.find((x) => x.ev.id === pick.ev)
    const cl = ASPECTS[aspect].classes.find((c) => c.key === pick.cl)
    return d && cl ? { ev: d.ev, label: cl.label, games: d.games.filter(cl.has).sort((a, b) => (b.r ?? 0) - (a.r ?? 0)) } : null
  }, [pick, data, aspect])

  const toggle = (id: string) =>
    setHidden((h) => {
      const next = new Set(h)
      if (next.has(id)) {
        next.delete(id)
      } else if (all.length - next.size > 1) {
        next.add(id)
      } // keep at least one event
      return next
    })

  if (!all.length) {
    return (
    <div className="panel status">
      Ainda não há eventos. <a href="#eventos">Criar um evento</a>
    </div>
  )
  }

  return (
    <div className="ec-page">
      <section className="panel">
        <h2 className="panel-title">Eventos a comparar</h2>
        <ul className="ec-picker">
          {all.map(({ ev, games: gs }) => {
            const on = !hidden.has(ev.id)
            return (
              <li key={ev.id}>
                <button
                  className={`ec-pick${on ? ' on' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggle(ev.id)}
                  onMouseEnter={() => on && setHover(ev.id)}
                  onMouseLeave={() => setHover(null)}
                >
                  <b>{ev.name}</b>
                  <span>
                    {[ev.date && fmtDate(ev.date), fmtGames(gs.length), ev.people && `${ev.people} pessoas`].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="panel chart-panel">
        <h2 className="panel-title">Resumo dos jogos de cada evento</h2>
        <p className="sub">Média de cada característica sobre todos os jogos do evento. Passe o rato para ver o mínimo, a mediana e o máximo.</p>
        <div className="ec-metrics">
          {METRICS.map((m) => (
            <MetricBars key={m.id} metric={m} data={data} hover={hover} onHover={setHover} />
          ))}
        </div>
      </section>

      <section className="panel chart-panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Composição dos eventos</h2>
            <p className="sub">{ASPECTS[aspect].note}</p>
          </div>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Aspeto a comparar">
              {(Object.keys(ASPECTS) as Aspect[]).map((k) => (
                <button key={k} aria-pressed={aspect === k} className={aspect === k ? 'on' : ''} onClick={() => setAspect(k)}>
                  {ASPECTS[k].label}
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Unidade">
              <button aria-pressed={share} className={share ? 'on' : ''} onClick={() => setShare(true)}>
                %
              </button>
              <button aria-pressed={!share} className={!share ? 'on' : ''} onClick={() => setShare(false)}>
                Nº de jogos
              </button>
            </div>
          </div>
        </div>
        <CompositionGrid data={data} aspect={aspect} share={share} hover={hover} onHover={setHover} picked={detail ? pick : null} onPick={onPick} />
        <ClassGames detail={detail} onClose={() => setPick(null)} />
      </section>
    </div>
  )
}

/** Details on demand: the games behind one composition cell. */
function ClassGames({ detail, onClose }: { detail: { ev: LudoEvent; label: string; games: Game[] } | null; onClose: () => void }) {
  if (!detail) {
    return <p className="sub ec-hint">Clique numa barra para ver os jogos; clique no nome de um evento para ver os seus jogos.</p>
  }
  return (
    <aside className="coverage-detail ec-detail">
      <div className="panel-head">
        <h3>
          {detail.ev.name} · {detail.label} · {fmtInt(detail.games.length)} {detail.games.length === 1 ? 'jogo' : 'jogos'}
        </h3>
        <div className="toolbar">
          <a className="btn btn-small" href={eventUrl(detail.ev)}>
            Abrir evento
          </a>
          <button className="btn btn-small btn-quiet" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
      {detail.games.length ? (
        <ul className="coverage-games ec-games">
          {detail.games.map((g) => (
            <li key={g.id}>
              <a href={gameUrl(g)}>{g.n}</a>
              <span className="muted">
                {fmtPlayers(g)} jog. · {g.t ?? '—'} min · peso {g.w ? fmtNum(g.w) : '—'} · nota {g.r ? fmtNum(g.r) : '—'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sub">Nenhum jogo deste evento nesta classe.</p>
      )}
    </aside>
  )
}
