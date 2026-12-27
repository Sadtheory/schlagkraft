// What separates the player from the next level. Unlike a weakness this always has an answer.

import type { Profile } from '../analysis/profile'
import { changeOver } from '../analysis/reference'
import type { Skill } from '../analysis/skills'
import type { Topic } from './material'

/** Points of the next level above the own rating, on Lichess */
export const STEP = 200
const MAX_LEVERS = 3

/** Every mistake of a game is in at most one of these, so their numbers can be compared */
const PARTS: Partial<Record<Skill, Topic | null>> = {
  opening: null,
  midMate: 'tactics', midMaterial: 'tactics', midFork: 'tactics', midPin: 'tactics', midDiscovered: 'tactics', midRecapture: 'tactics', midCheck: 'tactics', midCapture: 'tactics',
  positionalMistake: 'strategy', badPawnMove: 'strategy', badTrade: 'trades',
  endgame: 'endgame',
}

/** Players of the same rating differ by about this much. A measured ratio with a larger error is pulled towards 1. */
const SPREAD = 0.2

export interface Lever {
  skill: Skill
  /** what to read about it, null if there is no book for it */
  topic: Topic | null
  /** mistakes in ten games: the player, and players of the next level */
  own: number
  next: number
}

/**
 * Where the player makes the most mistakes more than players of the next level, the largest gap first.
 * Whoever is better than them everywhere still gets the most frequent mistake.
 */
export function leversOf(profile: Pick<Profile, 'games' | 'rating' | 'skills'> | null): Lever[] {
  if (!profile?.games || profile.rating === null) return []
  const levers = profile.skills.flatMap(({ skill, ratio, error, count }): Lever[] => {
    const topic = PARTS[skill]
    if (topic === undefined || !ratio || !count) return []
    const typical = (count / ratio / profile.games) * 10
    const certain = SPREAD ** 2 / (SPREAD ** 2 + error ** 2)
    return [{ skill, topic, own: typical * (1 + (ratio - 1) * certain), next: typical * changeOver(skill, profile.rating!, STEP) }]
  })
  const gap = (l: Lever) => l.own - l.next
  const behind = levers.filter((l) => gap(l) > 0).sort((a, b) => gap(b) - gap(a)).slice(0, MAX_LEVERS)
  return behind.length ? behind : levers.sort((a, b) => b.own - a.own).slice(0, 1)
}
