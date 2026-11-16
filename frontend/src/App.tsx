import { useEffect, useMemo, useState } from 'react'
import { FilterBar } from './components/FilterBar'
import { DEFAULT_FILTERS, filterGames, loadGames, type Game } from './data'
import { ComplexityView } from './screens/ComplexityView'
import { DurationView } from './screens/DurationView'
import './App.css'

const VIEWS = {
  duracao: { label: 'Duração dos jogos', question: 'Que formato de noite faz sentido?', View: DurationView },
  complexidade: { label: 'Complexidade × nota', question: 'Que jogos são leves e bem avaliados?', View: ComplexityView },
}
type ViewId = keyof typeof VIEWS

const viewFromHash = (): ViewId => (location.hash === '#complexidade' ? 'complexidade' : 'duracao')

export default function App() {
  const [view, setView] = useState(viewFromHash)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [games, setGames] = useState<Game[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadGames().then(setGames, (e: Error) => setError(e.message))
    const onHash = () => setView(viewFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const pool = useMemo(() => (games ? filterGames(games, filters) : []), [games, filters])
  const { label, question, View } = VIEWS[view]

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
          <div className="nav-group">
            <div className="nav-label">Planear evento</div>
            {(Object.keys(VIEWS) as ViewId[]).map((id) => (
              <a key={id} href={`#${id}`} className={`nav-item${view === id ? ' active' : ''}`}>
                {VIEWS[id].label}
              </a>
            ))}
          </div>
        </nav>

        <main className="main">
          <div className="page-head">
            <div>
              <h1>{label}</h1>
              <p className="sub">{question}</p>
            </div>
            <div className="crumb">Planear evento</div>
          </div>

          <FilterBar filters={filters} onChange={setFilters} />

          {error ? (
            <div className="panel status error">Erro a carregar dados: {error}</div>
          ) : !games ? (
            <div className="panel status">A carregar jogos…</div>
          ) : pool.length === 0 ? (
            <div className="panel status">Nenhum jogo corresponde a estes filtros. Experimente “Limpar”.</div>
          ) : (
            <View games={pool} filters={filters} />
          )}
        </main>
      </div>
    </div>
  )
}
