import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { clip, esc, hideTip, one, showTip, transition, useWidth } from '../chart'
import { clock, eventDuration, eventStart, fmtInt, gameUrl, type EventProgram, type Game, type LudoEvent } from '../data'

/**
 * Programa tab: the event's tables on a timeline (one row per table, games in sequence) and,
 * for the selected table, the games that still fit its seats and remaining time.
 * event: the event being run; owned: the collection; save: stores the updated tables.
 */
export function ProgramEditor({ event, owned, save }: {
  event: LudoEvent
  owned: Game[]
  save: (program: EventProgram) => void
}) {
  // the schedule belongs to the event (set when it was created); the program only holds the tables
  const start = eventStart(event)
  const duration = eventDuration(event)
  const program: EventProgram = { start, duration, tables: event.program?.tables ?? [] }
  const { tables } = program
  const end = start + duration
  const seatsTotal = tables.reduce((n, t) => n + t.seats, 0)
  const [seats, setSeats] = useState('4')
  const [activeId, setActiveId] = useState('')
  const [source, setSource] = useState(event.gameIds.length ? 'event' : 'collection')
  const [query, setQuery] = useState('')
  const byId = useMemo(() => new Map(owned.map(game => [game.id, game])), [owned])
  const minutes = (id: number) => byId.get(id)?.t ?? 0
  const used = (ids: number[]) => ids.reduce((sum, id) => sum + minutes(id), 0)
  const active = tables.find(table => table.id === activeId) ?? tables[0]
  const free = active ? duration - used(active.gameIds) : 0
  // a game is played at one table only: once placed, it's blocked for the others
  const placedAt = new Map(tables.flatMap(table => table.gameIds.map(id => [id, table] as const)))
  const candidates = owned.filter(game =>
    (source === 'collection' || event.gameIds.includes(game.id)) &&
    game.n.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    game.t && game.t > 0 && game.t <= free && (game.p0 ?? 1) <= (active?.seats ?? 0)
  ).sort((a, b) => Number(placedAt.has(a.id)) - Number(placedAt.has(b.id)) || a.n.localeCompare(b.n))

  function replaceGames(gameIds: number[]) {
    save({ ...program, tables: tables.map(table => table.id === active.id ? { ...table, gameIds } : table) })
  }
  function move(index: number, offset: number) {
    const ids = [...active.gameIds]
    const [id] = ids.splice(index, 1)
    ids.splice(index + offset, 0, id)
    replaceGames(ids)
  }

  return <div className="program">
    <div className="program-settings">
      <div className="program-summary">
        <span><b>{clock(start)} – {clock(end)}</b> <span className="muted">· {duration} min</span></span>
        {/* do the tables seat everyone who's expected? */}
        {event.people ? (
          <span className={seatsTotal < event.people ? 'seats-short' : 'seats-ok'}>
            <b>{fmtInt(seatsTotal)}</b> lugares para <b>{fmtInt(event.people)}</b> pessoas
            {seatsTotal < event.people ? ` · faltam ${fmtInt(event.people - seatsTotal)}` : ' ✓'}
          </span>
        ) : (
          <span className="muted">{fmtInt(seatsTotal)} lugares nas mesas</span>
        )}
        <span className="muted">Horário e pessoas mudam-se nos detalhes do evento.</span>
      </div>
      <form className="toolbar" onSubmit={e => {
        e.preventDefault()
        const id = crypto.randomUUID()
        let n = tables.length + 1
        while (tables.some(t => t.name === 'Mesa ' + n)) {
          n++
        }
        save({ ...program, tables: [...tables, { id, name: 'Mesa ' + n, seats: Number(seats), gameIds: [] }] })
        setActiveId(id)
      }}>
        <label>Lugares na mesa<input type="number" required min="1" value={seats} onChange={e => setSeats(e.target.value)} /></label>
        <button className="btn btn-small">+ Adicionar mesa</button>
      </form>
    </div>
    {!tables.length ? <p className="program-empty">Adicione a primeira mesa para começar a preencher o programa.</p> : <>
      <ProgramTimeline
        tables={tables}
        start={start}
        end={end}
        byId={byId}
        activeId={active.id}
        onSelect={setActiveId}
      />
      <div className="program-details">
        <section><div className="panel-head"><h3>{active.name} · Ordem dos jogos</h3><button className="btn btn-small" onClick={() => {
          if (!active.gameIds.length || confirm('Remover ' + active.name + ' e as suas partidas?')) {
            save({ ...program, tables: tables.filter(t => t.id !== active.id) })
          }
        }}>Remover mesa</button></div>
          {!active.gameIds.length && <p className="sub">Ainda sem partidas.</p>}
          {active.gameIds.map((id, i) => {
            const from = start + used(active.gameIds.slice(0, i))
            const game = byId.get(id)
            const name = game?.n
            return <div className="program-item" key={i}><div><strong>{game ? <a href={gameUrl(game)}>{name}</a> : name}</strong><small>{clock(from)} – {clock(from + minutes(id))} · {minutes(id)} min</small></div>
              <div className="program-actions">
                <button aria-label={'Antecipar ' + name} disabled={!i} onClick={() => move(i, -1)}>↑</button>
                <button aria-label={'Adiar ' + name} disabled={i === active.gameIds.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button aria-label={'Remover ' + name} onClick={() => replaceGames(active.gameIds.filter((_, j) => j !== i))}>×</button>
              </div></div>
          })}
        </section>
        <section><h3>{free ? 'Escolher jogo' : 'Mesa completa'} · {free} min livres</h3>
          {free > 0 && <><div className="toolbar program-picker">
            <select aria-label="Origem dos jogos" value={source} onChange={e => setSource(e.target.value)}><option value="event">Jogos do evento</option><option value="collection">Toda a coleção</option></select>
            <input className="text-input" type="search" aria-label="Procurar jogo" placeholder="Procurar jogo" value={query} onChange={e => setQuery(e.target.value)} />
          </div><div className="program-options">{candidates.map(game => {
            const table = placedAt.get(game.id)
            return <button key={game.id} disabled={!!table} title={table ? `Já está na ${table.name}` : undefined} onClick={() => replaceGames([...active.gameIds, game.id])}>
              <b>{game.n}</b><span>{table ? `na ${table.name}` : `${game.t} min ＋`}</span>
            </button>
          })}
            {!candidates.length && <p className="sub">Nenhum jogo desta seleção cabe no tempo e nos lugares disponíveis.</p>}
          </div></>}
        </section>
      </div>
    </>}
  </div>
}

const MS = 60_000 // the time scale works in ms; the program in minutes since midnight
const LABEL_W = 96
const HEAD = 26
const ROW = 46
const MIN_W = 420

type Table = EventProgram['tables'][number]
type Block = { key: string; table: Table; name: string; from: number; to: number; free: boolean }

/** Timeline (Gantt) of the event: one row per table, each game a block from its start to its end time. */
function ProgramTimeline({ tables, start, end, byId, activeId, onSelect }: {
  tables: Table[]
  start: number
  end: number
  byId: Map<number, Game>
  activeId: string
  onSelect: (tableId: string) => void
}) {
  const [wrapRef, measured] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  // keep the latest callback without redrawing on every render
  const select = useRef(onSelect)
  useEffect(() => {
    select.current = onSelect
  })

  useEffect(() => {
    if (!measured || !svgRef.current) {
      return
    }
    const width = Math.max(measured, MIN_W)
    const height = HEAD + tables.length * ROW
    const svg = d3.select(svgRef.current).attr('width', width).attr('height', height)
    const t = transition(svg, 350)
    const clock = d3.utcFormat('%H:%M')

    const x = d3.scaleUtc().domain([start * MS, end * MS]).range([LABEL_W, width - 6])
    const y = d3.scaleBand<string>().domain(tables.map((tb) => tb.id)).range([HEAD, height]).paddingInner(0.18).paddingOuter(0.09)
    const at = (minute: number) => x(minute * MS)
    // start and end always labelled; inner ticks only where they don't collide with them
    const inner = x.ticks(4).filter((d) => {
      const px = x(d)
      return px - LABEL_W > 44 && width - 6 - px > 44
    })
    const tickValues = [new Date(start * MS), ...inner, new Date(end * MS)]

    // axis + gridlines
    one(svg, 'g', 'axis pt-axis')
      .attr('transform', `translate(0,${HEAD - 6})`)
      .call(d3.axisTop<Date>(x).tickValues(tickValues).tickSize(0).tickPadding(2).tickFormat(clock))
      .call((g) => g.select('.domain').remove())
      .call((g) =>
        g.selectAll<SVGTextElement, Date>('text').attr('text-anchor', (_, i) => (i === 0 ? 'start' : i === tickValues.length - 1 ? 'end' : 'middle')),
      )
    one(svg, 'g', 'pt-grid')
      .selectAll<SVGLineElement, Date>('line')
        .data(tickValues)
        .join('line')
          .attr('x1', (d) => x(d))
          .attr('x2', (d) => x(d))
          .attr('y1', HEAD)
          .attr('y2', height)
    one(svg, 'text', 'pt-head').attr('x', 0).attr('y', HEAD - 8).text('Mesas')

    // blocks: each game from its start to its end, then the free time left on that table
    const blocks: Block[] = tables.flatMap((table) => {
      let from = start
      const games = table.gameIds.map((id, i) => {
        const g = byId.get(id)
        const b: Block = { key: `${table.id}-${i}-${id}`, table, name: g?.n ?? '?', from, to: from + (g?.t ?? 0), free: false }
        from = b.to
        return b
      })
      return from < end ? [...games, { key: `${table.id}-free`, table, name: '', from, to: end, free: true }] : games
    })

    // rows: label + track background; the whole row selects the table
    const row = one(svg, 'g', 'pt-rows')
      .selectAll<SVGGElement, Table>('g.pt-row')
        .data(tables, (tb) => tb.id)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'pt-row').attr('tabindex', 0).attr('role', 'button')
          g.append('rect').attr('class', 'pt-row-bg')
          g.append('text').attr('class', 'pt-name')
          g.append('text').attr('class', 'pt-seats')
          g.append('rect').attr('class', 'pt-track')
          return g
        })
          .attr('transform', (tb) => `translate(0,${y(tb.id)})`)
          .attr('aria-label', (tb) => `${tb.name}, ${tb.seats} lugares`)
          .attr('aria-pressed', (tb) => String(tb.id === activeId))
          .classed('is-active', (tb) => tb.id === activeId)
          .on('click', (_, tb) => select.current(tb.id))
          .on('keydown', (ev: KeyboardEvent, tb) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault()
              select.current(tb.id)
            }
          })
    const bh = y.bandwidth()
    row.select('rect.pt-row-bg').attr('x', -4).attr('y', -4).attr('width', width + 4).attr('height', bh + 8).attr('rx', 4)
    row.select('text.pt-name').attr('y', bh / 2 - 2).text((tb) => tb.name)
    row.select('text.pt-seats').attr('y', bh / 2 + 12).text((tb) => `${tb.seats} lugares`)
    row.select('rect.pt-track').attr('x', at(start)).attr('width', at(end) - at(start)).attr('height', bh).attr('rx', 4)

    // layer order: row tracks, then gridlines, then game blocks on top
    svg.select('g.pt-grid').raise()
    const block = one(svg, 'g', 'pt-blocks').raise()
      .selectAll<SVGGElement, Block>('g.pt-block')
        .data(blocks, (b) => b.key)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'pt-block').style('opacity', 0)
          g.append('rect')
          g.append('text')
          return g
        })
          .classed('free', (b) => b.free)
          .on('click', (_, b) => select.current(b.table.id))
          .on('mousemove', (ev: MouseEvent, b) =>
            showTip(
              tipRef.current!,
              wrapRef.current!,
              ev,
              b.free
                ? `<div class="tip-title">${esc(b.table.name)} · tempo livre</div><div class="tip-row"><span>${clock(new Date(b.from * MS))} – ${clock(new Date(b.to * MS))}</span><b>${b.to - b.from} min</b></div>`
                : `<div class="tip-title">${esc(b.name)}</div><div class="tip-row"><span>${esc(b.table.name)} · ${clock(new Date(b.from * MS))} – ${clock(new Date(b.to * MS))}</span><b>${b.to - b.from} min</b></div>`,
            ),
          )
          .on('mouseleave', () => hideTip(tipRef.current))
    block.transition(t).style('opacity', 1)
    block
      .select('rect')
        .attr('rx', 4)
        .attr('y', (b) => y(b.table.id)! + 1)
        .attr('height', bh - 2)
        .transition(t)
        .attr('x', (b) => at(b.from) + 1)
        .attr('width', (b) => Math.max(0, at(Math.min(b.to, end)) - at(b.from) - 2))
    block
      .select('text')
        .attr('y', (b) => y(b.table.id)! + bh / 2 + 4)
        .attr('x', (b) => at(b.from) + 8)
        .text((b) => clip(b.free ? `+ ${b.to - b.from} min livres` : b.name, at(Math.min(b.to, end)) - at(b.from) - 14, 6.4))
  }, [measured, tables, start, end, byId, activeId, wrapRef])

  return (
    <div className="program-scroll">
      <div className="chart-wrap program-chart" ref={wrapRef}>
        <svg ref={svgRef} className="program-svg" role="group" aria-label="Programa do evento por mesa" />
        <div className="tooltip" ref={tipRef} />
      </div>
    </div>
  )
}

