import { useMemo, useState } from 'react'
import seed from './seed.json'
import { CAPACITY, durationLimit, eventDuration, eventFilters, type EventProgram, type Filters, type Game, type LudoEvent } from './data'

/**
 * Carlos's library: the games he owns (≤ CAPACITY) and the events he created from them.
 * Saved in this browser's localStorage. Until he changes anything, a starter library is
 * derived from the dataset so the charts aren't empty on first open.
 */
interface Library {
  owned: number[]
  events: LudoEvent[]
  /** which version of the seeded events this library has received */
  seed?: number
}

const KEY = 'ludoteca:library:v1'
const SEED_VERSION = 2

function loadSaved(): Library | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? withSeedEvents(JSON.parse(raw) as Library) : null
  } catch {
    return null
  }
}

/**
 * A library saved before the seeded events existed gets them once: its events are replaced by the seeded ones,
 * its collection is kept and gains the games those events use (while there's room on the shelf).
 */
function withSeedEvents(lib: Library): Library {
  if ((lib.seed ?? 0) >= SEED_VERSION) {
    return lib
  }
  const owned = [...lib.owned]
  const have = new Set(owned)
  const events = seed.events as LudoEvent[]
  for (const id of events.flatMap((e) => [...e.gameIds, ...(e.program?.tables.flatMap((t) => t.gameIds) ?? [])])) {
    if (!have.has(id) && owned.length < CAPACITY) {
    have.add(id)
    owned.push(id)
  }
    }
  const keep = (ids: number[]) => ids.filter((id) => have.has(id))
  const next: Library = {
    owned,
    events: events.map((ev) => ({
      ...ev,
      gameIds: keep(ev.gameIds),
      program: ev.program && { ...ev.program, tables: ev.program.tables.map((t) => ({ ...t, gameIds: keep(t.gameIds) })) },
    })),
    seed: SEED_VERSION,
  }
  save(next)
  return next
}

function save(lib: Library) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib))
  } catch {
    // private mode / storage full: the change still applies for this session
  }
}

/** Starter collection and three planned events (details, limits, games and program), generated once from the dataset. */
function starterLibrary(games: Game[]): Library {
  const known = new Set(games.map((g) => g.id))
  const owned = (seed.owned as number[]).filter((id) => known.has(id)).slice(0, CAPACITY)
  const own = new Set(owned)
  const keep = (ids: number[]) => ids.filter((id) => own.has(id))
  return {
    owned,
    events: (seed.events as LudoEvent[]).map((ev) => ({
      ...ev,
      gameIds: keep(ev.gameIds),
      program: ev.program && { ...ev.program, tables: ev.program.tables.map((t) => ({ ...t, gameIds: keep(t.gameIds) })) },
    })),
    seed: SEED_VERSION,
  }
}

/** What Carlos fills in when he creates an event. */
export type EventDetails = Pick<LudoEvent, 'name' | 'date' | 'start' | 'duration' | 'people'> & { age: number }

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
    if (!lib) {
      return
    }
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
        ...l,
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

    /** The event's length sets its first game-length limit; the youngest participant sets the age limit. */
    createEvent: ({ age, ...details }: EventDetails) => {
      const base: LudoEvent = { id: newId(), gameIds: [], ...details }
      const ev: LudoEvent = { ...base, filters: { ...eventFilters(base), age } }
      update((l) => ({ ...l, events: [...l.events, ev] }))
      return ev.id
    },
    /** Changing the length moves the game-length limit with it while it still matches the old length (or no longer fits). */
    updateEvent: (id: string, patch: Partial<Omit<LudoEvent, 'id' | 'gameIds' | 'program' | 'filters'>>) =>
      update((l) => ({
        ...l,
        events: l.events.map((e) => {
          if (e.id !== id) {
            return e
          }
          const next = { ...e, ...patch }
          if (patch.duration == null || patch.duration === eventDuration(e)) {
            return next
          }
          const f = eventFilters(e)
          const follow = f.maxDuration === durationLimit(eventDuration(e)) || f.maxDuration > durationLimit(patch.duration)
          return follow ? { ...next, filters: { ...f, maxDuration: durationLimit(patch.duration) } } : next
        }),
      })),
    setEventFilters: (id: string, filters: Filters) =>
      update((l) => ({ ...l, events: l.events.map((e) => (e.id === id ? { ...e, filters } : e)) })),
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
