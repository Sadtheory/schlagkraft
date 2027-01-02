import { describe, expect, it, vi } from 'vitest'
import { observe, type Skill } from '../src/analysis/skills'
import type { Engine } from '../src/engine/uci'
import type { Eval, Game } from '../src/model/game'
import { Training } from '../src/state/training.svelte'
import { answerTo, taskOf } from '../src/training/check'
import { afterAnswer, countsOf, GROUPS, groupOf, puzzlesOf, Round, type Progress, type Puzzle } from '../src/training/puzzles'
import { puzzlesAbout, topicOf } from '../src/training/topics'

const DAY = 86_400_000
const NOW = new Date(2026, 5, 15, 18).getTime()
/** White loses the queen on move 3 */
const MOVES = ['e4', 'e5', 'Qg4', 'Nf6', 'Nc3', 'Nxg4', 'Be2', 'd5']
const evals: Eval[] = [0, 0, 0, 0, -900, -900, -900, -900].map((cp) => ({ cp }))
const game = (over: Partial<Game> = {}): Game => ({
  id: 'g', source: 'lichess', playedAt: NOW, color: 'white', opponent: 'x', score: 0, speed: 'rapid', moves: MOVES, evals, best: { 4: 'g4d1' }, ...over,
})
const puzzle = (id: string, group: Puzzle['group'], loss = 20): Puzzle => ({ ...puzzlesOf([game()])[0], id, group, loss })
const many = (n: number, group: Puzzle['group']) => Array.from({ length: n }, (_, i) => puzzle(`${group}${i}`, group))

describe('puzzlesOf', () => {
  it('makes a puzzle of each mistake', () => {
    const [p, ...rest] = puzzlesOf([game()])
    expect(rest).toEqual([])
    expect(p).toMatchObject({ id: 'e4 e5 Qg4 Nf6', group: 'rapid', error: { ply: 4, played: 'Nc3' } })
    expect(p.loss).toBeGreaterThan(40)
  })

  it('leaves out mistakes in blitz with less than ten seconds, measured before the move', () => {
    const clocks = (before: number) => [180, 180, before, 180, 1, 180, 1, 180]
    expect(puzzlesOf([game({ speed: 'blitz', clocks: clocks(9) })])).toEqual([])
    expect(puzzlesOf([game({ speed: 'blitz', clocks: clocks(10) })])).toHaveLength(1)
    expect(puzzlesOf([game({ speed: 'blitz' })])).toHaveLength(1)
    expect(puzzlesOf([game({ speed: 'rapid', clocks: clocks(9) })])).toHaveLength(1)
  })

  it('keeps one puzzle per position, from the most important game', () => {
    const list = puzzlesOf([game({ speed: 'blitz' }), game({ source: 'otb', speed: 'unknown' }), game()])
    expect(list.map((p) => p.group)).toEqual(['board'])
  })

  it('knows where a game was played', () => {
    expect([groupOf({ source: 'otb', speed: 'rapid' }), groupOf({ source: 'chesscom', speed: 'classical' }), groupOf({ source: 'lichess', speed: 'correspondence' })]).toEqual(['board', 'classical', 'other'])
  })
})

