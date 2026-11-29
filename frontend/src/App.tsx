import { useEffect, useMemo, useState } from 'react'
import { CAPACITY, fmtKinds, loadGames, type Game } from './data'
import { useLibrary } from './library'
import { CollectionPage } from './screens/CollectionPage'
import { ComparePage } from './screens/ComparePage'
import { GamePage } from './screens/GamePage'
import { EventsPage } from './screens/EventsPage'
import { EventComparePage } from './screens/EventComparePage'
import { StockOpportunities } from './screens/StockOpportunities'
import './App.css'

const PAGES = {
  eventos: { label: 'Eventos', question: '' }, // the event header already says it; saves a line
  oportunidades: { label: 'Oportunidades de stock', question: '' },
  jogo: { label: 'Ficha do jogo', question: '' },
  colecao: { label: 'Coleção', question: '' },
  explorar: { label: 'Eventos', question: '' }, // "Ver tudo" inside Eventos
  'comparar-eventos': { label: 'Comparar eventos', question: '' },
  comparar: { label: 'Comparar jogos', question: '' },
}
type PageId = keyof typeof PAGES
const PAGE_IDS = Object.keys(PAGES) as PageId[]

const pageFromHash = (hash: string): PageId => {
  const h = hash.slice(1).split('?')[0] as PageId
  return PAGE_IDS.includes(h) ? h : 'eventos' // also catches the old #duracao / #jogos links
}

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const page = pageFromHash(hash)
  const [games, setGames] = useState<Game[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lib = useLibrary(games)
  const game = useMemo(() => {
    if (page !== 'jogo') {
      return undefined
    }
    const id = Number(new URLSearchParams(hash.split('?')[1]).get('id'))
    return games?.find(item => item.id === id)
  }, [games, page, hash])
  const compareParams = new URLSearchParams(hash.split('?')[1])
  const compareId = page === 'comparar' ? Number(compareParams.get('id')) || null : null
  // `com` lists the games beside the reference (may be empty); missing = the most similar ones
  const compareWith = page === 'comparar' && compareParams.has('com') ? (compareParams.get('com') ?? '').split(',').map(Number).filter(Boolean) : null

  useEffect(() => {
    loadGames().then(setGames, (e: Error) => setError(e.message))
    const onHash = () => setHash(location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // a different page (or another game's page) starts at the top, not at the scroll of the previous one;
  // a change inside a page (cards in Comparar, the event in Eventos) keeps where the reader is
  const scrollKey = page === 'jogo' ? `jogo-${game?.id}` : page
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [scrollKey])

  const { label, question } = PAGES[page]

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">L</span>
          <div className="brand-name">Ludoteca</div>
        </div>
      </header>

      <div className="body">
        <nav className="sidebar">
          <NavGroup label="Planear" ids={['eventos', 'comparar-eventos']} page={page === 'explorar' ? 'eventos' : page} />
          <NavGroup label="Ludoteca" ids={['colecao', 'comparar']} page={page === 'oportunidades' ? 'colecao' : page} />
          <div className="sidebar-foot">
            <div className="nav-label">Capacidade da ludoteca</div>
            <div className="capacity-big">
              {lib.owned.length} <span>/ {CAPACITY}</span>
            </div>
            <p className="note">lugares na prateleira ocupados</p>
          </div>
        </nav>

        <main className="main">
          {/* Eventos puts its title in the event switcher row to save vertical space */}
          {page !== 'eventos' && page !== 'explorar' && <div className="page-head">
            <div>
              <h1>{game?.n ?? label}</h1>
              {game ? <p className="sub">{[game.y, fmtKinds(game), lib.ownedIds.has(game.id) ? 'Na coleção' : 'Fora da coleção'].filter(Boolean).join(' · ')}</p> : question && <p className="sub">{question}</p>}
            </div>
          </div>}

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
          ) : games && !games.some((g) => g.k) ? (
            // games.json from before the game-type export: the page was opened with the old file still loaded
            <div className="panel status">
              Os dados dos jogos estão desatualizados. <button className="btn btn-small" onClick={() => location.reload()}>Recarregar</button>
            </div>
          ) : !games || !lib.ready ? (
            <div className="panel status">A carregar jogos…</div>
          ) : page === 'jogo' ? (
            game ? <GamePage key={game.id} game={game} games={games} lib={lib}/> : <div className="panel status">Jogo não encontrado. <a href="#colecao">Abrir catálogo</a></div>
          ) : page === 'comparar-eventos' ? (
            <EventComparePage games={games} lib={lib} />
          ) : page === 'comparar' ? (
            <ComparePage games={games} lib={lib} refId={compareId} withIds={compareWith} />
          ) : page === 'oportunidades' ? (
            <StockOpportunities games={games} lib={lib} />
          ) : page === 'colecao' ? (
            <CollectionPage games={games} lib={lib} />
          ) : (
            // #eventos and #explorar are the two views of one page (same element, so its state survives the switch)
            <EventsPage lib={lib} games={games} view={page === 'explorar' ? 'tudo' : 'evento'} eventId={page === 'eventos' ? compareParams.get('id') : null} />
          )}
        </main>
      </div>
    </div>
  )
}

function NavGroup({ label, ids, page }: { label: string; ids: PageId[]; page: PageId }) {
  return (
    <div className="nav-group">
      <div className="nav-label">{label}</div>
      {ids.map((id) => (
        <a key={id} href={`#${id}`} className={`nav-item${page === id ? ' active' : ''}`}>
          {PAGES[id].label}
        </a>
      ))}
    </div>
  )
}
