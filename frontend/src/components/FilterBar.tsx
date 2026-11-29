import { useId, useState } from 'react'
import {
  AGE_RANGE,
  COMPLEXITY_RANGE,
  DEFAULT_FILTERS,
  DURATION_RANGE,
  PLAYERS_RANGE,
  RATING_RANGE,
  STOCK_FILTERS,
  VOTE_STOPS,
  fmtAge,
  fmtInt,
  fmtNum,
  fmtPlayerCount,
  fmtPlayerRange,
  type Filters,
} from '../data'

/** `defaults` is where "Limpar" goes back to (an event's own starting limits); the catalogue has fixed ones. */
/** `title`: says what the filters act on, when that isn't everything on the page (e.g. only the candidate list). */
type Props = { filters: Filters; catalogue?: boolean; defaults?: Filters; limitsLabel?: string; title?: string; onChange: (f: Filters) => void }

const OPEN_KEY = 'ludoteca:advanced-filters'
const readOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === '1'
  } catch {
    return false
  }
}

/** One line for the closed "Filtros avançados": what the limits are set to, so the orange still makes sense. */
function limitsSummary(f: Filters, catalogue?: boolean) {
  const anyDuration = catalogue && f.maxDuration === STOCK_FILTERS.maxDuration
  const anyComplexity = f.maxComplexity === COMPLEXITY_RANGE.max
  return [
    anyDuration ? null : `≤ ${f.maxDuration} min`,
    anyComplexity ? null : `complexidade ≤ ${fmtNum(f.maxComplexity)}`,
    f.minRating > RATING_RANGE.min ? `nota ≥ ${fmtNum(f.minRating)}` : null,
    !catalogue && f.age < AGE_RANGE.max ? `${f.age}+ anos` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'sem limites'
}

export function FilterBar({ filters, catalogue, defaults: given, limitsLabel = 'Limites do evento', title, onChange }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  // the limits sit behind "Filtros avançados"; whether it's open is remembered per browser
  const [open, setOpen] = useState(readOpen)
  const panelId = useId() // two filter bars can be mounted at once (Eventos keeps both views)
  const toggleOpen = () => {
    setOpen(!open)
    try {
      localStorage.setItem(OPEN_KEY, open ? '0' : '1')
    } catch {
      /* private mode: just this session */
    }
  }
  const defaults = given ?? (catalogue ? STOCK_FILTERS : DEFAULT_FILTERS)
  const isDefault = (Object.keys(defaults) as (keyof Filters)[]).every((k) => filters[k] === defaults[k])
  const voteIdx = Math.max(0, VOTE_STOPS.indexOf(filters.votes))

  return (
    <section className="panel filters">
      {title && <h2 className="filters-title">{title}</h2>}
      <div className="filters-row">
        <div className="filter-group">
          <div className="filter-group-label">Mostrar jogos</div>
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
              label="Votos BGG"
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

        <button className="btn btn-small filters-clear" disabled={isDefault} onClick={() => onChange(defaults)}>
          Limpar
        </button>
      </div>

      {/* below the main row, so opening it never resizes the default filters */}
      <button
        type="button"
        className={`advanced-toggle${open ? ' open' : ''}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggleOpen}
      >
        <span className="advanced-title">
          Filtros avançados <span className="advanced-caret" aria-hidden>▾</span>
        </span>
        <span className="advanced-summary" aria-hidden={open}>
          {limitsSummary(filters, catalogue)}
          {!catalogue && ` · ${filters.onlyFit ? 'só os que cabem' : 'a laranja'}`}
        </span>
      </button>

      {/* always rendered: the height animates, and `inert` keeps the closed sliders out of the tab order */}
      <div className={`advanced-wrap${open ? ' open' : ''}`} id={panelId} inert={!open}>
        <div className="advanced-inner">
          <div className="filter-group night advanced">
            {catalogue ? (
              <div className="filter-group-label">Duração, complexidade e nota</div>
            ) : (
              <div className="filter-group-label limits-head">
                <span>
                  {limitsLabel} · {filters.onlyFit ? 'só se mostra o que cabe' : 'a laranja o que cabe'}
                </span>
                {/* highlight keeps the rest of the collection in view for comparison; "only" removes it */}
                <span className="segmented limits-mode" role="group" aria-label="O que fazer com os jogos fora dos limites">
                  <button type="button" aria-pressed={!filters.onlyFit} className={!filters.onlyFit ? 'on' : ''} onClick={() => set({ onlyFit: false })}>
                    Destacar
                  </button>
                  <button type="button" aria-pressed={filters.onlyFit} className={filters.onlyFit ? 'on' : ''} onClick={() => set({ onlyFit: true })}>
                    Só os que cabem
                  </button>
                </span>
              </div>
            )}
            <div className="filter-group-body">
              <Slider
                label={catalogue ? "Duração máx." : "Duração"}
                value={catalogue && filters.maxDuration === STOCK_FILTERS.maxDuration ? 'qualquer' : `${filters.maxDuration} min`}
                {...DURATION_RANGE}
                max={catalogue ? STOCK_FILTERS.maxDuration : DURATION_RANGE.max}
                v={filters.maxDuration}
                ticks={[15, 60, 120, 180, 240].map((v) => ({ v, label: `${v}` }))}
                onChange={(v) => set({ maxDuration: v })}
              />
              <Slider
                label={catalogue ? "Complexidade máx." : "Complexidade"}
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
              {!catalogue && (
                <Slider
                  label="Mais novo"
                  value={fmtAge(filters.age)}
                  {...AGE_RANGE}
                  v={filters.age}
                  ticks={[4, 8, 12, 18].map((v) => ({ v, label: v >= AGE_RANGE.max ? 'adulto' : `${v}` }))}
                  onChange={(v) => set({ age: v })}
                />
              )}
            </div>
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
