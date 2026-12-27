// Analyses all games without evaluations in the background, the most important ones first.

import { analyseGame, type Analysis, type Nodes, type SharedResults } from '../analysis/analyse'
import { StockfishEngine, type Engine } from '../engine/uci'
import type { Game } from '../model/game'
import { weighGames } from '../model/weights'
import { library } from './library.svelte'
import { readStored, writeStored } from './stored'

/** Positions the engine looks at per move. See the README for how this was chosen. */
export const NODES: Nodes = { quick: 25_000, full: 100_000 }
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
  save: (id: string, analysis: Analysis) => Promise<void>
  startEngine: () => Promise<Engine>
  workers: number
  nodes: Nodes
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

export class AnalysisQueue {
  running = $state(false)
  /** the engine does not start or keeps crashing */
  engineFailed = $state(false)
  /** ids of games the engine failed on */
  skipped = $state.raw<ReadonlySet<string>>(new Set())
  /** measured time per half move on one worker, null before the first game */
  msPerPly = $state(readStored<number | null>('ms-per-move', null))
  #setup: QueueSetup
  #run: Run | null = null
  #shared: SharedResults = new Map()

  constructor(setup: QueueSetup) {
    this.#setup = setup
  }

  /** Expected time for these half moves in ms, null if nothing was measured yet */
  timeFor(plies: number): number | null {
    return this.msPerPly === null ? null : (plies * this.msPerPly) / this.#setup.workers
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
    const open = games.filter((g) => !g.evals && !run.busy.has(g.id) && !this.skipped.has(g.id))
    if (!open.length) return null
    const weights = weighGames(games, Date.now())
    const next = open.reduce((a, b) => (weights.get(b.id)! > weights.get(a.id)! ? b : a))
    run.busy.add(next.id)
    return next
  }

  async #work(run: Run, first: Game): Promise<void> {
    run.workers++
    let engine: Engine | null = null
    let game: Game | null = first
    while (game) {
      const { id, moves } = game
      try {
        if (!engine) {
          engine = await this.#setup.startEngine()
          run.engines.add(engine)
        }
        const started = performance.now()
        // The game may be removed or arrive with an analysis from Lichess in the meantime
        const analysis = await analyseGame(engine, game, this.#setup.nodes, () => !run.active || !this.#isOpen(id), this.#shared)
        if (analysis) {
          await this.#setup.save(id, analysis)
          run.failures = 0
          this.#measure((performance.now() - started) / moves.length)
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

  #isOpen(id: string): boolean {
    return this.#setup.games().some((g) => g.id === id && !g.evals)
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
  save: (id, result) => library.saveAnalysis(id, result),
  startEngine: () => StockfishEngine.start(),
  workers: typeof navigator === 'undefined' ? 1 : workerCount(navigator.hardwareConcurrency || 2, typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches),
  nodes: NODES,
})