describe('Round', () => {
  const take = (round: Round, n = round.size) => Array.from({ length: n }, (_, i) => round.take(i)!)
  const count = (list: Puzzle[]) => GROUPS.map((g) => list.filter((p) => p.group === g).length)

  it('takes most puzzles from the board, then classical, rapid and the rest', () => {
    const round = new Round(GROUPS.flatMap((g) => many(50, g)), new Map(), NOW)
    expect(round.size).toBe(10)
    const list = take(round)
    expect(count(list)).toEqual([4, 3, 2, 1])
    expect(new Set(list).size).toBe(10)
  })

  it('fills up if a group is missing or short', () => {
    expect(count(take(new Round([...many(2, 'board'), ...many(50, 'other')], new Map(), NOW)))).toEqual([2, 0, 0, 8])
    const short = new Round(many(3, 'rapid'), new Map(), NOW)
    expect(short.size).toBe(3)
    expect(take(short, 4)[3]).toBeNull()
  })

  it('starts with repetitions and leaves out what is not due or dropped', () => {
    const progress = new Map<string, Progress>([
      ['board7', { id: 'board7', box: 0, due: NOW - DAY }],
      ['board8', { id: 'board8', box: 0, due: NOW + DAY }],
      ['board9', { id: 'board9', box: 0, due: 0, dropped: true }],
    ])
    const list = take(new Round(many(10, 'board'), progress, NOW))
    expect(list[0].id).toBe('board7')
    expect(list).toHaveLength(8)
    expect(countsOf(many(10, 'board'), progress, NOW)).toEqual({ fresh: 7, due: 1, learned: 0 })
  })

  it('prefers large mistakes', () => {
    let large = 0
    for (let i = 0; i < 300; i++) large += +(new Round([puzzle('small', 'board', 10), puzzle('large', 'board', 40)], new Map(), NOW).take(0)!.id === 'large')
    expect(large).toBeGreaterThan(200)
    expect(large).toBeLessThan(280)
  })
})

describe('afterAnswer', () => {
  const days = (p: Progress) => Math.round((p.due - new Date(2026, 5, 15).getTime()) / DAY)

  it('repeats mistakes the next morning and then less and less often', () => {
    let p = afterAnswer('a', undefined, false, NOW)
    const seen = [days(p)]
    for (let i = 0; i < 6; i++) seen.push(days((p = afterAnswer('a', p, true, NOW))))
    expect(seen).toEqual([1, 3, 7, 21, 60, 180, 180])
    expect(days(afterAnswer('a', p, false, NOW))).toBe(1)
  })

  it('waits longer for what was solved at once', () => {
    expect(days(afterAnswer('a', undefined, true, NOW))).toBe(21)
  })
})

describe('topics', () => {
  it('finds the puzzles of a kind of mistake and practises all trades together', () => {
    const g = game()
    observe(g, { names: [], positions: {} })
    const list = puzzlesOf([g])
    expect(puzzlesAbout(list, 'hungPiece')).toEqual(list)
    expect(puzzlesAbout(list, 'badTrade')).toEqual([])
    expect(['knightForBishop', 'rookTrade', 'missedTrade', 'midPawnTrade', 'badLever'].map((s) => topicOf(s as Skill))).toEqual(['badTrade', 'badTrade', 'badTrade', 'badTrade', 'badLever'])
  })
})

/** Knows the position before the mistake. All other moves get the given evaluation. */
const evaluator = (after: Record<string, Eval>, before: Eval = { cp: 0 }, best = 'g4d1') => async (line: string[]) =>
  line.length === 4 ? { eval: before, best } : { eval: after[line[4]] ?? { cp: -900 }, best: 'f6g4' }

describe('checking answers', () => {
  it('accepts every good move and names the answer to a bad one', async () => {
    const evaluate = evaluator({ g4f3: { cp: -30 }, b1c3: { cp: -900 }, g4h4: { cp: -100 } })
    const task = (await taskOf(puzzlesOf([game()])[0], evaluate))!
    expect(task).toMatchObject({ bestMove: 'Qd1', mate: false, played: { move: 'Nc3', good: false, reply: 'Nxg4' } })
    expect(await answerTo(task, 'g4d1', evaluate)).toMatchObject({ move: 'Qd1', good: true })
    expect((await answerTo(task, 'g4f3', evaluate)).good).toBe(true)
    expect((await answerTo(task, 'g4h4', evaluate)).good).toBe(false)
  })

  it('drops a puzzle if the move from the game is good after all', async () => {
    expect(await taskOf(puzzlesOf([game()])[0], evaluator({ b1c3: { cp: -10 } }))).toBeNull()
  })

  it('wants a mate where one was missed', async () => {
    const missed = game({ evals: evals.map((e, i) => (i === 3 ? { mate: 2 } : i > 3 ? { cp: 800 } : e)) })
    const [p] = puzzlesOf([missed])
    expect(p.error.motif).toBe('missedMate')
    const evaluate = evaluator({ b1c3: { cp: 800 }, g4f3: { cp: 900 }, g4h4: { mate: 4 }, g4h3: { mate: -4 } }, { mate: 2 })
    const task = (await taskOf(p, evaluate))!
    expect(task.mate).toBe(true)
    expect(await Promise.all(['g4f3', 'g4h4', 'g4h3'].map(async (m) => (await answerTo(task, m, evaluate)).good))).toEqual([false, true, false])
    expect(await taskOf(p, evaluator({}, { cp: 800 }))).toBeNull()
  })
})

