import { useDeferredValue, useMemo, useState } from 'react'
import { FilterBar } from '../components/FilterBar'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { filterGames, fmtInt, hasMinRating, STOCK_FILTERS, type Game } from '../data'
import type { LibraryApi } from '../library'
import { matchesGroup, type Requirement } from '../stock'
import { GameName } from './CollectionPage'

type StockSort = 'wishlist' | 'owners' | 'closest' | 'surplus'

function sortScore(game: Game, sort: StockSort) {
  if (sort === 'wishlist' || sort === 'owners') return game[sort] ?? -Infinity
  if (game.wishlist == null || game.owners == null) return -Infinity
  const difference = game.wishlist - game.owners
  return sort === 'closest' ? -Math.abs(difference) : difference
}

export function StockOpportunities({ games, lib, requirement }: {
  games: Game[]; lib: LibraryApi; requirement: Requirement | null
}) {
  const [filters, setFilters] = useState(STOCK_FILTERS)
  const shown = useDeferredValue(filters)
  const [category, choose] = useState('')
  const [sort, setSort] = useState<StockSort>('wishlist')
  const categories = useMemo(() => {
    const groups = new Map<string, Game[]>()
    for (const game of filterGames(games, shown, null)) {
      if (shown.maxDuration < STOCK_FILTERS.maxDuration && (!game.t || game.t > shown.maxDuration)) continue
      if (shown.maxComplexity < STOCK_FILTERS.maxComplexity && (!game.w || game.w > shown.maxComplexity)) continue
      if (hasMinRating(shown) && (game.r ?? 0) < shown.minRating) continue
      if (requirement && (!matchesGroup(game, requirement.players, requirement.recommended) ||
        !game.t || game.t > requirement.limit)) continue
      for (const name of new Set(game.c.length ? game.c : ['Sem categoria'])) {
        if (!groups.has(name)) groups.set(name, [])
        groups.get(name)!.push(game)
      }
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b))
  }, [games, requirement, shown])
  const group = categories.find(([name]) => name === category) ?? categories[0]
  const rows = useMemo(() => [...(group?.[1] ?? [])].sort((a, b) =>
    sortScore(b, sort) - sortScore(a, sort) || a.n.localeCompare(b.n)
  ), [group, sort])
  const max = rows.reduce((m, game) => Math.max(m, game.owners ?? 0, game.wishlist ?? 0), 1)
  const page = usePagination(rows, 12, JSON.stringify([group?.[0], requirement, sort, shown]))
  return <>
    <FilterBar filters={filters} onChange={setFilters}/>
    <section className="panel">
      <h2>Resumo por categoria</h2>
      {requirement && <p className="stock-filter">{requirement.players} jogadores · até {requirement.limit} min
        {requirement.recommended && ' · inclui recomendações BGG'} <a href="#oportunidades">Limpar requisito</a></p>}
      <div className="stock-categories" role="group" aria-label="Selecionar categoria">
        {categories.map(([name, titles]) => {
          const outside = titles.filter(g => !lib.ownedIds.has(g.id)).length
          return <button key={name} aria-pressed={name === group?.[0]} onClick={() => choose(name)}>
            <strong>{name}</strong><small>{fmtInt(titles.length)} títulos · {fmtInt(outside)} fora da coleção</small>
          </button>
        })}
      </div>
      {!group && <p>Nenhum título do catálogo corresponde aos filtros selecionados.</p>}
    </section>
    {group && <section className="panel">
      <div className="panel-head"><div><h2>{group[0]}</h2>
        <p className="sub">{fmtInt(rows.length)} títulos</p></div>
        <label>Ordenar por <select className="text-input" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="wishlist">Mais pessoas com o jogo na wishlist</option>
          <option value="owners">Mais pessoas que já têm o jogo</option>
          <option value="closest">Menor diferença entre wishlist e proprietários</option>
          <option value="surplus">Maior vantagem da wishlist sobre proprietários</option>
        </select></label>
      </div>
      <div className="stock-key"><span>Já têm o jogo</span><span>Na wishlist</span></div>
      <div className="stock-row stock-axis"><strong>Título</strong><div>Número de pessoas no BGG
        <div className="stock-ticks"><span>0</span><span>{fmtInt(max)}</span></div>
      </div></div>
      {page.rows.map((game) => {
        const { owners, wishlist } = game
        const owned = lib.ownedIds.has(game.id)
        const shop = game.shop
        const copies = shop?.copies ?? 1
        const excess = owned && shop && shop.available > 0 && shop.requests.length === 2 && shop.uses.length === 2 &&
          shop.requests.every(n => n === 0) && shop.uses.every(n => n === 0)
        return <div className="stock-row" key={game.id}>
          <div><GameName g={game}/><small>{owned ? `Na coleção · ${copies} ${copies === 1 ? 'exemplar' : 'exemplares'}` : 'Fora da coleção'}</small>
            {excess && <small>Possível excesso de stock · {shop.available} disponíveis, sem pedidos nem utilização nos dois períodos até {shop.end}.</small>}
          </div>
          <div>
            <div className="stock-track" aria-hidden="true">
              {owners != null && wishlist != null && <i className="stock-line" style={{
                left: `${100 * Math.min(owners, wishlist) / max}%`,
                width: `${100 * Math.abs(owners - wishlist) / max}%`,
              }}/>}
              {owners != null && <i className="stock-dot" style={{left: `${100 * owners / max}%`}}/>}
              {wishlist != null && <i className="stock-dot wishlist" style={{left: `${100 * wishlist / max}%`}}/>}
            </div>
            <small>Já têm o jogo: {owners == null ? 'sem dados' : fmtInt(owners)} · Na wishlist: {wishlist == null ? 'sem dados' : fmtInt(wishlist)}</small>
          </div>
        </div>
      })}
      <Pagination pager={page.pager}/>
    </section>}
  </>
}
