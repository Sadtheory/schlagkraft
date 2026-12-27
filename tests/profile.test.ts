import { describe, expect, it } from 'vitest'
import { buildProfile, trendOf, verdictOf, type SkillResult } from '../src/analysis/profile'
import { afterRaise, beforeRaise, expectedRate, likelyRatio, oldRating, ownOffsets, toLichess } from '../src/analysis/reference'
import { SKILLS } from '../src/analysis/skills'
import type { Game } from '../src/model/game'

const NOW = new Date(2026, 11, 26).getTime()
const DAY = 86_400_000
const MOVES = 'e4 e5 Qg4 Nf6 Nc3 a6 Qd1 Nc6 Nf3 d6 Be2 Be7 O-O O-O a3 h6 h3 Be6 d3 Qd7'.split(' ')
let id = 0
/** A game of ten own moves, in which the queen hangs on move 3 or not */
const game = (hangs: boolean, over: Partial<Game> = {}): Game => ({
  id: `g${id++}`, source: 'lichess', playedAt: NOW - 10 * DAY, color: 'white', opponent: 'Ben', score: 1, speed: 'rapid', myRating: 1500,
  moves: MOVES, evals: MOVES.map((_, i) => ({ cp: hangs && i === 4 ? -900 : 0 })), best: hangs ? { 5: 'f6g4' } : {}, ...over,
})
const many = (n: number, hanging: number, over: Partial<Game> = {}) => Array.from({ length: n }, (_, i) => game(i < hanging, over))
const hung = (games: Game[], own: number | null = null): SkillResult => buildProfile(games, NOW, own).skills.find((s) => s.skill === 'hungPiece')!

describe('ownOffsets', () => {
  const rated = (source: Game['source'], myRating: number, n: number, over: Partial<Game> = {}) => many(n, 0, { source, myRating, speed: 'blitz', ...over })

  it('takes the difference of the own ratings, pulled towards the average', () => {
    // Ten games of each account are provisional, so 80 common ones count besides the 20 of the average
    expect(ownOffsets([...rated('lichess', 1700, 90), ...rated('chesscom', 1400, 90)])).toEqual({ offsets: { lichess: 0, chesscom: 280, otb: 300 }, common: 80 })
  })

  it('keeps the average without common games', () => {
    const average = { offsets: { lichess: 0, chesscom: 200, otb: 300 }, common: 0 }
    expect(ownOffsets(rated('lichess', 1700, 90))).toEqual(average)
    expect(ownOffsets([...rated('lichess', 1700, 90), ...rated('chesscom', 1400, 90, { speed: 'rapid' })])).toEqual(average)
    expect(ownOffsets([...rated('lichess', 1700, 90), ...rated('chesscom', 1400, 90, { playedAt: NOW - 400 * DAY })])).toEqual(average)
    // Nerves over the board are part of that rating
    expect(ownOffsets([...rated('lichess', 1700, 90), ...rated('otb', 1200, 90)])).toEqual(average)
  })

  it('does not follow unlikely differences', () => {
    expect(ownOffsets([...rated('lichess', 2200, 500), ...rated('chesscom', 1000, 500)]).offsets.chesscom).toBe(400)
  })
})

describe('reference', () => {
  it('expects fewer mistakes from stronger players and stays in its range', () => {
    expect(expectedRate('hungPiece', 'rapid', 1200)).toBeGreaterThan(expectedRate('hungPiece', 'rapid', 1800))
    for (const m of SKILLS) {
      expect(expectedRate(m, 'blitz', 400)).toBe(expectedRate(m, 'blitz', 800))
      expect(expectedRate(m, 'correspondence', 1500)).toBe(expectedRate(m, 'classical', 1500))
    }
  })

  it('expects fewer mistakes over the board, the fewer the stronger', () => {
    for (const rating of [1300, 1600, 2000]) expect(expectedRate('tacticalMistake', 'board', rating)).toBeLessThan(0.75 * expectedRate('tacticalMistake', 'classical', rating))
    expect(expectedRate('hungPiece', 'board', 1400)).toBeGreaterThan(expectedRate('hungPiece', 'board', 2200))
    // The same queen lost says more over the board
    const rated = { myRating: 1400 }
    expect(hung(many(60, 6, { ...rated, source: 'otb' })).ratio!).toBeGreaterThan(2 * hung(many(60, 6, { myRating: 1700, speed: 'classical' })).ratio!)
  })

  it('keeps what is proven online when some games over the board weigh a lot', () => {
    const online = many(200, 40)
    expect(hung(online).verdict).toBe('weakness')
    const with20 = (hanging: number) => hung([...online, ...many(20, hanging, { source: 'otb', myRating: 1500 })])
    expect(with20(1).verdict).toBe('weakness')
    // The games over the board point the other way
    const against = [...online, ...many(150, 0, { source: 'otb', myRating: 1500 })]
    expect(hung(against).verdict).not.toBe('weakness')
  })

  it('moves other ratings to the scale of Lichess', () => {
    expect([toLichess(1500, 'lichess'), toLichess(1500, 'chesscom'), toLichess(1500, 'otb')]).toEqual([1500, 1700, 1800])
  })
})