describe('Training', () => {
  function setup(crashes = 0) {
    const world = { saved: [] as Progress[], started: 0, stopped: 0 }
    const evaluate = evaluator({ g4f3: { cp: 0 } })
    const startEngine = async (): Promise<Engine> => {
      world.started++
      return {
        newGame: async () => {},
        evaluate: async (line) => {
          if (crashes-- > 0) throw new Error('crash')
          return evaluate(line)
        },
        stop: () => void world.stopped++,
      }
    }
    const training = new Training({ startEngine, load: async () => [], save: async (p) => void world.saved.push(p), random: Math.random })
    return { world, training }
  }
  const phase = (training: Training, wanted: string) => vi.waitFor(() => expect(training.phase).toBe(wanted))

  it('counts only the first try and ends with a result', async () => {
    const { world, training } = setup()
    await training.start([puzzle('a', 'board'), puzzle('b', 'board')])
    expect([training.phase, training.number, training.size]).toEqual(['solving', 1, 2])
    await training.try('b1c3')
    expect([training.phase, training.answer?.good]).toEqual(['solving', false])
    await training.try('g4d1')
    expect([training.phase, training.results]).toEqual(['solved', [false]])
    await training.next()
    expect(training.number).toBe(2)
    await training.try('g4f3')
    expect(training.results).toEqual([false, true])
    await training.next()
    expect(training.phase).toBe('finished')
    expect(world.saved.map((p) => p.box)).toEqual([0, 3])
    expect(world.stopped).toBe(world.started)
  })

  it('counts a shown solution as wrong, but not after a first try', async () => {
    const { world, training } = setup()
    await training.start([puzzle('a', 'board')])
    training.show()
    training.show()
    expect([training.phase, training.results, world.saved.length]).toEqual(['shown', [false], 1])
  })

  it('says so if the progress cannot be stored', async () => {
    const { training } = setup()
    await training.load()
    expect(training.storageFailed).toBe(false)
    const refusing = new Training({ startEngine: async () => { throw new Error('unused') }, load: async () => [], save: async () => { throw new Error('full') }, random: Math.random })
    expect(await refusing.restore([{ id: 'a', box: 1, due: 5 }])).toBe(1)
    expect(refusing.storageFailed).toBe(true)
    expect(refusing.progress.has('a')).toBe(true)
  })

  it('survives one crash and reports an engine that does not work', async () => {
    const once = setup(1)
    await once.training.start([puzzle('a', 'board')])
    expect(once.training.phase).toBe('solving')
    const broken = setup(Infinity)
    await broken.training.start([puzzle('a', 'board')])
    await phase(broken.training, 'failed')
    expect(broken.world.stopped).toBe(broken.world.started)
  })

  it('ignores late answers after the round was closed', async () => {
    const { training, world } = setup()
    const started = training.start([puzzle('a', 'board')])
    training.close()
    await started
    expect([training.phase, training.task]).toEqual(['idle', null])
    await training.start([puzzle('a', 'board')])
    const answer = training.try('g4h4')
    training.close()
    await answer
    expect([training.phase, world.saved]).toEqual(['idle', []])
  })
})
