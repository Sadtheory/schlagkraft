// Topics for rounds with only one kind of mistake, chosen from the measured profile.

import type { SkillResult } from '../analysis/profile'
import { observationCache, parentOf, type Skill } from '../analysis/skills'
import type { Puzzle } from './puzzles'

/** Practised together. If every solution were "do not trade", there would be nothing to decide. */
const TOGETHER: Partial<Record<Skill, Skill[]>> = { badTrade: ['badTrade', 'missedTrade', 'midTradeMissed'] }

/** The kinds of trades have few cases each and need the same decision */
export function topicOf(skill: Skill): Skill {
  return parentOf(skill) === 'badTrade' || TOGETHER.badTrade!.includes(skill) ? 'badTrade' : skill
}

/** Every mistake of the middlegame is in at most one of these, so their numbers can be compared */
const COMPARABLE: Skill[] = ['midAllowed', 'midMissed', 'positionalMistake', 'badPawnMove', 'badTrade']

/** The most frequent kind of mistake by the weight of the games, null without any */
export function mostFrequent(skills: SkillResult[]): Skill | null {
  const kinds = skills.filter((s) => COMPARABLE.includes(s.skill) && s.count > 0)
  return kinds.length ? kinds.reduce((a, b) => (b.weighted > a.weighted ? b : a)).skill : null
}

/** With `games` only from these */
export function puzzlesAbout(puzzles: Puzzle[], topic: Skill, games: ReadonlySet<string> | null = null): Puzzle[] {
  const skills = TOGETHER[topic] ?? [topic]
  return puzzles.filter(({ game, error }) => {
    if (games && !games.has(game.id)) return false
    const seen = observationCache.get(game)
    return seen !== undefined && skills.some((s) => seen[s].events.some((e) => e.ply === error.ply))
  })
}
