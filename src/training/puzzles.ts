// Turns the user's own mistakes into puzzles and decides which one comes next.

import { reviewGame } from '../analysis/review'
import { tacticsOf, type TacticalError } from '../analysis/tactics'
import type { Game } from '../model/game'

/** Where the mistake happened, the most important place first */
export const GROUPS = ['board', 'classical', 'rapid', 'other'] as const
export type Group = (typeof GROUPS)[number]

export interface Puzzle {
  /** the moves up to the position, so the same position after the same moves is one puzzle, and importing a game again keeps the progress */
  id: string
  game: Game
  error: TacticalError
  /** lost winning chances in percentage points */
  loss: number
  group: Group
}

/** What is stored for each puzzle that was tried */
export interface Progress {
  id: string
  /** index in `INTERVALS` */
  box: number
  /** ms since 1970 */
  due: number
  /** on a closer look the move in the game was no mistake */
  dropped?: boolean
}

/** Puzzles of one round, a multiple of the sum of the shares */
export const ROUND = 10
/** Puzzles of each group in a round */
export const SHARES: Record<Group, number> = { board: 4, classical: 3, rapid: 2, other: 1 }
/** With less time on the clock in blitz and bullet a mistake says nothing about understanding */
export const RUSHED_SECONDS = 10
/** Days until a puzzle returns */
export const INTERVALS = [1, 3, 7, 21, 60, 180]
/** What is solved at once needs no short intervals. From here on a puzzle counts as learned. */
export const LEARNED = 3

export function groupOf({ source, speed }: Pick<Game, 'source' | 'speed'>): Group {
  if (source === 'otb') return 'board'
  return speed === 'classical' || speed === 'rapid' ? speed : 'other'
}

/** Time on the clock when the player had to move, null if unknown */
function clockBefore(game: Game, ply: number): number | null {
  return (ply < 2 ? game.control?.base : game.clocks?.[ply - 2]) ?? null
}

export function puzzlesOf(games: Game[]): Puzzle[] {
  const puzzles = new Map<string, Puzzle>()
  for (const game of games) {
    const { errors } = tacticsOf(game)
    if (!errors.length) continue
    const group = groupOf(game)
    const fast = game.speed === 'blitz' || game.speed === 'bullet'
    const losses = new Map(reviewGame(game).map((m) => [m.ply, m.loss]))
    for (const error of errors) {
      const clock = clockBefore(game, error.ply)
      if (group !== 'board' && fast && clock !== null && clock < RUSHED_SECONDS) continue
      const id = game.moves.slice(0, error.ply).join(' ')
      const known = puzzles.get(id)
      if (known && GROUPS.indexOf(known.group) <= GROUPS.indexOf(group)) continue
      puzzles.set(id, { id, game, error, loss: losses.get(error.ply) ?? 0, group })
    }
  }
  return [...puzzles.values()]
}

/** Midnight, so that a puzzle from yesterday evening is due in the morning */
function daysLater(now: number, days: number): number {
  const date = new Date(now)
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + days)
  return date.getTime()
}

/** Only the first try counts */
export function afterAnswer(id: string, known: Progress | undefined, right: boolean, now: number): Progress {
  const box = !right ? 0 : known ? Math.min(known.box + 1, INTERVALS.length - 1) : LEARNED
  return { id, box, due: daysLater(now, INTERVALS[box]) }
}

export function countsOf(puzzles: Puzzle[], progress: ReadonlyMap<string, Progress>, now: number): { fresh: number; due: number; learned: number } {
  const counts = { fresh: 0, due: 0, learned: 0 }
  for (const { id } of puzzles) {
    const known = progress.get(id)
    if (known?.dropped) continue
    if (!known) counts.fresh++
    else if (known.due <= now) counts.due++
    if (known && known.box >= LEARNED) counts.learned++
  }
  return counts
}

/** The puzzles of one round, one after the other. There are more than needed, because some may turn out to be none. */
export class Round {
  readonly size: number
  #waiting: Record<Group, { puzzle: Puzzle; due: number }[]>
  #slots: Group[]

  constructor(puzzles: Puzzle[], progress: ReadonlyMap<string, Progress>, now: number, random: () => number = Math.random) {
    this.#waiting = { board: [], classical: [], rapid: [], other: [] }
    const order = new Map<Puzzle, number>()
    for (const puzzle of puzzles) {
      const known = progress.get(puzzle.id)
      if (known && (known.dropped || known.due > now)) continue
      // Large mistakes tend to come first, but not always the same ones
      order.set(puzzle, -Math.log(1 - random()) / Math.max(1, puzzle.loss))
      this.#waiting[puzzle.group].push({ puzzle, due: known?.due ?? Infinity })
    }
    // Repetitions come before new puzzles
    for (const list of Object.values(this.#waiting)) list.sort((a, b) => (a.due === b.due ? order.get(a.puzzle)! - order.get(b.puzzle)! : a.due - b.due))
    this.size = Math.min(ROUND, order.size)
    this.#slots = GROUPS.flatMap((g) => Array<Group>(SHARES[g]).fill(g))
    for (let i = this.#slots.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[this.#slots[i], this.#slots[j]] = [this.#slots[j], this.#slots[i]]
    }
  }

  /** The puzzle for this place in the round, null if none is left */
  take(place: number): Puzzle | null {
    const wanted = this.#slots[place % this.#slots.length]
    // A group without puzzles is replaced by repetitions, then by the most important group
    const group = this.#waiting[wanted].length ? wanted : (GROUPS.find((g) => this.#waiting[g][0]?.due < Infinity) ?? GROUPS.find((g) => this.#waiting[g].length))
    return group ? this.#waiting[group].shift()!.puzzle : null
  }
}
