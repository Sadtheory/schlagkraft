// The type of player: what somebody does better than others of the same rating. How they like to play is in style.ts.

import type { Comparison, SkillResult, Verdict } from './profile'
import { parentOf, type Skill } from './skills'

export const TYPES = ['opener', 'tactician', 'strategist', 'defender', 'endgamer', 'finisher', 'clock'] as const
export type StrengthType = (typeof TYPES)[number]
export type PlayerType = StrengthType | 'allrounder'

/** What each type is measured by. Inside a type no mistake counts twice. */
export const AREAS: Record<StrengthType, Skill[]> = {
  opener: ['opening'],
  tactician: ['missedMate', 'missedCapture', 'missedFork', 'allowedMate', 'hungPiece', 'allowedFork'],
  strategist: ['positionalMistake', 'badTrade', 'badPawnMove'],
  defender: ['defence'],
  endgamer: ['endgame'],
  finisher: ['wastedWin'],
  clock: ['timeTrouble', 'hasty'],
}

export interface AreaResult extends Comparison {
  type: StrengthType
  /** as in `SkillResult` */
  likely: number | null
  verdict: Verdict
}

/** By how much somebody is better at least, so that a large but uncertain difference does not win */
const certain = ({ ratio, error }: Comparison) => 1 - ratio! - error

/** At most the two best proven strengths name the type */
export function typeOf(areas: AreaResult[]): { type: PlayerType; second: PlayerType | null } {
  const strong = areas.filter((a) => a.verdict === 'strength').sort((a, b) => certain(b) - certain(a))
  return { type: strong[0]?.type ?? 'allrounder', second: strong[1]?.type ?? null }
}

/** The proven weakness that costs the most additional mistakes, null without one. Its parts are not named instead of it. */
export function weakSpotOf(skills: SkillResult[]): SkillResult | null {
  const weak = skills.filter((s) => s.verdict === 'weakness' && s.skill !== 'savedGame')
  const extra = (s: SkillResult) => s.count * (1 - 1 / s.likely!)
  const whole = weak.filter((s) => !weak.some((w) => w.skill === parentOf(s.skill)))
  return whole.length ? whole.reduce((a, b) => (extra(b) > extra(a) ? b : a)) : null
}
