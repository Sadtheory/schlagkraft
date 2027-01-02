import { describe, expect, it } from 'vitest'
import type { OpeningResult } from '../src/analysis/openings'
import type { Profile, SkillResult, Verdict } from '../src/analysis/profile'
import { areaOf, SKILLS, type Skill } from '../src/analysis/skills'
import { leversOf } from '../src/plan/level'
import { isIn, MATERIAL, materialFor, topicFor, type Topic } from '../src/plan/material'
import { buildPlan, focusesOf, hoursForGame } from '../src/plan/plan'

const none = { ratio: null, error: Infinity }
const skill = (name: Skill, ratio: number, verdict: Verdict = 'weakness'): SkillResult => ({
  rate: null, skill: name, area: areaOf(name), ratio, likely: ratio, error: 0.1, count: 5, weighted: 5, usual: 5, chances: 50, verdict, missingGames: 0, trend: 'unknown', recent: none, earlier: none, months: [], examples: [],
})
const profile = (skills: SkillResult[], rating: number | null = 1500, openings: OpeningResult[] = []): Profile => ({ games: 50, unrated: 0, mistakes: 0, unnamed: 0, rating, board: null, skills, openings })
const HOURS = [0.5, 1, 1.5, 2, 3, 4, 5, 7, 10, 20, 40]
const DAYS = [1, 2, 3, 4, 5, 6, 7]

describe('focusesOf', () => {
  it('takes only weaknesses, the largest first, and joins those with the same theme', () => {
    const found = focusesOf([skill('missedFork', 1.1), skill('hungPiece', 2), skill('allowedFork', 1.2), skill('missedMate', 0.5, 'strength'), skill('missedCapture', 1.1, 'typical')], 1500)
    expect(found).toEqual([
      { theme: 'hangingPiece', difficulty: 'easier', because: ['hungPiece'] },
      { theme: 'fork', difficulty: 'normal', because: ['allowedFork', 'missedFork'] },
    ])
  })

  it('chooses the length of the mates by rating', () => {
    expect([1000, 1500, 2000].map((r) => focusesOf([skill('missedMate', 2)], r)[0].theme)).toEqual(['mateIn1', 'mateIn2', 'mateIn3'])
  })
})

