// Looks at the user's own moves in an analysed game.

import type { Game } from '../model/game'
import { kindOf, lossOf, START_EVAL, whiteChances, type MistakeKind } from './judge'
import { positionsOf } from './positions'

export type Phase = 'opening' | 'middlegame' | 'endgame'

export interface ReviewedMove {
  /** index in `game.moves` */
  ply: number
  phase: Phase
  /** own winning chances before the move, 0 to 100 */
  chances: number
  /** winning chances lost with the move */
  loss: number
  kind: MistakeKind | null
  /** seconds left after the move */
  clock?: number
}

const [SPACE, SLASH, DIGITS_END, LOWER_CASE, WHITE_PAWN, BLACK_PAWN, WHITE_KING, BLACK_KING] = [...' /9aPpKk'].map((c) => c.charCodeAt(0))

/** After this many full moves the opening is over, even if nothing was traded */
const OPENING_MOVES = 15

/**
 * Phase of a position, close to how Lichess divides games: an endgame has at most six pieces
 * besides kings and pawns. The opening ends with trades, with a developed back rank or after move 15.
 */
export function phaseOf(fen: string, ply: number): Phase {
  // Runs for every position of every game, so it reads the FEN letter by letter
  let pieces = 0
  let blackHome = 0
  let whiteHome = 0
  let rank = 0
  for (let i = 0; ; i++) {
    const c = fen.charCodeAt(i)
    if (c === SPACE) break
    if (c === SLASH) rank++
    else if (c > DIGITS_END && c !== WHITE_PAWN && c !== BLACK_PAWN) {
      if (c !== WHITE_KING && c !== BLACK_KING) pieces++
      if (rank === 0 && c >= LOWER_CASE) blackHome++
      else if (rank === 7 && c < LOWER_CASE) whiteHome++
    }
  }
  if (pieces <= 6) return 'endgame'
  if (pieces <= 10 || blackHome < 4 || whiteHome < 4 || ply >= OPENING_MOVES * 2) return 'middlegame'
  return 'opening'
}

const ORDER: Phase[] = ['opening', 'middlegame', 'endgame']
export const reviewCache = new WeakMap<Game, ReviewedMove[]>()

/** The user's moves with a known evaluation. Empty as long as the game is not analysed. */
export function reviewGame(game: Game): ReviewedMove[] {
  const known = reviewCache.get(game)
  if (known) return known
  const reviewed: ReviewedMove[] = []
  if (game.evals) {
    const fens = positionsOf(game)
    const white = game.color === 'white'
    let phase = 0
    for (const ply of game.moves.keys()) {
      // A game never goes back to an earlier phase, for example after a promotion
      const fen = fens[ply]
      phase = Math.max(phase, ORDER.indexOf(phaseOf(fen, ply)))
      if ((ply % 2 === 0) === white) {
        const before = ply ? game.evals[ply - 1] : START_EVAL
        const loss = lossOf(before, game.evals[ply], white)
        if (loss !== null) {
          const chances = whiteChances(before!)
          reviewed.push({
            ply,
            phase: ORDER[phase],
            chances: white ? chances : 100 - chances,
            loss,
            kind: kindOf(loss),
            clock: game.clocks?.[ply] ?? undefined,
          })
        }
      }
    }
  }
  reviewCache.set(game, reviewed)
  return reviewed
}
