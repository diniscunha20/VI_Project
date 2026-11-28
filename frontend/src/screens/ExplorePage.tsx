import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { FilterBar } from '../components/FilterBar'
import { binLabel, CAPACITY, DEFAULT_FILTERS, durationBin, filterGames, fmtInt, PLAYERS_RANGE, type Filters, type Game } from '../data'
import type { LibraryApi } from '../library'
import { ComplexityView } from './ComplexityView'
import { DurationView } from './DurationView'
import { Selection } from './EventsPage'
import { PlayersHeatmap } from './PlayersHeatmap'

type Scope = 'colecao' | 'todos'

// no event, so no group size to plan for: every player count shows. The limits only highlight.
const COLLECTION_FILTERS: Filters = { ...DEFAULT_FILTERS, minPlayers: PLAYERS_RANGE.min }
// the full dataset starts at well-known games (~1 700 instead of ~13 900): readable, and the scatter stays fast
const ALL_FILTERS: Filters = { ...COLLECTION_FILTERS, votes: 1000 }
const NO_IDS = new Set<number>()

/** The planning charts without an event: browse the collection, or the whole BGG dataset with the collection outlined. */
export function ExplorePage({ games, lib }: { games: Game[]; lib: LibraryApi }) {
  const [scope, setScope] = useState<Scope>('colecao')
  // each scope keeps its own filters, so switching back and forth doesn't lose them
  const [byScope, setByScope] = useState<Record<Scope, Filters>>({ colecao: COLLECTION_FILTERS, todos: ALL_FILTERS })
  const filters = byScope[scope]
  const setFilters = useCallback((f: Filters) => setByScope((s) => ({ ...s, [scope]: f })), [scope])
  const shown = useDeferredValue(filters)

  const source = scope === 'todos' ? games : lib.owned
  const pool = useMemo(() => filterGames(source, shown), [source, shown])
  const marked = scope === 'todos' ? lib.ownedIds : NO_IDS

  const [sel, setSel] = useState<{ bin: number } | { ids: number[] } | null>(null)
  const bin = sel && 'bin' in sel ? sel.bin : null
  const pickedIds = useMemo(() => new Set(sel && 'ids' in sel ? sel.ids : []), [sel])
  const onSelect = useCallback((b: number | null) => setSel(b == null ? null : { bin: b }), [])
  const onPick = useCallback(
    (g: Game) =>
      setSel((s) => {
        const ids = s && 'ids' in s ? s.ids : []
        const next = ids.includes(g.id) ? ids.filter((id) => id !== g.id) : [...ids, g.id]
        return next.length ? { ids: next } : null
      }),
    [],
  )
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games])
  const pickedGames = useMemo(() => [...pickedIds].map((id) => byId.get(id)).filter((g): g is Game => !!g), [pickedIds, byId])
  const picked =
    bin != null
      ? { title: `Jogos de ${binLabel(bin)} min`, games: pool.filter((g) => g.t && g.t > 0 && durationBin(g) === bin).sort((a, b) => (b.r ?? 0) - (a.r ?? 0)) }
      : pickedGames.length
        ? { title: pickedGames.length === 1 ? '1 jogo selecionado' : `${pickedGames.length} jogos selecionados`, games: pickedGames }
        : null

  // which events use each owned game: what "Explorar a coleção" tells that the shelf alone doesn't
  const eventsOf = useMemo(() => {
    const m = new Map<number, string[]>()
    for (const ev of lib.events) for (const id of ev.gameIds) m.set(id, [...(m.get(id) ?? []), ev.name])
    return m
  }, [lib.events])
  const full = lib.owned.length >= CAPACITY

  const action =
    scope === 'colecao'
      ? {
          label: 'Eventos',
          render: (g: Game) => {
            const evs = eventsOf.get(g.id)
            return evs ? <span className="muted" title={evs.join(', ')}>{evs.length === 1 ? evs[0] : `${evs.length} eventos`}</span> : <span className="muted">—</span>
          },
        }
      : {
          label: 'Coleção',
          render: (g: Game) =>
            lib.ownedIds.has(g.id) ? (
              <span className="status-pill on small">Na coleção</span>
            ) : (
              <button className="btn btn-small" disabled={full} title={full ? `A prateleira está cheia (${CAPACITY})` : undefined} onClick={() => lib.addGame(g.id)}>
                Adicionar
              </button>
            ),
        }

  return (
    <>
      <div className="explore-bar">
        <div className="segmented" role="group" aria-label="Que jogos mostrar">
          {(
            [
              ['colecao', `Coleção (${fmtInt(lib.owned.length)})`],
              ['todos', `Todos os jogos (${fmtInt(games.length)})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={scope === id}
              className={scope === id ? 'on' : ''}
              onClick={() => {
                setScope(id)
                setSel(null)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="muted">
          {fmtInt(pool.length)} jogos nos gráficos
          {scope === 'todos' && ' · contorno = na coleção'}
        </span>
      </div>
      <FilterBar
        filters={filters}
        defaults={scope === 'todos' ? ALL_FILTERS : COLLECTION_FILTERS}
        limitsLabel="Limites"
        onChange={setFilters}
      />
      {pool.length === 0 ? (
        <div className="panel status">Nenhum jogo corresponde a estes filtros. Experimente “Limpar”.</div>
      ) : (
        <div className="prepare-grid">
          <DurationView games={pool} filters={shown} selected={bin} onSelect={onSelect} fitLabel="cabe nos limites" />
          <ComplexityView
            games={pool}
            filters={shown}
            eventIds={marked}
            pickedIds={pickedIds}
            onPick={onPick}
            fitLabel="cabe nos limites"
            markLabel="na coleção"
          />
          <Selection
            picked={picked}
            filters={shown}
            onClose={() => setSel(null)}
            action={action}
            hint={
              scope === 'todos'
                ? 'Clique numa barra da duração ou em pontos do gráfico para ver os jogos aqui e adicioná-los à coleção.'
                : 'Clique numa barra da duração ou em pontos do gráfico para ver os jogos aqui e em que eventos estão.'
            }
          />
          {/* with games picked one by one, the heatmap compares just those; otherwise it lists everything filtered */}
          <PlayersHeatmap
            games={pool}
            filters={shown}
            scope={pickedGames.length ? ' · seleção' : scope === 'todos' ? ' · todos os jogos' : ' · coleção'}
            pickedIds={pickedIds}
            onPick={onPick}
            pinned={pickedGames}
            pinnedOnly
            empty="Nenhum jogo cabe nos limites."
          />
        </div>
      )}
    </>
  )
}
