import { matchesGroup, stockLink } from '../stock'
import { useMemo, useState, type ReactNode } from 'react'
import { ALL_EVENT, CAPACITY, type Filters, type LudoEvent } from '../data'
import type { LibraryApi } from '../library'
import { ComplexityView } from './ComplexityView'
import { GameName } from './CollectionPage'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'

const limits = [30, 45, 60, 90]
const groups = Array.from({ length: 10 }, (_, i) => i + 1)
type Cell = { players: number; limit: number }
const label = ({ players, limit }: Cell) =>
  `${players} ${players === 1 ? 'jogador' : 'jogadores'} × até ${limit} min`

export function EventCoverage({ lib, event, onScope, filters, children }: {
  filters: Filters
  children: ReactNode
  lib: LibraryApi
  event: LudoEvent | null
  onScope: (id: string) => void
}) {
  const [cell, selectCell] = useState<Cell | null>(null)
  const [recommended, setRecommended] = useState(false)
  const [lastEvent, setLastEvent] = useState('')
  const eventIds = useMemo(() => new Set(event?.gameIds), [event])
  const rows = useMemo(() => {
    const titles = Array.from(new Map(lib.owned.map(game => [game.id, game])).values())
    return groups.map(players => {
      const eligible = titles.filter(game => matchesGroup(game, players, recommended))
      return limits.map(limit => eligible.filter(game => game.t != null && game.t > 0 && game.t <= limit))
    })
  }, [lib.owned, recommended])
  const matches = cell ? rows[cell.players - 1][limits.indexOf(cell.limit)] : []
  const included = matches.filter(game => eventIds.has(game.id))
  const ordered = event ? [...included, ...matches.filter(game => !eventIds.has(game.id))] : matches
  const page = usePagination(ordered, 12, JSON.stringify([cell, event?.id, recommended]))
  const chooseEvent = (id: string) => {
    setLastEvent(id)
    onScope(id)
  }

  return <><section className="panel chart-panel">
    <div className="panel-head">
      <div>
        <h2>Cobertura por jogadores e tempo</h2>
        <p className="sub">Selecione uma célula para ver os jogos que cabem no tempo disponível.</p>
      </div>
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Comparar cobertura">
          <button className={!event ? 'on' : ''} aria-pressed={!event} onClick={() => {
            if (event) setLastEvent(event.id)
            onScope(ALL_EVENT)
          }}>Coleção</button>
          <button className={event ? 'on' : ''} aria-pressed={!!event} disabled={!lib.events.length}
            onClick={() => chooseEvent(event?.id ?? lib.events.find(e => e.id === lastEvent)?.id ?? lib.events[0].id)}>Evento</button>
        </div>
        {event && <select className="text-input" aria-label="Evento selecionado" value={event.id} onChange={e => chooseEvent(e.target.value)}>
          {lib.events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>}
        {!lib.events.length && <a href="#eventos">Criar evento</a>}
      </div>
    </div>
    <label className="check"><input type="checkbox" checked={recommended} onChange={e => setRecommended(e.target.checked)} />
      Jogadores recomendados pelo BGG
    </label>
    {recommended && <p className="note">Inclui também os títulos com «Melhor» ou «Recomendado» na votação para o grupo exato.</p>}
    <div className="coverage-scroll"><table className="coverage-grid">
      <thead><tr><th scope="col">Jogadores</th>{limits.map(limit => <th scope="col" key={limit}>Até {limit} min</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={groups[i]}><th scope="row">{groups[i]}</th>{row.map((titles, j) => {
        const target = { players: groups[i], limit: limits[j] }
        const count = event ? titles.filter(g => eventIds.has(g.id)).length : titles.length
        const intensity = Math.log1p(count) / Math.log1p(CAPACITY)
        return <td key={target.limit}><button aria-label={`${label(target)} · ${count}`}
          aria-pressed={cell?.players === target.players && cell.limit === target.limit}
          style={{ backgroundColor: count ? `hsl(24 85% ${95 - 48 * intensity}%)` : '#f4f3f1' }}
          onClick={() => selectCell(target)}>{count}</button></td>
      })}</tr>)}</tbody>
    </table></div>
    {cell && <section className="coverage-detail">
      <div className="panel-head">
        <div><h3>{label(cell)}</h3>
          <p className="sub" role="status">{event
            ? `${event.name} · ${included.length} de ${matches.length} jogos compatíveis no evento`
            : `Coleção · ${matches.length} jogos compatíveis`}</p></div>
        <a className="btn btn-small" href={stockLink(cell.players, cell.limit, recommended)}>Oportunidades de stock →</a>
        <button className="btn btn-small" onClick={() => selectCell(null)}>Fechar detalhe</button>
      </div>
      {matches.length ? <>
        <table className="games"><thead><tr><th>Jogo</th><th>Duração</th>{event && <th>Evento</th>}</tr></thead>
          <tbody>{page.rows.map(game => <tr key={game.id}>
            <td><GameName g={game} /></td><td>{game.t} min</td>
            {event && <td>{eventIds.has(game.id) ? 'Já incluído' :
              <button className="btn btn-small" onClick={() => lib.setEventGames(event.id, [...event.gameIds, game.id])}>Adicionar ao evento</button>}</td>}
          </tr>)}</tbody>
        </table>
        <Pagination pager={page.pager} />
      </> : <p className="note">A coleção ainda não tem jogos compatíveis com este grupo e duração.</p>}
    </section>}
  </section>
    {cell ? <ComplexityView filters={filters} games={event ? lib.owned.filter(g => eventIds.has(g.id)) : lib.owned}
      scope={event ? ` de ${event.name}` : ' da coleção'} selectedIds={new Set((event ? included : matches).map(g => g.id))} /> : children}
  </>
}
