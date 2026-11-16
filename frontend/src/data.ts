// Games exported from data/database.sqlite by scripts/export_games.py
export interface Game {
  id: number
  n: string // name
  y: number | null // year published
  p0: number | null // min players
  p1: number | null // max players
  t: number | null // playing time (min)
  w: number | null // complexity (BGG average weight, 1–5)
  r: number | null // BGG bayesian average rating
  v: number // number of ratings
  c: string[] // categories
}

export interface EventDef {
  id: string
  label: string
  categories: string[] | null // null = all games
}

export const EVENTS: EventDef[] = [
  { id: 'halloween', label: 'Halloween', categories: ['Horror', 'Zombies'] },
  { id: 'queima', label: 'Queima das Fitas', categories: ['Party Game'] },
  { id: 'crianca', label: 'Dia da Criança', categories: ["Children's Game"] },
  { id: 'todos', label: 'Todos os jogos', categories: null },
]

export interface PlayersOption {
  id: string
  label: string
  min: number
  max: number
}

export const PLAYERS: PlayersOption[] = [
  { id: 'any', label: 'Qualquer', min: 1, max: 99 },
  { id: '1', label: '1 (solo)', min: 1, max: 1 },
  { id: '2', label: '2', min: 2, max: 2 },
  { id: '2-4', label: '2–4', min: 2, max: 4 },
  { id: '4-8', label: '4–8', min: 4, max: 8 },
  { id: '8+', label: '8+', min: 8, max: 99 },
]

export const VOTES = [30, 100, 500, 1000, 5000]
export const DURATIONS = [30, 45, 60, 90, 120, 180]
export const COMPLEXITIES = [1.5, 2, 2.5, 3, 3.5, 4, 5]

export interface Filters {
  event: string
  players: string
  votes: number
  maxDuration: number
  maxComplexity: number
}

export const DEFAULT_FILTERS: Filters = {
  event: 'halloween',
  players: '4-8',
  votes: 30,
  maxDuration: 60,
  maxComplexity: 2.5,
}

let cache: Promise<Game[]> | null = null
export function loadGames(): Promise<Game[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/games.json`).then((r) => {
    if (!r.ok) throw new Error(`games.json: HTTP ${r.status}`)
    return r.json()
  })
  return cache
}

export function eventOf(f: Filters): EventDef {
  return EVENTS.find((e) => e.id === f.event) ?? EVENTS[0]
}

/** Event, players and votes narrow the pool of games. */
export function filterGames(games: Game[], f: Filters): Game[] {
  const ev = eventOf(f)
  const pl = PLAYERS.find((p) => p.id === f.players) ?? PLAYERS[0]
  return games.filter((g) => {
    if (g.v < f.votes) return false
    if (ev.categories && !g.c.some((c) => ev.categories!.includes(c))) return false
    if (pl.id !== 'any') {
      // the game's player range must overlap the requested range
      if (g.p0 == null || g.p1 == null) return false
      if (g.p0 > pl.max || g.p1 < pl.min) return false
    }
    return true
  })
}

/** Duration and complexity limits don't remove games — they mark what fits the night. */
export function fitsNight(g: Game, f: Filters): boolean {
  return g.t != null && g.t > 0 && g.t <= f.maxDuration && g.w != null && g.w > 0 && g.w <= f.maxComplexity
}

export const fmtNum = (x: number, d = 1) => x.toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d })

export const bggUrl = (g: Game) => `https://boardgamegeek.com/boardgame/${g.id}`
