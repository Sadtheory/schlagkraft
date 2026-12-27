import { describe, expect, it } from 'vitest'
import { analyseGame } from '../src/analysis/analyse'
import { kindOf, lossOf, whiteChances } from '../src/analysis/judge'
import { phaseOf, reviewGame } from '../src/analysis/review'
import { parseScore, type Engine, type Evaluation } from '../src/engine/uci'
import type { Eval, Game } from '../src/model/game'

/** Answers from a list, one entry per position after a move */
function scripted(answers: Evaluation[]): Engine & { asked: string[][]; nodes: number[] } {
  const asked: string[][] = []
  const nodes: number[] = []
  return {
    asked,
    nodes,
    newGame: async () => {},
    evaluate: async (moves, n) => {
      asked.push([...moves])
      nodes.push(n)
      return answers[moves.length - 1] ?? { eval: { cp: 0 }, best: null }
    },
    stop: () => {},
  }
}
const never = () => false

describe('parseScore', () => {
  it('turns scores to the point of view of White', () => {
    expect(parseScore('info depth 9 score cp 31 nodes 5', true)).toEqual({ cp: 31 })
    expect(parseScore('info depth 9 score cp 31 nodes 5', false)).toEqual({ cp: -31 })
    expect(parseScore('info depth 9 score mate -2 nodes 5', false)).toEqual({ mate: 2 })
  })

  it('ignores bounds and other lines', () => {
    expect(parseScore('info depth 9 score cp 31 upperbound nodes 5', true)).toBeNull()
    expect(parseScore('info depth 9 score cp 31 lowerbound nodes 5', true)).toBeNull()
    expect(parseScore('info string hello', true)).toBeNull()
  })
})

describe('judge', () => {
  it('measures winning chances like Lichess', () => {
    expect(whiteChances({ cp: 0 })).toBe(50)
    expect(whiteChances({ cp: 100 })).toBeCloseTo(59.1, 1)
    expect(whiteChances({ mate: -3 })).toBe(whiteChances({ cp: -2000 }))
  })

  it('counts a loss for the side that moved, never below zero', () => {
    expect(lossOf({ cp: 0 }, { cp: -100 }, true)).toBeCloseTo(9.1, 1)
    expect(lossOf({ cp: 0 }, { cp: -100 }, false)).toBe(0)
    expect(lossOf({ cp: 0 }, { cp: 100 }, false)).toBeCloseTo(9.1, 1)
    expect(lossOf(null, { cp: 0 }, true)).toBeNull()
    expect(lossOf({ cp: 0 }, undefined, true)).toBeNull()
  })

  it('has limits at 5, 10 and 15 points', () => {
    expect([4.9, 5, 10, 15].map(kindOf)).toEqual([null, 'inaccuracy', 'mistake', 'blunder'])
  })
})

describe('analyseGame', () => {
  const NODES = { quick: 1000, full: 9000 }
  const game = (moves: string[], color: 'white' | 'black' = 'white') => ({ moves, color })
  const MISTAKE: Evaluation[] = [
    { eval: { cp: 20 }, best: 'e7e5' },
    { eval: { cp: 20 }, best: 'g1f3' },
    { eval: { cp: -300 }, best: 'b8c6' },
  ]

  it('evaluates every position and names the better move for a mistake', async () => {
    const engine = scripted(MISTAKE)
    const result = await analyseGame(engine, game(['e4', 'e5', 'Ke2']), NODES, never)
    // Backwards, then the positions around the mistake again
    expect(engine.asked).toEqual([['e2e4', 'e7e5', 'e1e2'], ['e2e4', 'e7e5'], ['e2e4'], ['e2e4', 'e7e5', 'e1e2'], ['e2e4', 'e7e5']])
    expect(engine.nodes).toEqual([1000, 1000, 1000, 9000, 9000])
    expect(result).toEqual({ evals: [{ cp: 20 }, { cp: 20 }, { cp: -300 }], best: { 2: 'g1f3' } })
  })

  it('looks closely only at moves of the player', async () => {
    const engine = scripted(MISTAKE)
    const result = await analyseGame(engine, game(['e4', 'e5', 'Ke2'], 'black'), NODES, never)
    expect(engine.asked).toHaveLength(3)
    expect(result!.best).toEqual({ 2: 'g1f3' })
  })

  it('shares openings between games', async () => {
    const engine = scripted([])
    const shared = new Map()
    await analyseGame(engine, game(['e4', 'e5', 'Nf3']), NODES, never, shared)
    await analyseGame(engine, game(['e4', 'e5', 'Nc3']), NODES, never, shared)
    expect(engine.asked.slice(3)).toEqual([['e2e4', 'e7e5', 'b1c3']])
  })

  it('knows checkmate without asking the engine', async () => {
    const engine = scripted([])
    const result = await analyseGame(engine, game(['f3', 'e5', 'g4', 'Qh4#'], 'black'), NODES, never)
    expect(engine.asked.filter((line) => line.length === 4)).toEqual([])
    expect(result!.evals[3]).toEqual({ mate: -1 })
  })

  it('passes promotions on in UCI', async () => {
    const engine = scripted([])
    await analyseGame(engine, game(['a4', 'b5', 'axb5', 'a6', 'bxa6', 'h6', 'a7', 'h5', 'axb8=Q']), NODES, never)
    expect(engine.asked[0].at(-1)).toBe('a7b8q')
  })

  it('stops when it is cancelled and rejects unreadable moves', async () => {
    let left = 2
    expect(await analyseGame(scripted([]), game(['e4', 'e5', 'Nf3']), NODES, () => left-- === 0)).toBeNull()
    await expect(analyseGame(scripted([]), game(['e4', 'Ke4']), NODES, never)).rejects.toThrow()
  })
})

describe('reviewGame', () => {
  const evals: Eval[] = [{ cp: 20 }, { cp: 300 }, { cp: 300 }, null, { cp: 0 }, { cp: 0 }]
  const game = (over: Partial<Game> = {}): Game => ({
    id: 'a', source: 'otb', playedAt: null, color: 'white', opponent: 'Ben', score: 1, speed: 'unknown',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], clocks: [90, 80, 70, null, 60, 50], evals, ...over,
  })

  it('returns only own moves with a known evaluation', () => {
    expect(reviewGame(game()).map((m) => m.ply)).toEqual([0, 2])
    const black = reviewGame(game({ color: 'black' }))
    expect(black.map((m) => [m.ply, m.kind, m.clock])).toEqual([[1, 'blunder', 80], [5, null, 50]])
    expect(black[0].chances).toBeCloseTo(100 - whiteChances({ cp: 20 }))
  })

  it('is empty without an analysis', () => {
    expect(reviewGame(game({ evals: undefined }))).toEqual([])
  })

  it('tells the phases apart', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(phaseOf(start, 0)).toBe('opening')
    expect(phaseOf(start, 30)).toBe('middlegame')
    expect(phaseOf('3rk3/pppppppp/8/8/8/8/PPPPPPPP/3RK3 w - - 0 1', 10)).toBe('endgame')
  })
})
