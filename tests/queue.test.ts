import { describe, expect, it, vi } from 'vitest'
import type { Analysis } from '../src/analysis/analyse'
import type { Engine } from '../src/engine/uci'
import type { Game } from '../src/model/game'
import { AnalysisQueue, workerCount, type QueueSetup } from '../src/state/analysis.svelte'

const DAY = 86_400_000
const MOVES = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6']
const game = (id: string, over: Partial<Game> = {}): Game => ({
  id, source: 'lichess', playedAt: Date.now(), color: 'white', opponent: id, score: 1, speed: 'rapid', moves: MOVES, ...over,
})

/** A queue over a plain list. Engines answer at once, or when `gate` opens. */
function setup(games: Game[], over: Partial<QueueSetup> = {}) {
  const world = {
    games,
    saved: [] as string[],
    engines: 0,
    stopped: 0,
    gate: Promise.resolve() as Promise<void>,
    evaluate: async (_moves: string[]) => {},
  }
  const startEngine = async (): Promise<Engine> => {
    world.engines++
    return {
      newGame: async () => {},
      evaluate: async (moves) => {
        await world.gate
        await world.evaluate(moves)
        return { eval: { cp: 0 }, best: null }
      },
      stop: () => void world.stopped++,
    }
  }
  const save = async (id: string, analysis: Analysis) => {
    world.saved.push(id)
    world.games = world.games.map((g) => (g.id === id ? { ...g, ...analysis } : g))
  }
  const queue = new AnalysisQueue({ games: () => world.games, save, startEngine, workers: 1, nodes: { quick: 1, full: 1 }, ...over })
  return { world, queue, finished: () => vi.waitFor(() => expect(queue.running).toBe(false)) }
}

function gate() {
  let open = () => {}
  const promise = new Promise<void>((r) => (open = r))
  return { promise, open }
}

describe('workerCount', () => {
  it('uses two thirds of the cores, at most 8, and at most 2 on phones', () => {
    expect([1, 2, 6, 12, 32].map((n) => workerCount(n, false))).toEqual([1, 1, 4, 8, 8])
    expect([2, 8].map((n) => workerCount(n, true))).toEqual([1, 2])
  })
})

describe('AnalysisQueue', () => {
  it('takes the most important games first and leaves analysed ones alone', async () => {
    const { world, queue, finished } = setup([
      game('blitz', { speed: 'blitz' }),
      game('done', { evals: [] }),
      game('old', { playedAt: Date.now() - 300 * DAY }),
      game('board', { source: 'otb' }),
      game('rapid'),
    ])
    queue.start()
    expect(queue.running).toBe(true)
    await finished()
    expect(world.saved).toEqual(['board', 'rapid', 'blitz', 'old'])
    expect(world.stopped).toBe(1)
    expect(queue.timeFor(8)).toBeGreaterThanOrEqual(0)
  })

  it('works on different games in parallel', async () => {
    const { world, queue, finished } = setup(['a', 'b', 'c', 'd', 'e'].map((id) => game(id)), { workers: 3 })
    queue.start()
    await finished()
    expect(world.engines).toBe(3)
    expect([...world.saved].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('pauses at once and continues later without losing a game', async () => {
    // Different moves, because the results of an opening are shared
    const { world, queue, finished } = setup([game('a'), game('b', { moves: ['d4', ...MOVES.slice(1)].slice(0, 2) })])
    const g = gate()
    world.evaluate = async () => {
      if (world.saved.length === 1) await g.promise
    }
    queue.start()
    await vi.waitFor(() => expect(world.saved).toEqual(['a']))
    queue.pause()
    expect(queue.running).toBe(false)
    // A quick restart must not collide with the worker that is still winding down
    queue.start()
    g.open()
    await finished()
    expect(world.saved).toEqual(['a', 'b'])
    expect(queue.skipped.size).toBe(0)
    expect(world.stopped).toBeGreaterThanOrEqual(world.engines)
  })

  it('drops a game that was removed and picks up imported ones', async () => {
    const { world, queue, finished } = setup([game('a')], { workers: 2 })
    const g = gate()
    world.gate = g.promise
    queue.start()
    world.games = [game('b'), game('c')]
    queue.refill()
    g.open()
    await finished()
    expect([...world.saved].sort()).toEqual(['b', 'c'])
    expect(world.engines).toBe(2)
  })

  it('drops a game that arrives with an analysis from Lichess', async () => {
    const { world, queue, finished } = setup([game('a')])
    const g = gate()
    world.gate = g.promise
    queue.start()
    world.games = [game('a', { evals: [{ cp: 5 }] })]
    g.open()
    await finished()
    expect(world.saved).toEqual([])
  })

  it('restarts a crashed engine and tries the game again', async () => {
    const { world, queue, finished } = setup([game('a'), game('b')])
    let crashes = 1
    world.evaluate = async () => {
      if (crashes-- > 0) throw new Error('crash')
    }
    queue.start()
    await finished()
    expect([...world.saved].sort()).toEqual(['a', 'b'])
    expect(world.engines).toBe(2)
    expect(queue.engineFailed).toBe(false)
  })

  it('leaves out a game that keeps failing until the next start', async () => {
    const { world, queue, finished } = setup([game('bad', { source: 'otb', moves: ['e4', 'Ke4'] }), game('good')])
    queue.start()
    await finished()
    expect(world.saved).toEqual(['good'])
    expect([...queue.skipped]).toEqual(['bad'])
    world.games = [game('bad')]
    queue.start()
    await finished()
    expect(world.saved).toEqual(['good', 'bad'])
  })

  it('gives up when the engine never starts, without blaming the games', async () => {
    const startEngine = vi.fn(async () => {
      throw new Error('blocked')
    })
    const { queue, finished } = setup([game('a'), game('b')], { startEngine, workers: 2 })
    queue.start()
    await finished()
    expect(queue.engineFailed).toBe(true)
    expect(queue.skipped.size).toBe(0)
    expect(startEngine.mock.calls.length).toBeLessThanOrEqual(7)
  })

  it('stops at once when there is nothing to do', () => {
    const { queue } = setup([game('a', { evals: [] })])
    queue.start()
    expect(queue.running).toBe(false)
  })
})
