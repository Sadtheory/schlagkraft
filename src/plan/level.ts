// What separates the player from the next level. Unlike a weakness this always has an answer.

import type { Profile } from '../analysis/profile'
import { changeOver } from '../analysis/reference'
import type { Skill } from '../analysis/skills'
import type { Topic } from './material'

/** Points of the next level above the own rating, on Lichess */
export const STEP = 200
const MAX_TOPICS = 3
/** Two kinds of the same topic are practised together, more would hide the other topics */
const MAX_PER_TOPIC = 2

/** Every mistake of a game is in at most one of these, so their numbers can be compared */
const PARTS: Partial<Record<Skill, Topic>> = {
  opening: 'openings',
  midMate: 'tactics', midMaterial: 'tactics', midFork: 'tactics', midPin: 'tactics', midDiscovered: 'tactics', midRecapture: 'tactics', midCheck: 'tactics', midCapture: 'tactics',
  positionalMistake: 'strategy', badPawnMove: 'strategy', badTrade: 'trades',
  endgame: 'endgame',
}

export interface Lever {
  skill: Skill
  /** what to read about it */
  topic: Topic
  /** mistakes in ten games: the player, and players of the next level */
  own: number
  next: number
  /** players of the same level */
  typical: number
}

/**
 * Where the player makes more mistakes than players of the next level. What happens often counts more, but only by
 * the root: otherwise the opening would be first for almost everybody. Tested with 83 players, this order
 * names a slightly larger gap in later games, and more often one that belongs to the player.
 * They come topic by topic, because one topic has the same advice and the same books.
 * Whoever is better than them everywhere still gets the most frequent mistake.
 */
export function leversOf(profile: Pick<Profile, 'games' | 'rating' | 'skills'> | null): Lever[] {
  if (!profile?.games || profile.rating === null) return []
  const levers = profile.skills.flatMap(({ skill, ratio, likely, count }): Lever[] => {
    const topic = PARTS[skill]
    if (topic === undefined || !ratio || !count) return []
    const typical = (count / ratio / profile.games) * 10
    return [{ skill, topic, own: typical * likely!, next: typical * changeOver(skill, profile.rating!, STEP), typical }]
  })
  const gap = (l: Lever) => (l.own - l.next) / Math.sqrt(l.typical)
  const sorted = levers.filter((l) => gap(l) > 0).sort((a, b) => gap(b) - gap(a))
  const topics = [...new Set(sorted.map((l) => l.topic))].slice(0, MAX_TOPICS)
  const behind = topics.flatMap((topic) => sorted.filter((l) => l.topic === topic).slice(0, MAX_PER_TOPIC))
  return behind.length ? behind : levers.sort((a, b) => b.own - a.own).slice(0, 1)
}
