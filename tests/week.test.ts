import { describe, expect, it } from 'vitest'
import { effectsOf, judge } from '../src/analysis/effect'
import type { Game } from '../src/model/game'
import { buildPlan, type Plan } from '../src/plan/plan'
import { doneMinutes, finish, mergePractice, NOTHING, toggle, type Practice, type Week } from '../src/plan/week'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 26).getTime()
const plan: Plan = buildPlan(5, 4, null)
const tactics = (day: number) => plan.days[day].find((s) => s.activity === 'tactics')!

describe('week', () => {
  it('starts with the first tick and ends without any', () => {
    const one = toggle(null, NOTHING, plan, 0, tactics(0), 100)
    expect(one.week).toMatchObject({ started: 100, done: ['0 tactics'] })
    expect(one.practice.skills).toEqual({ tacticalMistake: { since: 100, minutes: tactics(0).minutes } })
    const two = toggle(one.week, one.practice, plan, 1, tactics(1), 200)
    expect(two.practice.skills.tacticalMistake).toEqual({ since: 100, minutes: tactics(0).minutes + tactics(1).minutes })
    expect(doneMinutes(two.week!)).toBe(tactics(0).minutes + tactics(1).minutes)
    const back = toggle(two.week, two.practice, plan, 1, tactics(1), 300)
    expect(toggle(back.week, back.practice, plan, 0, tactics(0), 400)).toEqual({ week: null, practice: NOTHING })
  })

  it('keeps the plan of the first tick', () => {
    const first = toggle(null, NOTHING, plan, 0, tactics(0), 1)
    expect(toggle(first.week, first.practice, buildPlan(1, 1, null), 1, tactics(1), 2).week!.plan).toBe(plan)
  })

  it('remembers finished weeks', () => {
    const week: Week = toggle(null, NOTHING, plan, 0, tactics(0), 7).week!
    expect(finish(week, NOTHING).weeks).toEqual([{ started: 7, minutes: tactics(0).minutes, planned: 300 }])
  })

  it('joins two devices, and the same file twice changes nothing', () => {
    const a: Practice = { skills: { hungPiece: { since: 10, minutes: 30 } }, weeks: [{ started: 5, minutes: 1, planned: 2 }] }
    const b: Practice = { skills: { hungPiece: { since: 4, minutes: 20 }, endgame: { since: 1, minutes: 5 } }, weeks: [{ started: 3, minutes: 1, planned: 2 }] }
    const both = mergePractice(a, b)
    expect(both.skills).toEqual({ hungPiece: { since: 4, minutes: 30 }, endgame: { since: 1, minutes: 5 } })
    expect(both.weeks.map((w) => w.started)).toEqual([3, 5])
    expect(mergePractice(both, b)).toEqual(both)
  })
})

describe('judge', () => {
  it('needs a difference that is hardly chance', () => {
    const before = { ratio: 1.6, error: 0.1 }
    expect(judge(before, { ratio: 0.8, error: 0.15 })).toBe('better')
    expect(judge(before, { ratio: 1.3, error: 0.15 })).toBe('same')
    expect(judge(before, { ratio: 2.4, error: 0.15 })).toBe('worse')
    expect(judge(before, { ratio: 0.8, error: 0.6 })).toBe('unknown')
    expect(judge({ ratio: 1, error: 0.1 }, { ratio: 1.8, error: 0.15 }, true)).toBe('better')
  })
})

describe('effectsOf', () => {
  const MOVES = 'e4 e5 Qg4 Nf6 Nc3 a6 Qd1 Nc6 Nf3 d6 Be2 Be7 O-O O-O a3 h6 h3 Be6 d3 Qd7'.split(' ')
  let id = 0
  const games = (n: number, hanging: number, days: number): Game[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `g${id++}`, source: 'lichess', playedAt: NOW - days * DAY, color: 'white', opponent: 'Ben', score: 1, speed: 'rapid', myRating: 1500, moves: MOVES,
      evals: MOVES.map((_, ply) => ({ cp: i < hanging && ply === 4 ? -900 : 0 })), best: i < hanging ? { 5: 'f6g4' } : {},
    }))
  const since = { hungPiece: { since: NOW - 50 * DAY } }

  it('expects less than was measured, because part of it was bad luck', () => {
    const [effect] = effectsOf([...games(80, 40, 100), ...games(80, 4, 10)], NOW, null, since)
    expect(effect).toMatchObject({ games: 80, verdict: 'better', missing: 0 })
    const measured = effectsOf(games(80, 40, 10), NOW, null, since)[0].after.ratio!
    expect(effect.before!).toBeGreaterThan(1)
    expect(effect.before!).toBeLessThan(measured)
  })

  it('says how many games are missing, or that there is nothing to compare', () => {
    const [few] = effectsOf([...games(80, 20, 100), ...games(3, 0, 10)], NOW, null, since)
    expect(few.verdict).toBe('unknown')
    expect(few.missing).toBeGreaterThan(3)
    expect(effectsOf(games(3, 0, 10), NOW, null, since)[0]).toMatchObject({ before: null, missing: null })
    expect(effectsOf([], NOW, null, since)[0]).toMatchObject({ verdict: 'unknown', games: 0 })
  })
})
