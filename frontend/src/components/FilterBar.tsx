import {
  COMPLEXITIES,
  DEFAULT_FILTERS,
  DURATIONS,
  EVENTS,
  PLAYERS,
  VOTES,
  fmtNum,
  type Filters,
} from '../data'

interface Props {
  filters: Filters
  onChange: (f: Filters) => void
}

export function FilterBar({ filters, onChange }: Props) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...filters, [k]: v })
  const isDefault = JSON.stringify(filters) === JSON.stringify(DEFAULT_FILTERS)

  return (
    <section className="panel filters">
      <div className="panel-kicker">Filtrar jogos</div>
      <div className="filters-row">
        <label>
          <span>Evento</span>
          <select value={filters.event} onChange={(e) => set('event', e.target.value)}>
            {EVENTS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Jogadores</span>
          <select value={filters.players} onChange={(e) => set('players', e.target.value)}>
            {PLAYERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Votos</span>
          <select value={filters.votes} onChange={(e) => set('votes', +e.target.value)}>
            {VOTES.map((v) => (
              <option key={v} value={v}>
                ≥ {v.toLocaleString('pt-PT')}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Duração máx. da noite</span>
          <select value={filters.maxDuration} onChange={(e) => set('maxDuration', +e.target.value)}>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} min
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Complexidade máx.</span>
          <select value={filters.maxComplexity} onChange={(e) => set('maxComplexity', +e.target.value)}>
            {COMPLEXITIES.map((c) => (
              <option key={c} value={c}>
                {fmtNum(c)}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" disabled={isDefault} onClick={() => onChange(DEFAULT_FILTERS)}>
          Limpar
        </button>
      </div>
      <p className="note">
        Evento, jogadores e votos filtram os jogos · duração e complexidade máximas marcam a{' '}
        <b className="accent">laranja</b> o que cabe na noite.
      </p>
    </section>
  )
}
