// From which strength on learning opening moves by heart is worth the time.

import { afterRaise } from '../analysis/reference'

/** Opening trainer with spaced repetition, a separate app by the same author */
export const ZUGKRAFT = 'https://zugkraft-production.up.railway.app/'

/**
 * Over-the-board rating of today. Coaches disagree about the exact point, the usual rule of thumb is 1500 on the
 * scale before the raises. Below that games are decided by tactics, and principles are enough for the opening.
 */
export const THEORY_FROM = afterRaise(1500)

/** Without a known rating theory is not recommended */
export const needsTheory = (board: { rating: number } | null | undefined) => !!board && Math.round(board.rating) >= THEORY_FROM
