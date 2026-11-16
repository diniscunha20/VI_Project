import { useEffect, useMemo, useState } from 'react'
import { FilterBar } from './components/FilterBar'
import { DEFAULT_FILTERS, filterGames, loadGames, type Filters, type Game } from './data'
import { ComplexityView } from './screens/ComplexityView'
import { DurationView } from './screens/DurationView'
import './App.css'

type ViewId = 'duracao' | 'complexidade'

interface NavItem {
  id: string
  label: string
  view?: ViewId // only implemented views are clickable
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Planear evento',
    items: [
      { id: 'geral', label: 'Visão geral' },
      { id: 'duracao', label: 'Duração dos jogos', view: 'duracao' },
      { id: 'complexidade', label: 'Complexidade × nota', view: 'complexidade' },
      { id: 'jogadores', label: 'Jogadores ideais' },
    ],
  },
  { group: 'Ludoteca', items: [{ id: 'tema', label: 'Composição por tema' }] },
  { group: 'Balcão', items: [{ id: 'parecidos', label: 'Parecidos com…' }] },
  { group: 'Stock', items: [{ id: 'procura', label: 'Procura × posse' }] },
]

const VIEWS: Record<ViewId, { title: string; question: string }> = {
  duracao: { title: 'Duração dos jogos', question: 'Que formato de noite faz sentido?' },
  complexidade: { title: 'Complexidade × nota', question: 'Que jogos são leves e bem avaliados?' },
}

function viewFromHash(): ViewId {
  const h = window.location.hash.slice(1)
  return h === 'complexidade' ? 'complexidade' : 'duracao'
}

export default function App() {
  const [view, setView] = useState<ViewId>(viewFromHash)
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [games, setGames] = useState<Game[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadGames().then(setGames, (e: Error) => setError(e.message))
    const onHash = () => setView(viewFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const pool = useMemo(() => (games ? filterGames(games, filters) : []), [games, filters])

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
          {NAV.map((g) => (
            <div key={g.group} className="nav-group">
              <div className="nav-label">{g.group}</div>
              {g.items.map((it) =>
                it.view ? (
                  <a
                    key={it.id}
                    href={`#${it.view}`}
                    className={`nav-item${view === it.view ? ' active' : ''}`}
                  >
                    {it.label}
                  </a>
                ) : (
                  <span key={it.id} className="nav-item disabled" title="Em breve">
                    {it.label}
                  </span>
                ),
              )}
            </div>
          ))}
          <div className="capacity">
            <div className="nav-label">Capacidade da ludoteca</div>
            <div className="capacity-num">250</div>
            <div className="note">lugares no prateleiro (definido pelo Carlos)</div>
          </div>
          <div className="note sidebar-foot">Dados: BoardGameGeek · projeto académico</div>
        </nav>

        <main className="main">
          <div className="page-head">
            <div>
              <h1>{VIEWS[view].title}</h1>
              <p className="sub">{VIEWS[view].question}</p>
            </div>
            <div className="crumb">Planear evento</div>
          </div>

          <FilterBar filters={filters} onChange={setFilters} />

          {error && <div className="panel error">Erro a carregar dados: {error}</div>}
          {!games && !error && <div className="panel loading">A carregar jogos…</div>}
          {games && pool.length === 0 && (
            <div className="panel empty">Nenhum jogo corresponde a estes filtros. Experimente “Limpar”.</div>
          )}
          {games && pool.length > 0 &&
            (view === 'duracao' ? (
              <DurationView games={pool} filters={filters} />
            ) : (
              <ComplexityView games={pool} filters={filters} />
            ))}
        </main>
      </div>
    </div>
  )
}
