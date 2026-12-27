// Checks answers with the engine, so that every good move counts and not only the best one.

import { Chess } from 'chess.js'
import { lossOf } from '../analysis/judge'
import type { Evaluation } from '../engine/uci'
import type { Eval } from '../model/game'
import type { Puzzle } from './puzzles'

/**
 * A move that costs less winning chances than this, in percentage points, is right. Between two runs the
 * engine differs by a few points, so moves that are only slightly inaccurate have to pass.
 */
const GOOD_LOSS = 8

/** Evaluates the position after these UCI moves */
export type Evaluate = (moves: string[]) => Promise<Evaluation>

export interface Answer {
  uci: string
  /** in SAN */
  move: string
  good: boolean
  /** the opponent's best answer in SAN */
  reply?: string
}

export interface Task {
  puzzle: Puzzle
  fen: string
  /** moves up to the position, in UCI */
  line: string[]
  before: Eval
  /** the best move, in UCI and in SAN */
  best: string
  bestMove: string
  /** there is a forced mate, so only a mate is good enough */
  mate: boolean
  /** the move from the game */
  played: Answer
}

const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

function sanOf(chess: Chess, uci: string): string {
  return new Chess(chess.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
}

export async function answerTo(task: Pick<Task, 'fen' | 'line' | 'before' | 'best' | 'mate'>, uci: string, evaluate: Evaluate): Promise<Answer> {
  const chess = new Chess(task.fen)
  const white = chess.turn() === 'w'
  const { san: move } = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  if (uci === task.best || chess.isCheckmate()) return { uci, move, good: true }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { uci, move, good: !task.mate && lossOf(task.before, { cp: 0 }, white)! < GOOD_LOSS }
  const { eval: after, best } = await evaluate([...task.line, uci])
  if (!after) throw new Error('no evaluation')
  const mates = 'mate' in after && after.mate > 0 === white
  const good = task.mate ? mates : lossOf(task.before, after, white)! < GOOD_LOSS
  return { uci, move, good, reply: best ? sanOf(chess, best) : undefined }
}

/**
 * Looks at the position more closely than the analysis did. Null if the move from the game
 * turns out to be good enough, because then there is nothing to find.
 */
export async function taskOf(puzzle: Puzzle, evaluate: Evaluate): Promise<Task | null> {
  const chess = new Chess()
  const line = puzzle.game.moves.slice(0, puzzle.error.ply).map((san) => uciOf(chess.move(san)))
  const fen = chess.fen()
  const white = chess.turn() === 'w'
  const { eval: before, best } = await evaluate(line)
  if (!before) throw new Error('no evaluation')
  const mate = 'mate' in before && before.mate > 0 === white
  if (!best || (puzzle.error.motif === 'missedMate' && !mate)) return null
  const position = { fen, line, before, best, mate: puzzle.error.motif === 'missedMate' }
  const played = await answerTo(position, uciOf(new Chess(fen).move(puzzle.error.played)), evaluate)
  return played.good ? null : { puzzle, ...position, bestMove: sanOf(chess, best), played }
}
