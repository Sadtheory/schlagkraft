// How bad was a move? Measured in winning chances, with the same formula and limits as Lichess,
// so that games analysed there and here can be compared.

import type { Eval } from '../model/game'

/** Lichess starts from a small advantage for White */
export const START_EVAL: Eval = { cp: 15 }

/** Lost winning chances in percentage points */
export const THRESHOLDS = { inaccuracy: 5, mistake: 10, blunder: 15 } as const
export type MistakeKind = keyof typeof THRESHOLDS

/** White's winning chances from 0 to 100 */
export function whiteChances(e: NonNullable<Eval>): number {
  // Beyond ten pawns the game is decided, a forced mate changes nothing about that
  const cp = 'mate' in e ? Math.sign(e.mate) * 1000 : Math.max(-1000, Math.min(1000, e.cp))
  return 100 / (1 + Math.exp(-0.00368208 * cp))
}

/** Winning chances the moving side lost, never negative. Null if an evaluation is missing. */
export function lossOf(before: Eval | undefined, after: Eval | undefined, white: boolean): number | null {
  if (!before || !after) return null
  const change = whiteChances(after) - whiteChances(before)
  return Math.max(0, white ? -change : change)
}

export function kindOf(loss: number): MistakeKind | null {
  if (loss >= THRESHOLDS.blunder) return 'blunder'
  if (loss >= THRESHOLDS.mistake) return 'mistake'
  return loss >= THRESHOLDS.inaccuracy ? 'inaccuracy' : null
}
