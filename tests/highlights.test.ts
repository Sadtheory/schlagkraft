import { describe, expect, it } from 'vitest'
import type { SkillResult, Verdict } from '../src/analysis/profile'
import { areaOf, type Skill } from '../src/analysis/skills'
import { highlightsOf, leanOf, treeOf } from '../src/components/highlights'

const none = { ratio: null, error: Infinity }
const skill = (name: Skill, verdict: Verdict, ratio: number | null = 1, error = 0.1): SkillResult => ({
  rate: null, skill: name, area: areaOf(name), ratio, likely: ratio, error, count: 5, weighted: 5, usual: 5, chances: 50, verdict, missingGames: 0, trend: 'unknown', recent: none, earlier: none, months: [], examples: [],
})
const names = (list: SkillResult[]) => list.map((s) => s.skill)

describe('leanOf', () => {
  const m = (count: number, usual: number, ratio = count / usual, name: Skill = 'endgame') => leanOf({ skill: name, count, usual, ratio })

  it('names a tendency long before it is proven', () => {
    expect([m(9, 4), m(1, 6), m(5, 4), m(0, 0.4), m(2, 0.2)]).toEqual(['weakness', 'strength', null, null, null])
    expect(m(9, 4, 2, 'savedGame')).toBe('strength')
  })

  it('says nothing if recent games point to the other side', () => {
    expect(m(9, 4, 0.8)).toBeNull()
  })
})

describe('highlightsOf', () => {
  it('shows every proven result and hides the rest', () => {
    const list = [skill('endgame', 'typical', 1.1), skill('rookEndgame', 'weakness', 1.5), skill('pawnEndgame', 'strength', 0.5), skill('bishopEndgame', 'unclear', 1.4)]
    expect(names(highlightsOf(list))).toEqual(['rookEndgame', 'pawnEndgame'])
  })

  it('shows the most significant result if nothing is proven', () => {
    // A certain but tiny difference is less interesting than a large one
    const list = [skill('endgame', 'typical', 1.1, 0.01), skill('pawnEndgame', 'unclear', 1.6, 0.4), skill('bishopEndgame', 'unclear', 1.5, 0.22), skill('knightEndgame', 'unknown', null, Infinity)]
    expect(names(highlightsOf(list))).toEqual(['bishopEndgame'])
    expect(names(highlightsOf([skill('endgame', 'typical', 1.02), skill('rookEndgame', 'typical', 0.85)]))).toEqual(['rookEndgame'])
  })

  it('always shows something, also without data', () => {
    expect(names(highlightsOf([skill('endgame', 'unknown', null, Infinity), skill('rookEndgame', 'unknown', 2, 0.9)]))).toHaveLength(1)
    expect(highlightsOf([])).toEqual([])
  })
})

describe('treeOf', () => {
  it('finds areas at any depth', () => {
    const list = [skill('middlegame', 'typical'), skill('badTrade', 'typical'), skill('knightForBishop', 'weakness'), skill('midSacrifice', 'typical'), skill('endgame', 'typical')]
    expect(names(treeOf(list, 'middlegame'))).toEqual(['middlegame', 'badTrade', 'knightForBishop', 'midSacrifice'])
  })
})