describe('verdictOf', () => {
  it('needs a clear and certain difference', () => {
    expect(verdictOf({ ratio: 2, error: 0.2 })).toBe('weakness')
    expect(verdictOf({ ratio: 0.4, error: 0.2 })).toBe('strength')
    expect(verdictOf({ ratio: 1.3, error: 0.2 })).toBe('unclear')
    // Strengths need a little less certainty
    expect([verdictOf({ ratio: 0.53, error: 0.2 }), verdictOf({ ratio: 1.47, error: 0.2 })]).toEqual(['strength', 'unclear'])
    expect(verdictOf({ ratio: 0.5, error: 0.3 })).toBe('unclear')
    expect(verdictOf({ ratio: 1.1, error: 0.01 })).toBe('typical')
    expect(verdictOf({ ratio: 3, error: 0.6 })).toBe('unknown')
    expect(verdictOf({ ratio: null, error: Infinity })).toBe('unknown')
    // Saving more lost games than others is good
    expect(verdictOf({ ratio: 2, error: 0.2 }, true)).toBe('strength')
  })
})

describe('trendOf', () => {
  it('compares two periods', () => {
    expect(trendOf({ ratio: 0.8, error: 0.1 }, { ratio: 1.6, error: 0.1 })).toBe('better')
    expect(trendOf({ ratio: 1.6, error: 0.1 }, { ratio: 0.8, error: 0.1 })).toBe('worse')
    expect(trendOf({ ratio: 1, error: 0.3 }, { ratio: 1.3, error: 0.3 })).toBe('same')
    expect(trendOf({ ratio: 1, error: 0.6 }, { ratio: 3, error: 0.1 })).toBe('unknown')
    expect(trendOf({ ratio: 1.6, error: 0.1 }, { ratio: 0.8, error: 0.1 }, true)).toBe('better')
  })
})

describe('buildProfile', () => {
  it('evaluates a part of the games on its own, with the scales of all', () => {
    const online = many(20, 8)
    const board = many(10, 0).map((g) => ({ ...g, id: `b${g.id}`, source: 'otb' as const, myRating: undefined }))
    const all = [...online, ...board]
    const part = buildProfile(all, NOW, null, null, (g) => g.source === 'otb')
    // Without own ratings the board games take the typical one of the others
    expect(part).toMatchObject({ games: 10, unrated: 10, mistakes: 0 })
    const rest = buildProfile(all, NOW, null, null, (g) => g.source !== 'otb')
    expect(rest).toMatchObject({ games: 20, unrated: 0 })
    expect(rest.mistakes).toBe(buildProfile(all, NOW, null).mistakes)
  })

  it('finds a weakness and a strength', () => {
    expect(hung(many(200, 80))).toMatchObject({ verdict: 'weakness', count: 80, missingGames: 0 })
    expect(hung(many(200, 0))).toMatchObject({ verdict: 'strength', ratio: 0 })
    // What can be expected later lies between the measured number and that of everybody
    const often = hung(many(200, 80))
    expect(often.likely).toBeGreaterThan(1)
    expect(often.likely).toBeLessThan(often.ratio!)
    expect(likelyRatio(2, 0.4, 0.2)).toBeCloseTo(1.2)
    expect(likelyRatio(2, 0.1, 0.2)).toBeGreaterThan(likelyRatio(2, 0.4, 0.2))
  })

  it('gives the share of the games with at least one case, on the same side as the ratio', () => {
    for (const hanging of [10, 40, 80, 190]) {
      const { rate, ratio } = hung(many(200, hanging))
      expect(rate).toMatchObject({ per: 'game' })
      expect(rate!.own).toBeCloseTo(hanging / 200)
      expect(Math.sign(rate!.own - rate!.typical)).toBe(Math.sign(ratio! - 1))
      expect(rate!.typical).toBeLessThanOrEqual(1)
    }
    expect(hung(many(200, 0)).rate).toMatchObject({ own: 0, typical: expect.closeTo(0.1, 0) })
  })

  it('adds up all mistakes by kind and by phase', () => {
    const { totals, mistakes } = buildProfile(many(20, 8), NOW, null)
    const sum = (o: object) => Object.values(o).reduce((a: number, b: number) => a + b, 0)
    expect([mistakes, sum(totals.kinds), sum(totals.phases), totals.kinds.tactical, totals.phases.opening]).toEqual([8, 8, 8, 8, 8])
  })

  it('says how many games are missing instead of guessing', () => {
    const few = hung(many(5, 3))
    expect(few.verdict).toBe('unknown')
    expect(few.missingGames).toBeGreaterThan(5)
  })

  it('shows progress against the time before, by month', () => {
    const m = hung([...many(100, 60, { playedAt: NOW - 200 * DAY }), ...many(100, 10)])
    expect(m.trend).toBe('better')
    expect(m.months).toHaveLength(2)
    expect(m.months[0].ratio).toBeGreaterThan(m.months[1].ratio!)
  })

  it('keeps progress visible when the rating rises with it', () => {
    const before = many(100, 50, { playedAt: NOW - 200 * DAY, myRating: 1000 })
    expect(hung([...before, ...many(100, 20, { myRating: 1700 })]).trend).toBe('better')
  })

  it('gives over-the-board games their higher weight', () => {
    const online = many(100, 0)
    const board = many(20, 20, { source: 'otb', speed: 'unknown' })
    expect(hung([...online, ...board]).ratio).toBeGreaterThan(hung([...online, ...many(20, 20)]).ratio!)
  })

  it('needs a rating, either from other games or typed in', () => {
    const games = many(50, 20, { source: 'otb', myRating: undefined })
    expect(buildProfile(games, NOW, null)).toMatchObject({ games: 0, unrated: 50 })
    expect(buildProfile(games, NOW, 1500)).toMatchObject({ games: 50, unrated: 50 })
    expect(buildProfile([...games, game(false)], NOW, null).games).toBe(51)
  })

  it('leaves games without a date out of the trend and lists the latest examples first', () => {
    const m = hung([...many(3, 3, { playedAt: null }), ...many(2, 2, { opponent: 'New' }), ...many(4, 4, { playedAt: NOW - 90 * DAY })])
    expect(m.examples).toHaveLength(5)
    expect(m.examples[0].game.opponent).toBe('New')
    expect(m.months.reduce((s, p) => s + p.games, 0)).toBeLessThanOrEqual(6)
  })

  it('ignores games that are not analysed', () => {
    expect(buildProfile([game(true, { evals: undefined })], NOW, null)).toMatchObject({ games: 0, unrated: 0, mistakes: 0 })
  })
})

