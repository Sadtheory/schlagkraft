// Whether a practised skill got better, measured in games that were played afterwards.

import type { Game } from '../model/game'
import { baseWeight } from '../model/weights'
import { compare, MAX_ERROR, rowsOf, type Comparison } from './profile'
import { forecastFor, median } from './reference'
import { MORE_IS_BETTER, type Skill } from './skills'

export interface Effect {
  skill: Skill
  /** what was to be expected without any practice, null without earlier games */
  before: number | null
  after: Comparison
  games: number
  verdict: 'better' | 'worse' | 'same' | 'unknown'
  /** roughly this many more games are needed, null if nobody can tell */
  missing: number | null
}

/** Older games say little about the level at the start */
const BEFORE_DAYS = 365
const DAY = 86_400_000
/** Only a few practised skills are tested, so the usual two are enough */
const MIN_SIGMA = 2

/**
 * A weakness is chosen because its number was high, and part of that was bad luck. Later games look better
 * even without practice. So they are compared with the forecast from the earlier games and not with their number.
 */
export function judge(before: { ratio: number; error: number }, after: Comparison, moreIsBetter = false): 'better' | 'worse' | 'same' | 'unknown' {
  if (after.ratio === null || after.error > MAX_ERROR) return 'unknown'
  const change = after.ratio - before.ratio
  const sigma = Math.sqrt(after.error ** 2 * Math.max(before.ratio, 0.5) + before.error ** 2)
  if (Math.abs(change) < MIN_SIGMA * sigma) return 'same'
  return change < 0 !== moreIsBetter ? 'better' : 'worse'
}

export function effectsOf(all: Game[], now: number, ownRating: number | null, practised: Partial<Record<Skill, { since: number }>>): Effect[] {
  const rows = rowsOf(all, now, ownRating).rows.filter((r) => r.game.playedAt !== null).map((r) => ({ ...r, weight: baseWeight(r.game) }))
  return (Object.entries(practised) as [Skill, { since: number }][]).map(([skill, { since }]): Effect => {
    const earlier = rows.filter((r) => r.game.playedAt! < since && r.game.playedAt! >= since - BEFORE_DAYS * DAY)
    const later = rows.filter((r) => r.game.playedAt! >= since)
    // One fixed rating for both, otherwise a rising rating would hide the progress
    const today = later.length || earlier.length ? median((later.length ? later : earlier).map((r) => r.rating)) : 0
    const start = compare(earlier, skill, today)
    const after = compare(later, skill, today)
    const forecast = forecastFor(skill, start)
    const verdict = forecast ? judge(forecast, after, MORE_IS_BETTER.has(skill)) : 'unknown'
    const needed = start.ratio === null ? null : Math.ceil(earlier.length * (start.error / MAX_ERROR) ** 2)
    return { skill, before: forecast?.ratio ?? null, after, games: later.length, verdict, missing: verdict !== 'unknown' ? 0 : needed === null ? null : Math.max(1, needed - later.length) }
  })
}
