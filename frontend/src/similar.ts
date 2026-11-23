import type { Game } from './data'

/** BGG ratings above which a game counts as established. */
const ESTABLISHED = 1000
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function tagSimilarity(tags: Set<string>, other: string[]) {
  const common = other.filter((tag) => tags.has(tag)).length
  return common / (tags.size + other.length - common || 1)
}

/** Most similar games: shared mechanics and categories weigh most, then duration, players and complexity. */
export function similarGames(game: Game, catalogue: Game[], n = 6) {
  const mechanics = new Set(game.mechanics)
  const categories = new Set(game.c)
  // editions and spin-offs ("Carcassonne: …", "Travel Carcassonne") aren't useful alternatives
  const family = norm(game.n.split(':')[0]).trim()
  const sameFamily = (other: Game) => family.length >= 4 && norm(other.n).includes(family)
  return catalogue
    .filter((other) => other.id !== game.id && !sameFamily(other))
    .map((other) => {
      const sharedMechanics = tagSimilarity(mechanics, other.mechanics ?? [])
      const sharedCategories = tagSimilarity(categories, other.c)
      const duration = game.t && other.t ? Math.min(game.t, other.t) / Math.max(game.t, other.t) : 0
      const weight = game.w && other.w ? 1 - Math.abs(game.w - other.w) / 4 : 0
      const players =
        game.p0 && game.p1 && other.p0 && other.p1
          ? Math.max(0, Math.min(game.p1, other.p1) - Math.max(game.p0, other.p0) + 1) /
            (Math.max(game.p1, other.p1) - Math.min(game.p0, other.p0) + 1)
          : 0
      const score = 4 * sharedMechanics + 3 * sharedCategories + duration + players + weight
      return { other, score }
    })
    .sort((a, b) => b.score - a.score || a.other.id - b.other.id)
    // established games (≥ 1000 BGG ratings) first: they're the realistic alternatives for the shelf
    .sort((a, b) => Number(b.other.v >= ESTABLISHED) - Number(a.other.v >= ESTABLISHED))
    .slice(0, n)
}

/** #comparar?id=REF: the reference game next to its most similar games. */
export const compareUrl = (ref: Game) => `#comparar?id=${ref.id}`