describe('board rating', () => {
  const board = (games: Game[], own: number | null = null) => buildProfile(games, NOW, own).board
  const online = many(20, 0, { myRating: 1700 })

  it('prefers the typed in rating, then the latest tournament games, then the online rating', () => {
    const old = many(30, 0, { source: 'otb', myRating: 1300, playedAt: NOW - 2000 * DAY })
    const late = many(10, 0, { source: 'otb', myRating: 1560, playedAt: NOW - 1200 * DAY })
    expect(board([...online, ...old, ...late], 1600)).toEqual({ rating: 1600, from: 'own' })
    expect(board([...online, ...old, ...late])).toEqual({ rating: afterRaise(1560), from: 'games' })
    expect(board(online)).toEqual({ rating: 1656, from: 'online' })
    expect(board([])).toBeNull()
  })
})

describe('raised ratings', () => {
  it('follows the examples of the German federation, both ways and without a gap', () => {
    expect([1200, 1600, 2000, 2150].map((r) => Math.round(afterRaise(r)))).toEqual([1528, 1784, 2040, 2150])
    expect(afterRaise(900)).toBe(1300)
    expect(Math.round(afterRaise(1559))).toBe(1758)
    expect(Math.round(beforeRaise(1778))).toBe(1591)
    for (let old = 700; old < 2400; old += 10) {
      expect(beforeRaise(afterRaise(old))).toBeCloseTo(old, -0.5)
      expect(afterRaise(old + 10)).toBeGreaterThan(afterRaise(old))
    }
  })

  it('reads the rating of a game by its date', () => {
    const at = (year: number, month: number) => new Date(year, month - 1, 15).getTime()
    expect(oldRating(1550, at(2023, 5))).toBe(1550)
    expect(oldRating(1550, null)).toBe(1550)
    expect(oldRating(1784, at(2026, 9))).toBeCloseTo(1600)
    expect(oldRating(1784, at(2025, 3))).toBeCloseTo(1692)
    expect(oldRating(1300, at(2025, 3))).toBe(1300)
  })

  it('judges the same player the same before and after', () => {
    const games = (year: number, myRating: number) => many(30, 6, { source: 'otb', myRating, playedAt: new Date(year, 9, 1).getTime() })
    expect(hung(games(2026, 1784)).ratio).toBeCloseTo(hung(games(2023, 1600)).ratio!)
  })
})
