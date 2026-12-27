// Analyses all games in the background that are not yet as precise as wanted, the most important ones first.

import { analyseGame, type Analysis, type Nodes, type SharedResults } from '../analysis/analyse'
import { StockfishEngine, type Engine } from '../engine/uci'
import { depthOf, type Depth, type Game } from '../model/game'
import { weighGames } from '../model/weights'
import { library } from './library.svelte'
import { readStored, writeStored } from './stored'

/** Positions the engine looks at per move, and the time compared with level 2. See the README for how this was chosen. */
export const LEVELS: Record<Depth, Nodes & { time: number }> = {
  1: { quick: 10_000, full: 40_000, time: 0.45 },
  2: { quick: 25_000, full: 100_000, time: 1 },
  3: { quick: 100_000, full: 400_000, time: 4 },
}
/** Time per half move on level 2 until something is measured, for a usual computer */
const GUESS_MS = 170
/** A game that breaks the engine this often is left out until the next start */
const MAX_ATTEMPTS = 2
/** This many failures in a row, over all games, mean that the engine does not work here at all */
const MAX_FAILURES = 6

/** A third of the cores stays free, so that the device stays usable. Phones get hot and have little memory. */
export function workerCount(cores: number, phone: boolean): number {
  return Math.max(1, phone ? Math.min(2, Math.floor(cores / 2)) : Math.min(8, Math.floor((cores * 2) / 3)))
}

export interface QueueSetup {
  games: () => Game[]
  save: (id: string, analysis: Analysis, depth: Depth) => Promise<void>
  startEngine: () => Promise<Engine>
  workers: number
  levels: Record<Depth, Nodes & { time: number }>
}

/** Everything between start and pause. Workers of an old run notice that they are no longer needed. */
interface Run {
  active: boolean
  workers: number
  engines: Set<Engine>
  busy: Set<string>
  attempts: Map<string, number>
  /** failures since the last finished game */
  failures: number
}

function storedLevel(): Depth {
  const level = readStored<unknown>('analysis-level', 2)
  return level === 1 || level === 3 ? level : 2
}

export class AnalysisQueue {
  running = $state(false)
  /** the engine does not start or keeps crashing */
  engineFailed = $state(false)
  /** ids of games the engine failed on */
  skipped = $state.raw<ReadonlySet<string>>(new Set())
  /** how closely the engine looks at the games */
  level = $state<Depth>(storedLevel())
  /** measured time per half move on one worker and level 2, null before the first game */
  msPerPly = $state(readStored<number | null>('ms-per-move', null))
  #setup: QueueSetup
  #run: Run | null = null
  #shared: SharedResults = new Map()

  constructor(setup: QueueSetup) {
    this.#setup = setup
  }

  /** Expected time for these half moves in ms. Rough as long as `msPerPly` is null. */
  timeFor(plies: number, level: Depth = this.level): number {
    return (plies * (this.msPerPly ?? GUESS_MS) * this.#setup.levels[level].time) / this.#setup.workers
  }

  /** Games in work are finished on their old level and come again later if that is too low */
  setLevel(level: Depth): void {
    this.level = level
    writeStored('analysis-level', level)
    this.refill()
  }

  start(): void {
    if (this.#run) return
    this.engineFailed = false
    this.skipped = new Set()
    this.#run = { active: true, workers: 0, engines: new Set(), busy: new Set(), attempts: new Map(), failures: 0 }
    this.running = true
    writeStored('analysing', true)
    this.refill()
    if (!this.#run.workers) this.pause()
  }

  /** Continues after a reload if the analysis was running before */
  resume(): void {
    if (readStored('analysing', false)) this.start()
  }

  /** Unfinished games start again from their first move later, that costs a few seconds at most */
  pause(): void {
    const run = this.#run
    if (!run) return
    this.#run = null
    this.running = false
    writeStored('analysing', false)
    run.active = false
    for (const engine of run.engines) engine.stop()
  }

  /** Gives new games to workers that ran out of work. Call it when the games change. */
  refill(): void {
    const run = this.#run
    if (!run) return
    while (run.workers < this.#setup.workers) {
      const game = this.#take(run)
      if (!game) return
      void this.#work(run, game)
    }
  }

  #take(run: Run): Game | null {
    const games = this.#setup.games()
    const open = games.filter((g) => depthOf(g) < this.level && !run.busy.has(g.id) && !this.skipped.has(g.id))
    if (!open.length) return null
    const weights = weighGames(games, Date.now())
    // First every game once, then those again that were analysed less precisely
    const fresh = open.filter((g) => !g.evals)
    const next = (fresh.length ? fresh : open).reduce((a, b) => (weights.get(b.id)! > weights.get(a.id)! ? b : a))
    run.busy.add(next.id)
    return next
  }

  async #work(run: Run, first: Game): Promise<void> {
    run.workers++
    let engine: Engine | null = null
    let game: Game | null = first
    while (game) {
      const { id, moves } = game
      const level = this.level
      try {
        if (!engine) {
          engine = await this.#setup.startEngine()
          run.engines.add(engine)
        }
        const started = performance.now()
        // The game may be removed or arrive with an analysis from Lichess in the meantime
        const analysis = await analyseGame(engine, game, this.#setup.levels[level], () => !run.active || !this.#isOpen(id, level), this.#shared)
        if (analysis) {
          await this.#setup.save(id, analysis, level)
          run.failures = 0
          this.#measure((performance.now() - started) / moves.length / this.#setup.levels[level].time)
        }
      } catch {
        // Only a failure while the engine was at work can be the fault of the game
        if (run.active) this.#failed(run, engine ? id : null)
        if (engine) run.engines.delete(engine)
        engine?.stop()
        engine = null
      }
      run.busy.delete(id)
      game = run.active ? this.#take(run) : null
    }
    engine?.stop()
    if (engine) run.engines.delete(engine)
    run.workers--
    if (run.active && !run.workers) this.pause()
  }

  #isOpen(id: string, level: Depth): boolean {
    return this.#setup.games().some((g) => g.id === id && depthOf(g) < level)
  }

  #failed(run: Run, id: string | null): void {
    if (id !== null) {
      const attempts = (run.attempts.get(id) ?? 0) + 1
      run.attempts.set(id, attempts)
      if (attempts >= MAX_ATTEMPTS) this.skipped = new Set([...this.skipped, id])
    }
    if (++run.failures >= MAX_FAILURES) {
      this.engineFailed = true
      this.pause()
    }
  }

  /** Later games count more, so that a pause of the computer is soon forgotten */
  #measure(ms: number): void {
    this.msPerPly = this.msPerPly === null ? ms : this.msPerPly * 0.8 + ms * 0.2
    writeStored('ms-per-move', this.msPerPly)
  }
}

export const analysis = new AnalysisQueue({
  games: () => library.games,
  save: (id, result, depth) => library.saveAnalysis(id, result, depth),
  startEngine: () => StockfishEngine.start(),
  workers: typeof navigator === 'undefined' ? 1 : workerCount(navigator.hardwareConcurrency || 2, typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches),
  levels: LEVELS,
})
