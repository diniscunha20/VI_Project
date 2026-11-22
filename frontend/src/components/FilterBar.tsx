import {
  ALL_EVENT,
  COMPLEXITY_RANGE,
  DEFAULT_FILTERS,
  DURATION_RANGE,
  PLAYERS_RANGE,
  RATING_RANGE,
  STOCK_FILTERS,
  VOTE_STOPS,
  fmtInt,
  fmtNum,
  fmtPlayerCount,
  fmtPlayerRange,
  type Filters,
  type LudoEvent,
} from '../data'

type Props = { filters: Filters; events?: LudoEvent[]; nOwned?: number; onChange: (f: Filters) => void }

export function FilterBar({ filters, events, nOwned, onChange }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  const catalogue = events === undefined
  const defaults = catalogue ? STOCK_FILTERS : DEFAULT_FILTERS
  const isDefault = (Object.keys(defaults) as (keyof Filters)[]).every((k) => filters[k] === defaults[k])
  const voteIdx = Math.max(0, VOTE_STOPS.indexOf(filters.votes))

  return (
    <section className="panel filters">
      <div className="filters-head">
        <div className="panel-kicker">Filtrar jogos</div>
        <button className="btn btn-small" disabled={isDefault} onClick={() => onChange(defaults)}>
          Limpar
        </button>
      </div>

      {events && <div className="filters-row">
        {/* few, mutually exclusive options → segmented control instead of a dropdown */}
        <div className="filter filter-event">
          <span className="filter-label">Evento</span>
          <div className="segmented wrap" role="radiogroup" aria-label="Evento">
            {[{ id: ALL_EVENT, name: 'Toda a coleção', n: nOwned }, ...events.map((e) => ({ ...e, n: e.gameIds.length }))].map(
              (e) => (
                <button
                  key={e.id}
                  role="radio"
                  aria-checked={filters.event === e.id}
                  className={filters.event === e.id ? 'on' : ''}
                  onClick={() => set({ event: e.id })}
                >
                  {e.name} <span className="count">{e.n}</span>
                </button>
              ),
            )}
          </div>
        </div>
        <a className="filter-link" href="#eventos">
          Gerir eventos →
        </a>
      </div>}

      <div className="filters-row">
        <div className="filter-group">
          <div className="filter-group-label">Escolhem os jogos</div>
          <div className="filter-group-body">
            <RangeSlider
              label="Jogadores"
              value={fmtPlayerRange(filters)}
              min={PLAYERS_RANGE.min}
              max={PLAYERS_RANGE.max}
              step={1}
              lo={filters.minPlayers}
              hi={filters.maxPlayers}
              ticks={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ v: n, label: fmtPlayerCount(n) }))}
              onChange={(lo, hi) => set({ minPlayers: lo, maxPlayers: hi })}
            />
            <Slider
              label="Votos no BGG"
              value={`≥ ${fmtInt(filters.votes)}`}
              min={0}
              max={VOTE_STOPS.length - 1}
              step={1}
              v={voteIdx}
              ticks={[0, 2, 4, 6, 8].map((i) => ({ v: i, label: fmtInt(VOTE_STOPS[i]) }))}
              onChange={(i) => set({ votes: VOTE_STOPS[i] })}
            />
          </div>
        </div>

        <div className="filter-group night">
          <div className="filter-group-label">{catalogue ? 'Duração, complexidade e nota' : 'Limites da noite · marcam a laranja, não escondem'}</div>
          <div className="filter-group-body">
            <Slider
              label="Duração máx."
              value={catalogue && filters.maxDuration === STOCK_FILTERS.maxDuration ? 'qualquer' : `${filters.maxDuration} min`}
              {...DURATION_RANGE}
              max={catalogue ? STOCK_FILTERS.maxDuration : DURATION_RANGE.max}
              v={filters.maxDuration}
              ticks={[15, 60, 120, 180, 240].map((v) => ({ v, label: `${v}` }))}
              onChange={(v) => set({ maxDuration: v })}
            />
            <Slider
              label="Complexidade máx."
              value={catalogue && filters.maxComplexity === COMPLEXITY_RANGE.max ? 'qualquer' : fmtNum(filters.maxComplexity)}
              {...COMPLEXITY_RANGE}
              v={filters.maxComplexity}
              ticks={[1, 2, 3, 4, 5].map((v) => ({ v, label: `${v}` }))}
              onChange={(v) => set({ maxComplexity: Math.round(v * 10) / 10 })}
            />
            <Slider
              label="Nota mín."
              value={filters.minRating > RATING_RANGE.min ? fmtNum(filters.minRating) : 'qualquer'}
              {...RATING_RANGE}
              v={filters.minRating}
              ticks={[5, 6, 7, 8].map((v) => ({ v, label: `${v}` }))}
              onChange={(v) => set({ minRating: Math.round(v * 10) / 10 })}
            />
          </div>
        </div>
      </div>
    </section>
  )
}

type Tick = { v: number; label: string }
const pct = (v: number, min: number, max: number) => ((v - min) / (max - min)) * 100

function Ticks({ ticks, min, max }: { ticks: Tick[]; min: number; max: number }) {
  return (
    <div className="slider-ticks" aria-hidden>
      {ticks.map((t) => (
        <span key={t.v} style={{ left: `${pct(t.v, min, max)}%` }}>
          {t.label}
        </span>
      ))}
    </div>
  )
}

function Slider(p: {
  label: string
  value: string
  min: number
  max: number
  step: number
  v: number
  ticks: Tick[]
  onChange: (v: number) => void
}) {
  return (
    <label className="filter slider">
      <span className="filter-label">
        {p.label} <b>{p.value}</b>
      </span>
      <div className="slider-track">
        <div className="slider-fill" style={{ left: 0, right: `${100 - pct(p.v, p.min, p.max)}%` }} />
        <input
          type="range"
          min={p.min}
          max={p.max}
          step={p.step}
          value={p.v}
          aria-valuetext={p.value}
          onChange={(e) => p.onChange(+e.target.value)}
        />
      </div>
      <Ticks ticks={p.ticks} min={p.min} max={p.max} />
    </label>
  )
}

/** Two native range inputs stacked on one track. A thumb dragged past the other pushes it along. */
function RangeSlider(p: {
  label: string
  value: string
  min: number
  max: number
  step: number
  lo: number
  hi: number
  ticks: Tick[]
  onChange: (lo: number, hi: number) => void
}) {
  return (
    <div className="filter slider">
      <span className="filter-label">
        {p.label} <b>{p.value}</b>
      </span>
      <div className="slider-track">
        <div
          className="slider-fill"
          style={{ left: `${pct(p.lo, p.min, p.max)}%`, right: `${100 - pct(p.hi, p.min, p.max)}%` }}
        />
        <input
          type="range"
          aria-label={`${p.label} mínimo`}
          min={p.min}
          max={p.max}
          step={p.step}
          value={p.lo}
          // when both thumbs sit at the max, the lower one must be on top or it can't be grabbed
          className={p.lo >= p.max ? 'on-top' : ''}
          onChange={(e) => {
            const v = +e.target.value
            p.onChange(v, Math.max(v, p.hi))
          }}
        />
        <input
          type="range"
          aria-label={`${p.label} máximo`}
          min={p.min}
          max={p.max}
          step={p.step}
          value={p.hi}
          onChange={(e) => {
            const v = +e.target.value
            p.onChange(Math.min(v, p.lo), v)
          }}
        />
      </div>
      <Ticks ticks={p.ticks} min={p.min} max={p.max} />
    </div>
  )
}
