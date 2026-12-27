// How much a game counts: a base weight for where it was played, halved every six months.

import type { Game } from './game'

export const HALF_LIFE_DAYS = 182.625
/** Games without a date are treated as one year old, so they never pass for current form */
export const UNDATED_AGE_DAYS = 365.25

const DAY = 86_400_000

export function baseWeight(game: Pick<Game, 'source' | 'speed'>): number {
  if (game.source === 'otb') return 3
  switch (game.speed) {
    case 'blitz':
    // Opening books are allowed in correspondence chess, so it says less about the player
    case 'correspondence':
      return 0.5
    case 'bullet':
      return 0.25
    default:
      return 1
  }
}

export function ageFactor(playedAt: number | null, now: number): number {
  const days = playedAt === null ? UNDATED_AGE_DAYS : Math.max(0, (now - playedAt) / DAY)
  return 0.5 ** (days / HALF_LIFE_DAYS)
}

export function gameWeight(game: Game, now: number): number {
  return baseWeight(game) * ageFactor(game.playedAt, now)
}

/** The minimum share of over-the-board games comes closer and closer to this ... */
export const OTB_LIMIT = 0.8
/** ... and has reached half of it with this many games of today. Older games count as parts of one. */
export const OTB_HALF_COUNT = 12

/**
 * Minimum share for over-the-board games. It grows slowly with their number, so that a single tournament
 * does not decide the result, and shrinks with age, so that old form does not either.
 * Games of today: 7 give 29%, 20 give 50%, 37 give 60%.
 */
export function otbMinShare(games: Game[], now: number): number {
  const fresh = games.reduce((sum, g) => sum + (g.source === 'otb' ? ageFactor(g.playedAt, now) : 0), 0)
  return (OTB_LIMIT * fresh) / (fresh + OTB_HALF_COUNT)
}

/** Weights of all games by id. Over-the-board games are raised together if they fall below their minimum share. */
export function weighGames(games: Game[], now: number): Map<string, number> {
  const weights = new Map(games.map((g) => [g.id, gameWeight(g, now)]))
  const sum = (otb: boolean) => games.reduce((s, g) => s + ((g.source === 'otb') === otb ? weights.get(g.id)! : 0), 0)
  const otb = sum(true)
  const online = sum(false)
  const share = otbMinShare(games, now)
  if (otb > 0 && otb / (otb + online) < share) {
    const factor = (share * online) / ((1 - share) * otb)
    for (const g of games) if (g.source === 'otb') weights.set(g.id, weights.get(g.id)! * factor)
  }
  return weights
}