describe('buildPlan', () => {
  it('uses exactly the given time, evenly over the days, in units worth starting', () => {
    for (const hours of HOURS) {
      for (const days of DAYS) {
        const plan = buildPlan(hours, days, profile([skill('hungPiece', 2)]))
        const sums = plan.days.map((d) => d.reduce((s, x) => s + x.minutes, 0))
        expect(plan.days).toHaveLength(days)
        expect(sums.reduce((a, b) => a + b, 0)).toBe(Math.max(days * 10, hours * 60))
        expect(Math.max(...sums) - Math.min(...sums)).toBeLessThanOrEqual(5)
        for (const day of plan.days) {
          expect(new Set(day.map((s) => s.activity)).size).toBe(day.length)
          for (const s of day) expect(s.minutes).toBeGreaterThanOrEqual(10)
        }
      }
    }
  })

  it('contains every activity in a normal week', () => {
    const activities = new Set(buildPlan(5, 4, null).days.flat().map((s) => s.activity))
    expect([...activities].sort()).toEqual(['endgame', 'openings', 'play', 'review', 'tactics'])
  })

  it('stays close to the intended split', () => {
    const plan = buildPlan(10, 5, null)
    const share = (a: string) => plan.days.flat().filter((s) => s.activity === a).reduce((sum, s) => sum + s.minutes, 0) / 600
    expect(Math.abs(share('play') - 0.35)).toBeLessThan(0.12)
    expect(Math.abs(share('tactics') - 0.3)).toBeLessThan(0.08)
    expect(Math.abs(share('endgame') - 0.1)).toBeLessThan(0.06)
  })

  it('plans the longest game that fits, and none without time for one', () => {
    const clocks = (hours: number, days: number) => buildPlan(hours, days, null).days.flat().flatMap((s) => s.clock ?? [])
    expect(new Set(clocks(8, 4))).toEqual(new Set(['30+20']))
    expect(new Set(clocks(4, 4))).toEqual(new Set(['15+10']))
    expect(clocks(1, 4)).toEqual([])
  })

  it('knows from how many hours on there is a long game', () => {
    const plays = (hours: number, days: number) => buildPlan(hours, days, null).days.flat().some((s) => s.activity === 'play')
    for (const days of DAYS) {
      const hours = hoursForGame(0.5, 40, days, null)!
      expect(plays(hours, days)).toBe(true)
      for (let less = 0.5; less < hours; less += 0.5) expect(plays(less, days)).toBe(false)
    }
    // An hour on one day is more than 30 minutes, but too little next to everything else
    expect(hoursForGame(1, 40, 1, null)).toBe(1.5)
    expect(hoursForGame(0.5, 1, 7, null)).toBeNull()
  })

  it('mixes after two units on weaknesses', () => {
    const themes = (skills: SkillResult[]) => buildPlan(6, 6, profile(skills)).days.map((d) => d.find((s) => s.focus)!.focus!.theme)
    expect(themes([skill('hungPiece', 2), skill('missedFork', 1.5)])).toEqual(['hangingPiece', 'fork', 'mix', 'hangingPiece', 'fork', 'mix'])
    expect(themes([skill('hungPiece', 2)])).toEqual(['hangingPiece', 'hangingPiece', 'mix', 'hangingPiece', 'hangingPiece', 'mix'])
    expect(themes([])).toEqual(Array(6).fill('mix'))
  })

  it('gives weaknesses more time', () => {
    const tactics = (p: Profile | null) => buildPlan(10, 5, p).days.flat().filter((s) => s.activity === 'tactics').reduce((sum, s) => sum + s.minutes, 0)
    expect(tactics(profile([skill('hungPiece', 2), skill('missedFork', 2)]))).toBeGreaterThan(tactics(null))
  })
})

