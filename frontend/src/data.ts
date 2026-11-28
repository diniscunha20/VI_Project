// Games exported from data/database.sqlite by scripts/export_games.py
export interface Game {
  exactPoll?: (0 | 1 | 2 | null)[] | null
  picture?: string | null
  thumbnail?: string | null
  mechanics?: string[]
  wishlist: number | null
  owners: number | null
  shop?: { copies: number; available: number; end: string; requests: number[]; uses: number[] }
  id: number
  n: string // name
  y: number | null // year published
  languageDependence?: string | null
  minAge: number | null
  p0: number | null // min players
  p1: number | null // max players
  t: number | null // playing time (min)
  w: number | null // complexity (BGG average weight, 1–5)
  r: number | null // BGG bayesian average rating
  v: number // number of ratings
  c: string[] // categories
  b: (0 | 1 | 2 | null)[] | null // BGG player poll for 1..7, 8+: 0 not recommended, 1 recommended, 2 best
}

/** Shelf capacity of the ludoteca (set by Carlos): the collection can't grow past this. */
export const CAPACITY = 250

export interface EventProgram {
  start: number // minutes since midnight
  duration: number
  tables: { id: string; name: string; seats: number; gameIds: number[] }[]
}

/** A themed night created by Carlos. Its games always come from the collection. */
export interface LudoEvent {
  id: string
  name: string
  gameIds: number[]
  program?: EventProgram
}

/** Slider domains. Players: 8 stands for "8+". Votes use discrete, roughly log-spaced stops. */
export const PLAYERS_RANGE = { min: 1, max: 8 }
export const VOTE_STOPS = [30, 50, 100, 250, 500, 1000, 2500, 5000, 10000]
export const DURATION_RANGE = { min: 15, max: 240, step: 15 }
export const COMPLEXITY_RANGE = { min: 1, max: 5, step: 0.1 }
/** BGG bayesian rating; the minimum means "no limit". */
export const RATING_RANGE = { min: 5, max: 8.5, step: 0.1 }

export const DEFAULT_FILTERS = {
  minPlayers: 4,
  maxPlayers: 8,
  votes: 30,
  maxDuration: 60,
  maxComplexity: 2.5,
  minRating: RATING_RANGE.min,
}
export type Filters = typeof DEFAULT_FILTERS

// The extra duration stop leaves long games and unknown durations in the catalogue.
export const STOCK_FILTERS: Filters = {
  ...DEFAULT_FILTERS,
  minPlayers: PLAYERS_RANGE.min,
  maxDuration: DURATION_RANGE.max + DURATION_RANGE.step,
  maxComplexity: COMPLEXITY_RANGE.max,
}

export const anyPlayers = (f: Filters) => f.minPlayers <= PLAYERS_RANGE.min && f.maxPlayers >= PLAYERS_RANGE.max
export const fmtPlayerCount = (n: number) => (n >= PLAYERS_RANGE.max ? `${PLAYERS_RANGE.max}+` : `${n}`)

/** Columns of the BGG player poll: 1…7 and 8 = "8+". */
export const PLAYER_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8]
/** BGG poll for c players (0 não, 1 recomendado, 2 melhor); null outside the box or without votes. */
export const pollLevel = (g: Game, c: number) =>
  g.p0 != null && g.p1 != null && g.p0 <= c && g.p1 >= c ? ((g.b ?? g.exactPoll)?.[c - 1] ?? null) : null
export const bestCounts = (g: Game) => PLAYER_COUNTS.filter((c) => pollLevel(g, c) === 2)
/** [3, 4, 6] → "3–4, 6"; [] → "—". */
export function fmtCounts(cs: number[]) {
  if (!cs.length) return '—'
  const runs: number[][] = []
  for (const c of cs) {
    const last = runs[runs.length - 1]
    if (last && c === last[last.length - 1] + 1) last.push(c)
    else runs.push([c])
  }
  return runs.map((r) => (r.length > 1 ? `${fmtPlayerCount(r[0])}–${fmtPlayerCount(r[r.length - 1])}` : fmtPlayerCount(r[0]))).join(', ')
}
export const fmtPlayerRange = (f: Filters) =>
  anyPlayers(f)
    ? 'qualquer nº'
    : f.minPlayers === f.maxPlayers
      ? fmtPlayerCount(f.minPlayers)
      : `${f.minPlayers}–${fmtPlayerCount(f.maxPlayers)}`

export async function loadGames(): Promise<Game[]> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/games.json`, { cache: 'no-cache' })
  if (!r.ok) throw new Error(`games.json: HTTP ${r.status}`)
  return r.json()
}

/** Event (or the whole collection), players and votes narrow the pool of games. */
export function filterGames(owned: Game[], f: Filters): Game[] {
  const any = anyPlayers(f)
  const max = f.maxPlayers >= PLAYERS_RANGE.max ? Infinity : f.maxPlayers // 8 = 8+
  return owned.filter(
    (g) =>
      g.v >= f.votes &&
      // the game's player range must overlap the requested range
      (any || (g.p0 != null && g.p1 != null && g.p0 <= max && g.p1 >= f.minPlayers)),
  )
}

/** Duration and complexity limits don't remove games — they mark what fits the night. */
export const fitsNight = (g: Game, f: Filters) =>
  !!g.t && g.t <= f.maxDuration && !!g.w && g.w <= f.maxComplexity && (!hasMinRating(f) || (g.r ?? 0) >= f.minRating)

export const hasMinRating = (f: Filters) => f.minRating > RATING_RANGE.min

export const fmtNum = (x: number, d = 1) =>
  x.toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtInt = (x: number) => x.toLocaleString('pt-PT')
export const fmtPlayers = (g: Game) => (g.p0 === g.p1 ? `${g.p0}` : `${g.p0}–${g.p1}`)
/** Duration classes of the histogram: 0–30 … 150–180, > 180 min. Shared with the selection panel. */
export const BIN = 30
export const N_BINS = 7
export const durationBin = (g: Game) => Math.min(N_BINS - 1, Math.ceil(g.t! / BIN) - 1)
export const binLabel = (i: number) => (i === N_BINS - 1 ? `> ${i * BIN}` : `${i * BIN}–${(i + 1) * BIN}`)
export const gameUrl = (g: Game) => `#jogo?id=${g.id}`
export const bggUrl = (g: Game) => `https://boardgamegeek.com/boardgame/${g.id}`
