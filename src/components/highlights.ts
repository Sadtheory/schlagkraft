// Which results are shown at once. Everything else is folded away.

import type { SkillResult } from '../analysis/profile'
import { dispersionOf } from '../analysis/reference'
import { MORE_IS_BETTER, parentOf, type Skill } from '../analysis/skills'

/** The skill itself and all areas below it, at any depth */
export function treeOf(skills: SkillResult[], root: Skill): SkillResult[] {
  const within = (skill: Skill): boolean => {
    const parent = parentOf(skill)
    return skill === root || (parent !== null && within(parent))
  }
  return skills.filter((s) => within(s.skill))
}

/** Distance of the number of cases from the usual one in standard errors, positive if there are more */
export const excessOf = ({ skill, count, usual }: Pick<SkillResult, 'skill' | 'count' | 'usual'>) => (usual > 0 ? (count - usual) / Math.sqrt(dispersionOf(skill) * usual) : 0)

/** One or two cases of something rare are no tendency */
const MIN_CASES = 3

/** Where a result leans to that proves nothing, at least `sigma` standard errors. Recent games have to agree. */
export function leanOf(m: Pick<SkillResult, 'skill' | 'count' | 'usual' | 'ratio'>, sigma = 1): 'strength' | 'weakness' | null {
  const excess = excessOf(m)
  if (m.ratio === null || Math.abs(excess) < sigma || excess > 0 !== m.ratio > 1 || (excess > 0 && m.count < MIN_CASES)) return null
  return excess > 0 !== MORE_IS_BETTER.has(m.skill) ? 'weakness' : 'strength'
}

/** Distance from the typical value in standard errors */
const sigmas = (s: SkillResult) => (s.ratio === null || !(s.error > 0) ? 0 : Math.abs(s.ratio - 1) / s.error)

/** All proven strengths and weaknesses, or else the single most significant result. A large difference comes before a small one that is only certain. */
export function highlightsOf(skills: SkillResult[]): SkillResult[] {
  const proven = skills.filter((s) => s.verdict === 'weakness' || s.verdict === 'strength')
  if (proven.length || !skills.length) return proven
  const candidates = (['unclear', 'typical', 'unknown'] as const).map((v) => skills.filter((s) => s.verdict === v)).find((list) => list.length)!
  return [candidates.reduce((a, b) => (sigmas(b) > sigmas(a) ? b : a))]
}