describe('other weaknesses', () => {
  const minutes = (p: Profile | null, activity: string) => buildPlan(20, 5, p).days.flat().filter((s) => s.activity === activity).reduce((sum, s) => sum + s.minutes, 0)
  const weakOpening: OpeningResult = { name: 'Sicilian Defense', color: 'black', games: 20, score: 0.3, chances: 30, difference: -14, verdict: 'weakness' }

  it('gives a weak endgame more time and its own puzzles', () => {
    const p = profile([skill('rookEndgame', 1.6)], 1200)
    expect(buildPlan(5, 4, p).endgame).toBe('rookEndgame')
    expect(minutes(p, 'endgame')).toBeGreaterThan(minutes(null, 'endgame'))
  })

  it('puts the weakest opening first', () => {
    const p = profile([], 1500, [{ ...weakOpening, name: 'French Defense', difference: -8 }, weakOpening, { ...weakOpening, name: 'Italian Game', verdict: 'typical' }])
    expect(buildPlan(5, 4, p).openings.map((o) => o.name)).toEqual(['Sicilian Defense', 'French Defense'])
    expect(minutes(p, 'openings')).toBeGreaterThan(minutes(null, 'openings'))
  })

  it('turns time and advantage into habits, not puzzles', () => {
    const plan = buildPlan(5, 4, profile([skill('timeTrouble', 2), skill('wastedWin', 1.5), skill('hasty', 0.5, 'strength')]))
    expect(plan.habits).toEqual(['timeTrouble', 'wastedWin'])
    expect(plan.focuses).toEqual([])
  })

  it('prefers the weak area to its phase', () => {
    const plan = buildPlan(5, 4, profile([skill('middlegame', 1.4), skill('badTrade', 1.8), skill('endgame', 1.4), skill('bishopEndgame', 1.7)]))
    expect(plan.habits).toEqual(['badTrade'])
    expect(plan.phases).toEqual(['bishopEndgame'])
    expect(plan.endgame).toBe('bishopEndgame')
  })

  it('trains the weak motif instead of all tactics', () => {
    expect(focusesOf([skill('tacticalMistake', 1.4), skill('midPin', 1.8), skill('midFork', 1.5)], 1500).map((f) => f.theme)).toEqual(['pin', 'fork'])
    expect(focusesOf([skill('tacticalMistake', 1.4)], 1500).map((f) => f.theme)).toEqual(['mix'])
  })

  it('drops a group at any depth above a weak part', () => {
    expect(focusesOf([skill('tacticalMistake', 1.4), skill('midCapture', 1.4), skill('midSacrifice', 1.8)], 1500).map((f) => f.theme)).toEqual(['sacrifice'])
  })

  it('practises trades with own mistakes instead of tactics puzzles, and names missed trades once', () => {
    expect(focusesOf([skill('midPawnTrade', 1.8), skill('midTradeMissed', 1.6)], 1500)).toEqual([])
    const plan = buildPlan(5, 4, profile([skill('badTrade', 1.5), skill('midPawnTrade', 1.8), skill('midTradeMissed', 1.6), skill('missedTrade', 1.7)]))
    expect(plan.habits).toEqual(['midPawnTrade', 'midTradeMissed'])
    expect(plan.days.flat().some((s) => s.topic === 'badTrade')).toBe(true)
  })

  it('gives advice for the kind of trade that fails', () => {
    expect(buildPlan(5, 4, profile([skill('badTrade', 1.8), skill('bishopForKnight', 1.6)])).habits).toEqual(['bishopForKnight'])
  })

  it('practises a weakness without Lichess puzzles with own mistakes, in turn with the most frequent one', () => {
    const p = profile([skill('badTrade', 1.7), skill('knightForBishop', 2.4), { ...skill('midAllowed', 1, 'typical'), count: 500, weighted: 500 }])
    const plan = buildPlan(5, 4, p)
    expect(plan.frequent).toBe('midAllowed')
    const time = (topic: Skill) => plan.days.flat().filter((s) => s.topic === topic).reduce((sum, s) => sum + s.minutes, 0)
    expect(time('midAllowed')).toBeGreaterThan(0)
    expect(time('badTrade')).toBeGreaterThan(time('midAllowed'))
    expect(minutes(p, 'own')).toBeGreaterThanOrEqual(0.1 * 1200)
  })

  it('keeps the exact time with own mistakes, and plans none without them', () => {
    const p = profile([skill('badTrade', 1.7), skill('hasty', 1.5), skill('hungPiece', 2)])
    for (const hours of HOURS) {
      for (const days of DAYS) {
        const sessions = buildPlan(hours, days, p).days.flat()
        expect(sessions.reduce((sum, s) => sum + s.minutes, 0)).toBe(Math.max(days * 10, hours * 60))
        expect(Math.min(...sessions.map((s) => s.minutes))).toBeGreaterThanOrEqual(10)
      }
    }
    expect(minutes(null, 'own')).toBe(0)
  })

  it('uses all endgames when Lichess has no puzzles for the material', () => {
    expect(buildPlan(5, 4, profile([skill('rookMinorEndgame', 1.7)])).endgame).toBe('endgame')
  })

  it('gives weak opening areas time for openings and names at most three habits', () => {
    const p = profile([skill('development', 2), skill('kingInCentre', 1.9), skill('badPawnMove', 1.8), skill('hasty', 1.5)])
    expect(minutes(p, 'openings')).toBeGreaterThan(minutes(null, 'openings'))
    expect(buildPlan(5, 4, p).habits).toEqual(['development', 'kingInCentre', 'badPawnMove'])
  })

  it('finds puzzles for attack and defence', () => {
    expect(focusesOf([skill('attack', 1.6), skill('defence', 1.4)], 1500).map((f) => f.theme)).toEqual(['kingsideAttack', 'defensiveMove'])
  })

  it('trains defence when few lost games are saved', () => {
    expect(focusesOf([skill('savedGame', 0.4)], 1500)).toEqual([{ theme: 'defensiveMove', difficulty: 'easier', because: ['savedGame'] }])
  })

  it('never takes more than 15% from playing, however many weaknesses there are', () => {
    const all = profile((['hungPiece', 'missedFork', 'endgame', 'pawnEndgame', 'opening', 'hasty', 'middlegame'] as Skill[]).map((s) => skill(s, 2)), 1500, [weakOpening])
    expect(minutes(all, 'play')).toBeGreaterThanOrEqual(0.15 * 1200)
  })
})

