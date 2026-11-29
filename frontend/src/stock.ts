import type { Game } from './data'

/** Wishes per owner on BGG: how many people want it for each one who has it. Removes the "famous game" effect. */
export const demandRatio = (g: Game) => (g.owners && g.wishlist ? g.wishlist / g.owners : null)
