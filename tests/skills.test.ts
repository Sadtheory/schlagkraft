import { describe, expect, it } from 'vitest'
import { loadOpenings, openingOf, openingResults, typicalChances } from '../src/analysis/openings'
import { observe } from '../src/analysis/skills'
import type { Eval, Game } from '../src/model/game'

const OPEN = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6 Qd2 Nbd7 a4 Rc8 a5 Qc7 h3 h6'.split(' ')
let id = 0
const game = (over: Partial<Game> & { at?: Record<number, Eval> } = {}): Game => {
  const { at, ...rest } = over
  const moves = rest.moves ?? OPEN
  return {
    id: `s${id++}`, source: 'lichess', playedAt: 0, color: 'white', opponent: 'Ben', score: 1, speed: 'rapid',
    moves, evals: moves.map((_, i) => at?.[i] ?? { cp: 0 }), ...rest,
  }
}
/** 600 seconds, five seconds per move unless stated otherwise */
const clocks = (left: Record<number, number> = {}) => OPEN.map((_, i) => left[i] ?? 600 - Math.floor(i / 2) * 5)

describe('phases', () => {
  it('assigns each mistake to the phase it was made in', () => {
    const seen = observe(game({ at: { 0: { cp: -300 }, 24: { cp: -300 } } }))
    expect(seen.opening.events.map((e) => e.ply)).toEqual([0])
    expect(seen.middlegame.events.map((e) => e.ply)).toEqual([24])
    expect(seen.opening.exposure + seen.middlegame.exposure).toBe(13)
    expect(seen.endgame.exposure).toBe(0)
  })
})

describe('time', () => {
  const control = { base: 600, increment: 0 }

  it('counts mistakes in time trouble', () => {
    const seen = observe(game({ control, clocks: clocks({ 22: 50, 24: 40 }), at: { 24: { cp: -300 } } }))
    expect(seen.timeTrouble).toMatchObject({ exposure: 13, events: [{ ply: 24 }] })
    expect(observe(game({ control, clocks: clocks(), at: { 24: { cp: -300 } } })).timeTrouble.events).toEqual([])
  })

  it('counts mistakes played at once with plenty of time, including the increment', () => {
    const at = { 24: { cp: -300 } }
    expect(observe(game({ control, clocks: clocks(), at })).hasty.events).toHaveLength(1)
    expect(observe(game({ control: { base: 600, increment: 10 }, clocks: clocks(), at })).hasty.events).toEqual([])
    expect(observe(game({ control, clocks: clocks({ 24: 500 }), at })).hasty.events).toEqual([])
    // Early moves come from memory
    expect(observe(game({ control, clocks: clocks(), at: { 4: { cp: -300 } } })).hasty.events).toEqual([])
  })

  it('says nothing without clocks', () => {
    const seen = observe(game({ at: { 24: { cp: -300 } } }))
    expect([seen.timeTrouble.exposure, seen.hasty.exposure]).toEqual([0, 0])
  })
})

describe('advantage', () => {
  it('counts won games that were not won, with the move that gave it away', () => {
    const at = { 19: { cp: 900 }, 20: { cp: 900 }, 21: { cp: 900 } }
    expect(observe(game({ at, score: 0.5 })).wastedWin).toMatchObject({ exposure: 1, events: [{ ply: 22 }] })
    expect(observe(game({ at, score: 1 })).wastedWin).toEqual({ exposure: 1, events: [] })
    expect(observe(game({ score: 0 })).wastedWin.exposure).toBe(0)
  })

  it('counts lost games that were saved', () => {
    const at = { 19: { cp: -900 } }
    expect(observe(game({ at, score: 0.5 })).savedGame).toMatchObject({ exposure: 1, events: [{ ply: 20 }] })
    expect(observe(game({ at, score: 0 })).savedGame).toEqual({ exposure: 1, events: [] })
  })
})

describe('openings', () => {
  it('knows what is usual in an opening, and falls back to the colour', () => {
    expect(typicalChances('Sicilian Defense', 'white')).toBeGreaterThan(40)
    expect(typicalChances('No such opening', 'white')).toBeGreaterThan(typicalChances('No such opening', 'black'))
  })

  it('recognises openings by position, also after a transposition', async () => {
    const book = await loadOpenings()
    expect(openingOf(game(), book)).toBe('Sicilian Defense')
    expect(openingOf(game({ moves: 'Nf3 c5 e4 d6 d4 cxd4 Nxd4 Nf6'.split(' ') }), book)).toBe('Sicilian Defense')
  })

  it('judges them by the position after ten moves', async () => {
    const book = await loadOpenings()
    const bad = Array.from({ length: 21 }, () => game({ at: { 19: { cp: -400 } }, score: 0 }))
    const usual = Array.from({ length: 20 }, () => game({ color: 'black', at: { 19: { cp: 15 } } }))
    const few = [game({ moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5'.split(' ') })]
    const results = openingResults([...bad, ...usual, ...few, game({ evals: undefined })], book, 0)
    expect(results.map((r) => [r.name, r.color, r.games, r.verdict])).toEqual([
      ['Sicilian Defense', 'white', 21, 'weakness'],
      ['Sicilian Defense', 'black', 20, 'typical'],
      ['French Defense', 'white', 1, 'unknown'],
    ])
    expect(results[0].score).toBe(0)
    expect(results[0].difference).toBeCloseTo(results[0].chances - typicalChances('Sicilian Defense', 'white'))
  })
})