describe('material', () => {
  const titles = (rating: number, language: 'de' | 'en', first: Topic[] = []) => materialFor(rating, language, first).flatMap((s) => [s.best, ...s.others])

  it('has something for tactics and endgames in both languages at every level', () => {
    for (let rating = 1100; rating <= 2250; rating += 50) {
      for (const language of ['de', 'en'] as const) {
        const list = titles(rating, language)
        for (const topic of ['tactics', 'endgame'] as const) expect(list.some((m) => m.topics.includes(topic) && isIn(m, language)), `${rating} ${language} ${topic}`).toBe(true)
      }
    }
  })

  it('gives a club player no books for beginners', () => {
    for (const rating of [1730, 1750, 1790]) {
      const list = titles(rating, 'de').map((m) => m.title)
      expect(list).not.toContain('Lichess Practice')
      expect(list).not.toContain('Schach lernen, Stufe 3 Vorausdenken')
      expect(materialFor(rating, 'de').map((s) => s.best.title)).toEqual(['1001 Chess Exercises for Club Players', 'How to Reassess Your Chess', '100 Endgames You Must Know', 'Mastering Opening Strategy'])
    }
  })

  it('names the best title in any language, and next one in the chosen language', () => {
    for (let rating = 1660; rating < 2040; rating += 20) {
      for (const { topic, best, others } of materialFor(rating, 'de')) {
        // We know no German book about openings in general with strong reviews
        if (topic !== 'openings') expect(isIn(best, 'de') || isIn(others[0], 'de'), `${rating} ${topic}`).toBe(true)
      }
      expect(materialFor(rating, 'de').map((s) => s.best)).toEqual(materialFor(rating, 'en').map((s) => s.best))
    }
  })

  it('starts with the weak topic, has books about trades only then, and otherwise lists no title twice', () => {
    expect([topicFor('knightForBishop'), topicFor('badTrade'), topicFor('badLever'), topicFor('hasty'), topicFor('midFork'), topicFor('midPawnLost'), topicFor('rookEndgame')]).toEqual(['trades', 'trades', 'strategy', 'practice', 'tactics', 'tactics', 'endgame'])
    expect(topicFor('development')).toBe('openings')
    expect(materialFor(1500, 'de').find((s) => s.topic === 'openings')?.best.title).toBe('Discovering Chess Openings')
    expect(materialFor(1750, 'de').map((s) => s.topic)).toEqual(['tactics', 'strategy', 'endgame', 'openings'])
    expect(materialFor(1750, 'de', ['trades'])[0].topic).toBe('trades')
    const all = titles(1880, 'de')
    expect(new Set(all).size).toBe(all.length)
    expect(new Set(MATERIAL.map((m) => m.title)).size).toBe(MATERIAL.length)
    for (const m of MATERIAL) for (const r of m.reviews ?? []) expect(r.url).toMatch(/^https:/)
  })
})

