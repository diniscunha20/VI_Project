import type { Game } from './data'

export type Requirement = { players: number; limit: number; recommended: boolean }

/** Can the group play it: in the box, or (with `recommended`) voted best/recommended at that size on BGG. */
export function matchesGroup(game: Game, players: number, recommended: boolean) {
  const inBox = game.p0 != null && game.p1 != null && game.p0 <= players && players <= game.p1
  const vote = game.exactPoll?.[players - 1] ?? game.b?.[Math.min(players, 8) - 1]
  // "recommended" is what the coverage matrix counts: a good game for that group, not merely one that seats it
  return recommended ? inBox && (vote ?? 0) > 0 : inBox
}

export function stockLink(players: number, limit: number, recommended: boolean) {
  return `#oportunidades?jogadores=${players}&minutos=${limit}&recomendados=${Number(recommended)}`
}

export function readRequirement(hash: string): Requirement | null {
  const query = new URLSearchParams(hash.split('?')[1])
  const players = Number(query.get('jogadores'))
  const limit = Number(query.get('minutos'))
  // any time limit up to a day (1440 = no limit), as the coverage matrix links them
  return Number.isInteger(players) && players > 0 && players <= 10 && Number.isInteger(limit) && limit > 0 && limit <= 1440
    ? { players, limit, recommended: query.get('recomendados') === '1' } : null
}

/** Wishes per owner on BGG: how many people want it for each one who has it. Removes the "famous game" effect. */
export const demandRatio = (g: Game) => (g.owners && g.wishlist ? g.wishlist / g.owners : null)
