import type { Game } from './data'

/** The reference: the categories' share among the most-voted BGG games, scaled to the size of the collection. */
export const REFERENCE_TOP = 1500
export const SHORT = 0.75 // below 75 % of the reference = the collection is short on it
const MIN_REFERENCE = 2 // categories that would hold fewer games than this aren't worth a row
export type CategoryRow = { name: string; owned: number; expected: number }

/** Per category: owned games vs the reference (its share of the most-voted BGG games × the collection size). */
export function categoryRows(games: Game[], owned: Game[]): CategoryRow[] {
  const top = [...games].sort((a, b) => b.v - a.v).slice(0, REFERENCE_TOP)
  const share = new Map<string, number>()
  for (const g of top) {
    for (const c of g.c) {
      share.set(c, (share.get(c) ?? 0) + 1 / top.length)
    }
  }
  const have = new Map<string, number>()
  for (const g of owned) {
    for (const c of g.c) {
      have.set(c, (have.get(c) ?? 0) + 1)
    }
  }
  return [...share]
    .map(([name, s]) => ({ name, owned: have.get(name) ?? 0, expected: s * owned.length }))
    .filter((r) => r.expected >= MIN_REFERENCE)
}
/** The category the collection is shortest on (largest gap to the reference). */
export const biggestGap = (rows: CategoryRow[]) =>
  [...rows].sort((a, b) => b.expected - b.owned - (a.expected - a.owned))[0]?.name ?? null

