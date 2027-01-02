// One round of puzzles from the user's own mistakes.

import type { Skill } from '../analysis/skills'
import type { Color } from '../model/game'
import { StockfishEngine, type Engine, type Evaluation } from '../engine/uci'
import { answerTo, taskOf, type Answer, type Task } from '../training/check'
import { afterAnswer, Round, type Progress, type Puzzle } from '../training/puzzles'
import { newerProgress } from './backup'
import { loadProgress, putProgress } from './db'

/** More than in the analysis, because here a single answer has to be right */
const NODES = 400_000

export interface PracticeOpening {
  name: string
  color: Color
  /** ids of the games */
  ids: ReadonlySet<string>
}

export interface TrainingSetup {
  startEngine: () => Promise<Engine>
  load: () => Promise<Progress[]>
  save: (progress: Progress) => Promise<void>
  random: () => number
}

/** solved: found by the user, shown: the user asked for the solution */
export type Phase = 'idle' | 'loading' | 'solving' | 'checking' | 'solved' | 'shown' | 'finished' | 'failed'

export class Training {
  phase = $state<Phase>('idle')
  task = $state.raw<Task | null>(null)
  /** the last answer to the current puzzle */
  answer = $state.raw<Answer | null>(null)
  /** first tries of this round */
  results = $state.raw<boolean[]>([])
  size = $state(0)
  /** null for all kinds of mistakes */
  topic = $state<Skill | null>(null)
  /** only puzzles from one opening, null for all */
  opening = $state.raw<PracticeOpening | null>(null)
  /** of the current puzzle, from 1 */
  number = $state(1)
  /** the puzzle was tried on an earlier day */
  repeated = $state(false)
  progress = $state.raw<ReadonlyMap<string, Progress>>(new Map())
  /** set when the browser refuses storage, then the progress lasts until the page is closed */
  storageFailed = $state(false)
  /** false until the stored progress is read */
  ready = $state(false)
  #setup: TrainingSetup
  #engine: Engine | null = null
  /** the engine answers one question at a time */
  #queue: Promise<unknown> = Promise.resolve()
  /** changes with every round, so that late answers of an old one are ignored */
  #run = 0
  #round: Round | null = null
  #next: Promise<Task | null> | null = null

  constructor(setup: TrainingSetup) {
    this.#setup = setup
  }

  async load(): Promise<void> {
    if (this.ready) return
    const list = await this.#setup.load().catch(() => {
      this.storageFailed = true
      return []
    })
    if (this.ready) return
    this.progress = new Map(list.map((p) => [p.id, p]))
    this.ready = true
  }

  /** Adds the progress of a backup and returns how much of it was new */
  async restore(list: Progress[]): Promise<number> {
    await this.load()
    const newer = newerProgress(this.progress, list)
    this.progress = new Map([...this.progress, ...newer.map((p) => [p.id, p] as const)])
    await Promise.all(newer.map((p) => this.#save(p)))
    return newer.length
  }

  async start(puzzles: Puzzle[], topic: Skill | null = null, opening: PracticeOpening | null = null): Promise<void> {
    this.close()
    this.topic = topic
    this.opening = opening
    const run = this.#run
    this.phase = 'loading'
    await this.load()
    if (run !== this.#run) return
    this.#round = new Round(puzzles, this.progress, Date.now(), this.#setup.random)
    this.size = this.#round.size
    this.results = []
    this.number = 1
    this.#next = this.#prepare(0)
    await this.next()
  }

  async next(): Promise<void> {
    const run = this.#run
    if (!this.#next) return this.#finish()
    this.number = this.results.length + 1
    this.phase = 'loading'
    this.task = null
    this.answer = null
    try {
      const task = await this.#next
      if (run !== this.#run) return
      if (!task) return this.#finish()
      this.task = task
      this.repeated = this.progress.has(task.puzzle.id)
      this.phase = 'solving'
      this.#next = this.number < this.size ? this.#prepare(this.number) : null
      // The error is shown when it is the turn of that puzzle
      this.#next?.catch(() => {})
    } catch {
      if (run === this.#run) this.#fail()
    }
  }

  async try(uci: string): Promise<void> {
    const { task } = this
    if (!task || this.phase !== 'solving') return
    const run = this.#run
    this.phase = 'checking'
    try {
      // Close calls must not change between two looks at the same move
      const answer = uci === task.played.uci ? task.played : await answerTo(task, uci, this.#evaluate)
      if (run !== this.#run) return
      this.answer = answer
      this.#record(answer.good)
      this.phase = answer.good ? 'solved' : 'solving'
    } catch {
      if (run === this.#run) this.#fail()
    }
  }

  show(): void {
    if (this.phase !== 'solving') return
    this.#record(false)
    this.phase = 'shown'
  }

  /** Ends the round. What was answered so far is stored already. */
  close(): void {
    this.#run++
    this.#stopEngine()
    this.#next = null
    this.#recorded = null
    this.task = null
    this.answer = null
    this.topic = null
    this.opening = null
    this.phase = 'idle'
  }

  /** the puzzle whose first try is stored */
  #recorded: Task | null = null

  #record(right: boolean): void {
    const task = this.task!
    if (this.#recorded === task) return
    this.#recorded = task
    const { id } = task.puzzle
    this.results = [...this.results, right]
    this.#store(afterAnswer(id, this.progress.get(id), right, Date.now()))
  }

  #store(progress: Progress): void {
    this.progress = new Map(this.progress).set(progress.id, progress)
    void this.#save(progress)
  }

  async #save(progress: Progress): Promise<void> {
    try {
      await this.#setup.save(progress)
    } catch {
      this.storageFailed = true
    }
  }

  async #prepare(place: number): Promise<Task | null> {
    const run = this.#run
    for (let puzzle = this.#round!.take(place); puzzle; puzzle = this.#round!.take(place)) {
      const task = await taskOf(puzzle, this.#evaluate)
      if (task || run !== this.#run) return task
      this.#store({ id: puzzle.id, box: 0, due: 0, dropped: true })
    }
    return null
  }

  #finish(): void {
    this.#stopEngine()
    this.task = null
    this.phase = 'finished'
  }

  #fail(): void {
    this.close()
    this.phase = 'failed'
  }

  #stopEngine(): void {
    this.#engine?.stop()
    this.#engine = null
  }

  #evaluate = (moves: string[]): Promise<Evaluation> => {
    const run = this.#run
    const ask = async () => {
      if (run !== this.#run) throw new Error('round is over')
      if (!this.#engine) {
        const engine = await this.#setup.startEngine()
        if (run !== this.#run) {
          engine.stop()
          throw new Error('round is over')
        }
        this.#engine = engine
      }
      return this.#engine.evaluate(moves, NODES)
    }
    const answer = this.#queue.then(async () => {
      try {
        return await ask()
      } catch (e) {
        if (run !== this.#run) throw e
        // A crashed engine gets a second chance
        this.#stopEngine()
        return ask()
      }
    })
    this.#queue = answer.catch(() => {})
    return answer
  }
}

export const training = new Training({ startEngine: () => StockfishEngine.start(), load: loadProgress, save: putProgress, random: Math.random })
