import { useMemo, useState } from 'react'
import { CAPACITY, type EventProgram, type Game, type LudoEvent } from './data'

/**
 * Carlos's library: the games he owns (≤ CAPACITY) and the events he created from them.
 * Saved in this browser's localStorage. Until he changes anything, a starter library is
 * derived from the dataset so the charts aren't empty on first open.
 */
export interface Library {
  owned: number[]
  events: LudoEvent[]
}

const KEY = 'ludoteca:library:v1'

function loadSaved(): Library | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Library) : null
  } catch {
    return null
  }
}

function save(lib: Library) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib))
  } catch {
    // private mode / storage full: the change still applies for this session
  }
}

const STARTER_EVENTS = [
  { name: 'Halloween', categories: ['Horror', 'Zombies'] },
  { name: 'Queima das Fitas', categories: ['Party Game'] },
  { name: 'Dia da Criança', categories: ["Children's Game"] },
]

/** Most-rated games, plus a few per starter theme so each starter event has something in it. */
function starterLibrary(games: Game[]): Library {
  const byVotes = [...games].sort((a, b) => b.v - a.v)
  const owned = new Set(byVotes.slice(0, 180).map((g) => g.id))
  for (const ev of STARTER_EVENTS)
    byVotes
      .filter((g) => g.c.some((c) => ev.categories.includes(c)))
      .slice(0, 12)
      .forEach((g) => owned.add(g.id))
  const ownedGames = byVotes.filter((g) => owned.has(g.id))
  return {
    owned: [...owned].slice(0, CAPACITY),
    events: STARTER_EVENTS.map((ev, i) => ({
      id: `starter-${i}`,
      name: ev.name,
      gameIds: ownedGames.filter((g) => g.c.some((c) => ev.categories.includes(c))).map((g) => g.id),
    })),
  }
}

const newId = () => `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

export function useLibrary(games: Game[] | null) {
  const [saved, setSaved] = useState<Library | null>(loadSaved)
  const starter = useMemo(() => (games && !saved ? starterLibrary(games) : null), [games, saved])
  const lib = saved ?? starter

  const byId = useMemo(() => new Map((games ?? []).map((g) => [g.id, g])), [games])
  const owned = useMemo(
    () => (lib ? lib.owned.map((id) => byId.get(id)).filter((g): g is Game => !!g) : []),
    [lib, byId],
  )

  const update = (fn: (l: Library) => Library) => {
    if (!lib) return
    const next = fn(lib)
    save(next)
    setSaved(next)
  }

  return {
    ready: !!lib,
    owned,
    ownedIds: useMemo(() => new Set(lib?.owned ?? []), [lib]),
    events: lib?.events ?? [],

    addGame: (id: number) =>
      update((l) => (l.owned.includes(id) || l.owned.length >= CAPACITY ? l : { ...l, owned: [...l.owned, id] })),
    /** Removing a game from the shelf also takes it out of every event. */
    removeGame: (id: number) =>
      update((l) => ({
        owned: l.owned.filter((x) => x !== id),
        events: l.events.map((e) => ({
          ...e,
          gameIds: e.gameIds.filter((x) => x !== id),
          program: e.program && {
            ...e.program,
            tables: e.program.tables.map((table) => ({ ...table, gameIds: table.gameIds.filter((x) => x !== id) })),
          },
        })),
      })),

    createEvent: (name: string) => {
      const ev = { id: newId(), name, gameIds: [] }
      update((l) => ({ ...l, events: [...l.events, ev] }))
      return ev.id
    },
    renameEvent: (id: string, name: string) =>
      update((l) => ({ ...l, events: l.events.map((e) => (e.id === id ? { ...e, name } : e)) })),
    deleteEvent: (id: string) => update((l) => ({ ...l, events: l.events.filter((e) => e.id !== id) })),
    /** Only collection games can be added to an event. */
    setEventGames: (id: string, gameIds: number[]) =>
      update((l) => {
        const own = new Set(l.owned)
        return { ...l, events: l.events.map((e) => (e.id === id ? { ...e, gameIds: gameIds.filter((g) => own.has(g)) } : e)) }
      }),
    setProgram: (id: string, program: EventProgram) =>
      update((l) => ({ ...l, events: l.events.map((e) => e.id === id ? { ...e, program } : e) })),
    resetToStarter: () => {
      try {
        localStorage.removeItem(KEY)
      } catch {
        /* ignore */
      }
      setSaved(null)
    },
  }
}

export type LibraryApi = ReturnType<typeof useLibrary>
