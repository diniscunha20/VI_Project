import { scaleUtc } from 'd3'
import { useState } from 'react'
import type { EventProgram, Game, LudoEvent } from '../data'

const initial: EventProgram = { start: 16 * 60, duration: 60, tables: [] }
function clock(minutes: number) {
  const time = Math.floor(minutes) % 1440
  return [Math.floor(time / 60), time % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export function ProgramEditor({ event, owned, save }: {
  event: LudoEvent
  owned: Game[]
  save: (program: EventProgram) => void
}) {
  const program = event.program ?? initial
  const { start, duration, tables } = program
  const end = start + duration
  const msPerMinute = 60_000
  const timeline = scaleUtc().domain([start * msPerMinute, end * msPerMinute]).range([0, 100])
  const position = (minute: number) => timeline(minute * msPerMinute)
  const innerTicks = timeline.ticks(4).map(date => +date / msPerMinute).filter(minute =>
    Number.isInteger(minute) && position(minute) >= 15 && position(minute) <= 85
  )
  const ticks = [start, ...innerTicks, end]
  const [startInput, setStartInput] = useState(clock(start))
  const [lengthInput, setLengthInput] = useState(String(duration))
  const [seats, setSeats] = useState('4')
  const [activeId, setActiveId] = useState('')
  const [source, setSource] = useState(event.gameIds.length ? 'event' : 'collection')
  const [query, setQuery] = useState('')
  const byId = new Map(owned.map(game => [game.id, game]))
  const minutes = (id: number) => byId.get(id)?.t ?? 0
  const used = (ids: number[]) => ids.reduce((sum, id) => sum + minutes(id), 0)
  const minimum = Math.max(1, ...tables.map(table => used(table.gameIds)))
  const active = tables.find(table => table.id === activeId) ?? tables[0]
  const free = active ? duration - used(active.gameIds) : 0
  const candidates = owned.filter(game =>
    (source === 'collection' || event.gameIds.includes(game.id)) &&
    game.n.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    game.t && game.t > 0 && game.t <= free && (game.p0 ?? 1) <= (active?.seats ?? 0)
  ).sort((a, b) => a.n.localeCompare(b.n))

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
      <form className="toolbar" onSubmit={e => {
        e.preventDefault()
        const [hours, mins] = startInput.split(':').map(Number)
        save({ ...program, start: hours * 60 + mins, duration: Number(lengthInput) })
      }}>
        <label>Início<input required type="time" value={startInput} onChange={e => setStartInput(e.target.value)} /></label>
        <label>Duração (min)<input required type="number" min={minimum} max="1440" value={lengthInput} onChange={e => setLengthInput(e.target.value)} /></label>
        <button className="btn btn-small" disabled={startInput === clock(start) && lengthInput === String(duration)}>Aplicar horário</button>
      </form>
      <form className="toolbar" onSubmit={e => {
        e.preventDefault()
        const id = crypto.randomUUID()
        let n = tables.length + 1
        while (tables.some(t => t.name === 'Mesa ' + n)) n++
        save({ ...program, tables: [...tables, { id, name: 'Mesa ' + n, seats: Number(seats), gameIds: [] }] })
        setActiveId(id)
      }}>
        <label>Lugares na mesa<input type="number" required min="1" value={seats} onChange={e => setSeats(e.target.value)} /></label>
        <button className="btn btn-small">+ Adicionar mesa</button>
      </form>
    </div>
    {!tables.length ? <p className="program-empty">Adicione a primeira mesa para começar a preencher o programa.</p> : <>
      <div className="program-scroll"><div className="program-board">
        <div className="program-row"><strong>Mesas</strong><div className="program-axis">{ticks.map(minute =>
          <span key={minute} style={{ left: position(minute) + '%' }}>{clock(minute)}</span>
        )}</div></div>
        {tables.map(table => {
          const remaining = duration - used(table.gameIds)
          return <div className="program-row" key={table.id}>
            <button className="table-name" aria-pressed={active.id === table.id} onClick={() => setActiveId(table.id)}><b>{table.name}</b><small>{table.seats} lugares</small></button>
            <div className="program-track">
              {table.gameIds.map((id, i) => <button key={i} style={{ width: position(start + minutes(id)) + '%' }} title={byId.get(id)?.n + ' · ' + minutes(id) + ' min'} onClick={() => setActiveId(table.id)}>{byId.get(id)?.n}</button>)}
              {remaining > 0 && <button className="free-slot" style={{ width: position(start + remaining) + '%' }} title={'Escolher jogo · ' + remaining + ' min livres'} onClick={() => setActiveId(table.id)}>+ {remaining} min livres</button>}
            </div>
          </div>
        })}
      </div></div>
      <div className="program-details">
        <section><div className="panel-head"><h3>{active.name} · Ordem dos jogos</h3><button className="btn btn-small" onClick={() => {
          if (!active.gameIds.length || confirm('Remover ' + active.name + ' e as suas partidas?')) save({ ...program, tables: tables.filter(t => t.id !== active.id) })
        }}>Remover mesa</button></div>
          {!active.gameIds.length && <p className="sub">Ainda sem partidas.</p>}
          {active.gameIds.map((id, i) => {
            const from = start + used(active.gameIds.slice(0, i))
            const name = byId.get(id)?.n
            return <div className="program-item" key={i}><div><strong>{name}</strong><small>{clock(from)} – {clock(from + minutes(id))} · {minutes(id)} min</small></div>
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
          </div><div className="program-options">{candidates.map(game => <button key={game.id} onClick={() => replaceGames([...active.gameIds, game.id])}><b>{game.n}</b><span>{game.t} min ＋</span></button>)}
            {!candidates.length && <p className="sub">Nenhum jogo desta seleção cabe no tempo e nos lugares disponíveis.</p>}
          </div></>}
        </section>
      </div>
    </>}
  </div>
}