describe('books about trades', () => {
  const trades = (rating: number) => materialFor(rating, 'de', ['trades', 'endgame'])[0]

  it('suggests at most three titles that several people recommend, also if one is the best of another topic', () => {
    const { best, others } = trades(1778)
    expect([best.title, others[0].title]).toEqual(['Chess Imbalances: A Grandmaster Guide', 'How to Reassess Your Chess'])
    // It stays the book about strategy as well
    expect(materialFor(1778, 'de', ['trades']).find((s) => s.topic === 'strategy')?.best.title).toBe('How to Reassess Your Chess')
    for (let rating = 900; rating <= 2400; rating += 50) {
      for (const { topic, best, others } of materialFor(rating, 'de', ['trades'])) {
        if (topic !== 'tactics') expect(others.length, `${rating} ${topic}`).toBeLessThanOrEqual(2)
        for (const m of [best, ...others]) expect(m.kind === 'course' || m.reviews!.length > 0, m.title).toBe(true)
        expect([best, ...others].map((m) => m.title)).not.toContain('Your Kingdom for My Horse: When to Exchange in Chess')
      }
    }
    // Too early for the grandmaster guide
    expect(trades(1650).best.title).toBe('The Chess Toolbox')
    expect(trades(1650).others[0].title).toBe('How to Reassess Your Chess')
  })

  it('has a title for every weakness at every level, and it nearly always fits exactly', () => {
    const missing = new Set<string>()
    for (const name of SKILLS) {
      for (let rating = 100; rating <= 3000; rating += 50) {
        const found = materialFor(rating, 'de', [topicFor(name)])[0]
        expect(found.topic, `${name} ${rating}`).toBe(topicFor(name))
        expect(found.best.topics).toContain(found.topic)
        if (found.near) missing.add(`${found.topic} ${found.near} ${rating}`)
      }
    }
    // Between beginners and masters nothing is only nearly right
    expect([...missing].filter((m) => Number(m.split(' ')[2]) >= 1300 && Number(m.split(' ')[2]) <= 2300)).toEqual([])
  })
})

describe('next level', () => {
  const typical = (name: Skill, count: number, ratio = 1): SkillResult => ({ ...skill(name, ratio, 'typical'), count })

  it('finds the largest gap to stronger players without any weakness', () => {
    const p = profile([typical('midMaterial', 40), typical('midPin', 2), typical('opening', 60), typical('badTrade', 10, 0.9)])
    const levers = leversOf(p)
    expect(levers.map((l) => l.skill)).toEqual(['opening', 'midMaterial', 'midPin'])
    for (const l of levers) expect(l.own).toBeGreaterThan(l.next)
    expect(levers[0].own).toBeCloseTo(12)
  })

  it('puts levers of the same topic together and leaves room for other topics', () => {
    const p = profile([typical('midMaterial', 60), typical('midCapture', 55), typical('midPin', 50), typical('midFork', 45), typical('badTrade', 5, 1.3), typical('endgame', 4)])
    const topics = leversOf(p).map((l) => l.topic)
    expect(topics.filter((name) => name === 'tactics')).toHaveLength(2)
    expect(topics.slice(0, 2)).toEqual(['tactics', 'tactics'])
    expect(new Set(topics)).toEqual(new Set(['tactics', 'trades', 'endgame']))
  })

  it('names the most frequent mistake to somebody who is ahead everywhere', () => {
    expect(leversOf(profile([typical('midMaterial', 10, 0.4), typical('opening', 20, 0.5)])).map((l) => l.skill)).toEqual(['opening'])
  })

  it('uses the likely number, and puts what is special before what is only frequent', () => {
    const own = (likely: number) => leversOf(profile([{ ...typical('badTrade', 16, 1.6), likely }]))[0].own
    expect(own(1.2) / own(1.6)).toBeCloseTo(0.75)
    expect(leversOf(profile([typical('opening', 60, 1), typical('midFork', 20, 1.5)])).map((l) => l.skill)).toEqual(['midFork', 'opening'])
  })

  it('counts groups and their parts only once, and stays silent without games', () => {
    expect(leversOf(profile([typical('middlegame', 100), typical('tacticalMistake', 60), typical('midAllowed', 30)]))).toEqual([])
    expect(leversOf(null)).toEqual([])
    expect(leversOf(profile([typical('opening', 60)], null))).toEqual([])
  })

  it('fills the plan as long as no weakness is certain', () => {
    const p = profile([typical('midMaterial', 40), typical('badTrade', 20, 1.2)])
    const plan = buildPlan(5, 4, p)
    expect(plan.aim).toBe('level')
    expect(plan.focuses.map((f) => f.theme)).toEqual(['hangingPiece'])
    expect(plan.habits).toEqual(['badTrade'])
    expect(buildPlan(5, 4, profile([...p.skills, skill('missedFork', 2)])).focuses.map((f) => f.theme)).toEqual(['fork'])
    expect(buildPlan(5, 4, null).aim).toBeNull()
  })
})
