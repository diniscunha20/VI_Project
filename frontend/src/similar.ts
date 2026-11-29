import type { Game } from './data'

/** BGG ratings above which a game counts as established. */
const ESTABLISHED = 1000
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function tagSimilarity(tags: Set<string>, other: string[]) {
  const common = other.filter((tag) => tags.has(tag)).length
  return common / (tags.size + other.length - common || 1)
}

/** Highest possible similarity score: 4 (mechanics) + 3 (categories) + 1 + 1 + 1. */
export const MAX_SIMILARITY = 10

export type SimilarityPart = { key: string; label: string; max: number; value: number; detail: string }

/**
 * The parts of the similarity score, each with its weight as `max`: shared mechanics (4) and categories (3) weigh
 * most, then how close the duration, player range and complexity are (1 each). They add up to `similarity`.
 */
export function similarityParts(game: Game, other: Game): SimilarityPart[] {
  const mechanics = new Set(game.mechanics)
  const categories = new Set(game.c)
  const sharedMech = (other.mechanics ?? []).filter((m) => mechanics.has(m))
  const sharedCat = other.c.filter((c) => categories.has(c))
  const duration = game.t && other.t ? Math.min(game.t, other.t) / Math.max(game.t, other.t) : 0
  const weight = game.w && other.w ? 1 - Math.abs(game.w - other.w) / 4 : 0
  const players =
    game.p0 && game.p1 && other.p0 && other.p1
      ? Math.max(0, Math.min(game.p1, other.p1) - Math.max(game.p0, other.p0) + 1) /
        (Math.max(game.p1, other.p1) - Math.min(game.p0, other.p0) + 1)
      : 0
  return [
    { key: 'mechanics', label: 'Mecânicas', max: 4, value: 4 * tagSimilarity(mechanics, other.mechanics ?? []), detail: sharedMech.join(', ') || 'nenhuma em comum' },
    { key: 'categories', label: 'Categorias', max: 3, value: 3 * tagSimilarity(categories, other.c), detail: sharedCat.join(', ') || 'nenhuma em comum' },
    { key: 'duration', label: 'Duração', max: 1, value: duration, detail: `${game.t ?? '—'} vs ${other.t ?? '—'} min` },
    { key: 'players', label: 'Jogadores', max: 1, value: players, detail: `${game.p0}–${game.p1} vs ${other.p0}–${other.p1}` },
    { key: 'weight', label: 'Complexidade', max: 1, value: weight, detail: `${game.w?.toFixed(1) ?? '—'} vs ${other.w?.toFixed(1) ?? '—'}` },
  ]
}

/** How alike two games are: the sum of `similarityParts` (0 – MAX_SIMILARITY). */
export function similarity(game: Game, other: Game) {
  return similarityParts(game, other).reduce((s, p) => s + p.value, 0)
}
/** Similarity as a 0–100 % for display. */
export const similarityPct = (game: Game, other: Game) => Math.round((100 * similarity(game, other)) / MAX_SIMILARITY)

/** Most similar games, without editions and spin-offs of the same title. */
export function similarGames(game: Game, catalogue: Game[], n = 6) {
  // editions and spin-offs ("Carcassonne: …", "Travel Carcassonne") aren't useful alternatives
  const family = norm(game.n.split(':')[0]).trim()
  const sameFamily = (other: Game) => family.length >= 4 && norm(other.n).includes(family)
  return catalogue
    .filter((other) => other.id !== game.id && !sameFamily(other))
    .map((other) => ({ other, score: similarity(game, other) }))
    .sort((a, b) => b.score - a.score || a.other.id - b.other.id)
    // established games (≥ 1000 BGG ratings) first: they're the realistic alternatives for the shelf
    .sort((a, b) => Number(b.other.v >= ESTABLISHED) - Number(a.other.v >= ESTABLISHED))
    .slice(0, n)
}

/** #comparar?id=REF: the reference game next to its most similar games; `com` fixes which games sit beside it. */
export const compareUrl = (ref: Game, withIds?: number[]) =>
  `#comparar?id=${ref.id}${withIds ? `&com=${withIds.join(',')}` : ''}`
