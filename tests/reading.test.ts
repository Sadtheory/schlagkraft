import { describe, expect, it } from 'vitest'
import type { Profile, SkillResult } from '../src/analysis/profile'
import { areaOf, type Skill } from '../src/analysis/skills'
import type { Topic } from '../src/plan/material'
import { buildPlan } from '../src/plan/plan'
import { mergeBooks, readingOf, type OwnBook } from '../src/plan/reading'

const book = (title: string, topic: Topic, over: Partial<OwnBook> = {}): OwnBook => ({ title, topic, page: 0, pages: null, planned: true, ...over })
const none = { ratio: null, error: Infinity }
const weakness = (name: Skill): SkillResult => ({
  rate: null, skill: name, area: areaOf(name), ratio: 2, likely: 2, error: 0.1, count: 5, weighted: 5, usual: 5, chances: 50, verdict: 'weakness', missingGames: 0, trend: 'unknown', recent: none, earlier: none, months: [], examples: [],
})
const profile = (...skills: Skill[]): Profile => ({ games: 50, unrated: 0, mistakes: 0, unnamed: 0, rating: 1500, board: null, skills: skills.map(weakness), openings: [] })
const all = [book('T', 'tactics'), book('S', 'strategy'), book('E', 'endgame'), book('O', 'openings')]

describe('own books in the plan', () => {
  it('keeps the exact time', () => {
    for (const hours of [0.5, 1, 2, 4, 7, 20]) {
      for (const days of [1, 2, 4, 7]) {
        const sessions = buildPlan(hours, days, profile('hungPiece', 'badTrade'), all).days.flat()
        expect(sessions.reduce((sum, s) => sum + s.minutes, 0)).toBe(Math.max(days * 10, hours * 60))
        for (const s of sessions) expect(s.minutes).toBeGreaterThanOrEqual(10)
      }
    }
  })

  it('uses each book where its topic fits', () => {
    const found = buildPlan(5, 4, profile('hungPiece'), all).days.flat().filter((s) => s.book).map((s) => [s.activity, s.book!.title].join())
    expect([...new Set(found)].sort()).toEqual(['endgame,E', 'openings,O', 'strategy,S', 'tactics,T'])
  })

  it('changes nothing without a book to read', () => {
    const p = profile('hungPiece')
    const idle = [book('A', 'strategy', { planned: false }), book('B', 'tactics', { page: 90, pages: 90 })]
    expect(buildPlan(5, 4, p, idle)).toEqual(buildPlan(5, 4, p))
  })

  it('lets a tactics book take turns with the puzzles for weaknesses', () => {
    const units = (p: Profile, days: number) => buildPlan(6, days, p, [book('T', 'tactics')]).days.flat().filter((s) => s.activity === 'tactics').map((s) => [s.book?.title, s.focus?.theme])
    expect(units(profile('hungPiece', 'missedFork'), 6)).toEqual([['T', undefined], [undefined, 'hangingPiece'], ['T', undefined], [undefined, 'fork'], ['T', undefined], [undefined, 'hangingPiece']])
    // A single unit has both, and mixed puzzles give way to the book
    expect(units(profile('hungPiece'), 1)).toEqual([['T', 'hangingPiece']])
    expect(units(profile(), 3)).toEqual([['T', undefined], ['T', undefined], ['T', undefined]])
  })

  it('takes turns between books about the same topic', () => {
    const sessions = buildPlan(6, 6, profile(), [book('A', 'tactics'), book('B', 'tactics')]).days.flat()
    expect(sessions.filter((s) => s.activity === 'tactics').map((s) => s.book!.title)).toEqual(['A', 'B', 'A', 'B', 'A', 'B'])
  })
})

describe('own books', () => {
  it('leaves out finished ones and those not planned', () => {
    const books = [book('A', 'tactics'), book('B', 'tactics', { planned: false }), book('C', 'tactics', { page: 10, pages: 10 }), book('D', 'endgame')]
    expect(readingOf(books, ['tactics']).map((b) => b.title)).toEqual(['A'])
  })

  it('joins two lists without losing pages', () => {
    const merged = mergeBooks([book('A', 'tactics', { page: 50, pages: 100 }), book('B', 'tactics', { page: 5, pages: 100 })], [book('a ', 'tactics', { page: 20 }), book('B', 'tactics', { page: 30 }), book('C', 'endgame')])
    expect(merged.map((b) => [b.title, b.page, b.pages])).toEqual([['A', 50, 100], ['B', 30, 100], ['C', 0, null]])
  })
})
