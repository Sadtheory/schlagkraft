// Which results are shown at once. Everything else is folded away.

import type { SkillResult } from '../analysis/profile'
import { parentOf, type Skill } from '../analysis/skills'

/** The skill itself and all areas below it, at any depth */
export function treeOf(skills: SkillResult[], root: Skill): SkillResult[] {
  const within = (skill: Skill): boolean => {
    const parent = parentOf(skill)
    return skill === root || (parent !== null && within(parent))
  }
  return skills.filter((s) => within(s.skill))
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
