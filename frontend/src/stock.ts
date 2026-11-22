import type { Game } from './data'

export type Requirement = { players: number; limit: number; recommended: boolean }

export function matchesGroup(game: Game, players: number, recommended: boolean) {
  const inBox = game.p0 != null && game.p1 != null && game.p0 <= players && players <= game.p1
  const vote = game.exactPoll?.[players - 1] ?? (players < 8 ? game.b?.[players - 1] : null)
  return inBox || (recommended && (vote ?? 0) > 0)
}

export function stockLink(players: number, limit: number, recommended: boolean) {
  return `#oportunidades?jogadores=${players}&minutos=${limit}&recomendados=${Number(recommended)}`
}

export function readRequirement(hash: string): Requirement | null {
  const query = new URLSearchParams(hash.split('?')[1])
  const players = Number(query.get('jogadores'))
  const limit = Number(query.get('minutos'))
  return Number.isInteger(players) && players > 0 && players <= 10 && [30,45,60,90].includes(limit)
    ? { players, limit, recommended: query.get('recomendados') === '1' } : null
}
