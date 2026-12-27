import { Chess } from './chess'
import type { Game } from '../model/game'

let last: { moves: string[]; fens: string[] } | null = null

/**
 * The position before each move and after the last one, as FEN. Replaying is the slowest part of
 * all evaluations, so the last game is remembered for the next question about it.
 */
export function positionsOf(game: Pick<Game, 'moves'>): string[] {
  if (last?.moves === game.moves) return last.fens
  const chess = new Chess()
  const fens = [chess.fen()]
  for (const san of game.moves) {
    chess.replay(san)
    fens.push(chess.fen())
  }
  last = { moves: game.moves, fens }
  return fens
}
