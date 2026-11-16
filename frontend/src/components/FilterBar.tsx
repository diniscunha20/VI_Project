import { COMPLEXITIES, DEFAULT_FILTERS, DURATIONS, EVENTS, PLAYERS, VOTES, fmtInt, fmtNum, type Filters } from '../data'

type Option = { value: string | number; label: string }

const SELECTS: { key: keyof Filters; label: string; options: Option[] }[] = [
  { key: 'event', label: 'Evento', options: EVENTS.map((e) => ({ value: e.id, label: e.label })) },
  { key: 'players', label: 'Jogadores', options: PLAYERS.map((p) => ({ value: p.id, label: p.label })) },
  { key: 'votes', label: 'Votos', options: VOTES.map((v) => ({ value: v, label: `≥ ${fmtInt(v)}` })) },
  { key: 'maxDuration', label: 'Duração máx. da noite', options: DURATIONS.map((d) => ({ value: d, label: `${d} min` })) },
  { key: 'maxComplexity', label: 'Complexidade máx.', options: COMPLEXITIES.map((c) => ({ value: c, label: fmtNum(c) })) },
]

export function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const isDefault = SELECTS.every(({ key }) => filters[key] === DEFAULT_FILTERS[key])

  return (
    <section className="panel filters">
      <div className="panel-kicker">Filtrar jogos</div>
      <div className="filters-row">
        {SELECTS.map(({ key, label, options }) => (
          <label key={key}>
            <span>{label}</span>
            <select
              value={filters[key]}
              onChange={(e) => {
                const v = e.target.value
                onChange({ ...filters, [key]: typeof DEFAULT_FILTERS[key] === 'number' ? +v : v })
              }}
            >
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button className="btn" disabled={isDefault} onClick={() => onChange(DEFAULT_FILTERS)}>
          Limpar
        </button>
      </div>
    </section>
  )
}
