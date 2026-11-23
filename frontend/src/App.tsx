import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { FilterBar } from './components/FilterBar'
import { ALL_EVENT, CAPACITY, DEFAULT_FILTERS, filterGames, loadGames, type Game } from './data'
import { useLibrary } from './library'
import { CollectionPage } from './screens/CollectionPage'
import { ComparePage } from './screens/ComparePage'
import { ComplexityView } from './screens/ComplexityView'
import { DurationView } from './screens/DurationView'
import { GamePage } from './screens/GamePage'
import { EventsPage } from './screens/EventsPage'
import { PlayersHeatmap } from './screens/PlayersHeatmap'
import { StockOpportunities } from './screens/StockOpportunities'
import { readRequirement } from './stock'
import './App.css'

// chart pages show one or more views, stacked, over the filtered collection
const CHART_PAGES = {
  duracao: { label: 'Duração dos jogos', question: 'Que formato de noite faz sentido?', views: [DurationView] },
  jogos: {
    label: 'Escolher jogos',
    question: 'Que jogos são leves, bem avaliados e para quantos jogadores?',
    views: [ComplexityView, PlayersHeatmap],
  },
}
const MANAGE_PAGES = {
  oportunidades: { label: 'Oportunidades de stock', question: 'Que títulos considerar para a coleção?' },
  jogo: { label: 'Ficha do jogo', question: '' },
  colecao: { label: 'Coleção', question: 'Que jogos tenho na prateleira?' },
  eventos: { label: 'Eventos', question: 'Que jogos da coleção vão para cada noite?' },
  comparar: { label: 'Comparar jogos', question: 'Como se compara um jogo com os mais parecidos?' },
}
type PageId = keyof typeof CHART_PAGES | keyof typeof MANAGE_PAGES
const PAGE_IDS: PageId[] = ['duracao', 'jogos', 'colecao', 'oportunidades', 'eventos', 'jogo', 'comparar']

const pageFromHash = (hash: string): PageId => {
  const h = hash.slice(1).split('?')[0] as PageId
  return PAGE_IDS.includes(h) ? h : 'duracao'
}

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const page = pageFromHash(hash)
  const requirement = useMemo(() => readRequirement(hash), [hash])
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [games, setGames] = useState<Game[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lib = useLibrary(games)
  const game = useMemo(() => {
    if (page !== 'jogo') return undefined
    const id = Number(new URLSearchParams(hash.split('?')[1]).get('id'))
    return games?.find(item => item.id === id)
  }, [games, page, hash])
  const compareId = page === 'comparar' ? Number(new URLSearchParams(hash.split('?')[1]).get('id')) || null : null

  useEffect(() => {
    loadGames().then(setGames, (e: Error) => setError(e.message))
    const onHash = () => setHash(location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // sliders update on every drag step: charts render from a deferred copy so the thumb stays responsive
  const shown = useDeferredValue(filters)
  // a deleted event falls back to the whole collection
  const event = lib.events.find((e) => e.id === shown.event) ?? null
  const activeFilters = event || shown.event === ALL_EVENT ? filters : { ...filters, event: ALL_EVENT }
  // charts only ever see the collection (≤ 250 games), never the full 13k dataset
  const pool = useMemo(() => filterGames(lib.owned, shown, event), [lib.owned, shown, event])
  const scope = event ? ` de ${event.name}` : ' da coleção'

  const chart = page in CHART_PAGES ? CHART_PAGES[page as keyof typeof CHART_PAGES] : null
  const { label, question } = chart ?? MANAGE_PAGES[page as keyof typeof MANAGE_PAGES]

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">L</span>
          <div>
            <div className="brand-name">Ludoteca</div>
            <div className="brand-sub">Carlos Mendes</div>
          </div>
        </div>
        <div className="topbar-title">Board game insights</div>
        <div className="topbar-meta">Loja-café · Coimbra</div>
        <div className="avatar">CM</div>
      </header>

      <div className="body">
        <nav className="sidebar">
          <NavGroup label="Planear evento" ids={['duracao', 'jogos']} page={page} />
          <NavGroup label="Ludoteca" ids={['colecao', 'eventos', 'comparar']} page={page === 'oportunidades' ? 'colecao' : page} />
          <div className="sidebar-foot">
            <div className="nav-label">Capacidade da ludoteca</div>
            <div className="capacity-big">
              {lib.owned.length} <span>/ {CAPACITY}</span>
            </div>
            <p className="note">lugares na prateleira ocupados</p>
          </div>
        </nav>

        <main className="main">
          <div className="page-head">
            <div>
              <h1>{game?.n ?? label}</h1>
              {game ? <p className="sub">{[game.y, lib.ownedIds.has(game.id) ? 'Na coleção' : 'Fora da coleção'].filter(Boolean).join(' · ')}</p> : question && <p className="sub">{question}</p>}
            </div>
            <div className="crumb">{chart ? 'Planear evento' : 'Ludoteca'}</div>
          </div>

          {(page === 'colecao' || page === 'oportunidades') && (
            <nav className="segmented subnav" aria-label="Coleção">
              <a href="#colecao" className={page === 'colecao' ? 'on' : ''} aria-current={page === 'colecao' ? 'page' : undefined}>
                Catálogo e coleção
              </a>
              <a href="#oportunidades" className={page === 'oportunidades' ? 'on' : ''} aria-current={page === 'oportunidades' ? 'page' : undefined}>
                Oportunidades de stock
              </a>
            </nav>
          )}
          {error ? (
            <div className="panel status error">Erro a carregar dados: {error}</div>
          ) : !games || !lib.ready ? (
            <div className="panel status">A carregar jogos…</div>
          ) : page === 'jogo' ? (
            game ? <GamePage key={game.id} game={game} games={games} lib={lib}/> : <div className="panel status">Jogo não encontrado. <a href="#colecao">Abrir catálogo</a></div>
          ) : page === 'comparar' ? (
            <ComparePage games={games} lib={lib} refId={compareId} />
          ) : page === 'oportunidades' ? (
            <StockOpportunities games={games} lib={lib} requirement={requirement}/>
          ) : page === 'colecao' ? (
            <CollectionPage games={games} lib={lib} />
          ) : page === 'eventos' ? (
            <EventsPage
              lib={lib}
              onShow={(id) => {
                setFilters((f) => ({ ...f, event: id }))
                location.hash = '#jogos'
              }}
            />
          ) : (
            <>
              <FilterBar filters={activeFilters} events={lib.events} nOwned={lib.owned.length} onChange={setFilters} />
              {pool.length === 0 ? (
                <div className="panel status">
                  {event && event.gameIds.length === 0 ? (
                    <>
                      O evento “{event.name}” ainda não tem jogos. <a href="#eventos">Escolher jogos da coleção →</a>
                    </>
                  ) : (
                    'Nenhum jogo corresponde a estes filtros. Experimente “Limpar”.'
                  )}
                </div>
              ) : (
                chart!.views.map((View, i) => <View key={`${page}-${i}`} games={pool} filters={shown} scope={scope} />)
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function NavGroup({ label, ids, page }: { label: string; ids: PageId[]; page: PageId }) {
  const labelOf = (id: PageId) => (id in CHART_PAGES ? CHART_PAGES[id as keyof typeof CHART_PAGES] : MANAGE_PAGES[id as keyof typeof MANAGE_PAGES]).label
  return (
    <div className="nav-group">
      <div className="nav-label">{label}</div>
      {ids.map((id) => (
        <a key={id} href={`#${id}`} className={`nav-item${page === id ? ' active' : ''}`}>
          {labelOf(id)}
        </a>
      ))}
    </div>
  )
}
