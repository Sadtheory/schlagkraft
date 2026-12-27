// Names the idea behind a middlegame move: pawn levers, open files, outposts and so on.

import type { Move } from './chess'
import { boardOf } from './subareas'

type Board = readonly string[]

const at = (board: Board, row: number, column: number) => (row >= 0 && row < 8 && column >= 0 && column < 8 ? board[row * 8 + column] : '')
const rowOf = (square: string) => 8 - Number(square[1])
const columnOf = (square: string) => square.charCodeAt(0) - 97
const pawnOf = (white: boolean) => (white ? 'P' : 'p')
/** Row 0 is the eighth rank, so White moves towards smaller rows */
const forward = (white: boolean) => (white ? -1 : 1)

function pawnsOn(board: Board, column: number, white: boolean): number[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].filter((row) => at(board, row, column) === pawnOf(white))
}

/** A pawn move that attacks an enemy pawn, or takes one */
export function isLever(move: Move): boolean {
  if (move.piece !== 'p') return false
  if (move.captured) return move.captured === 'p'
  const white = move.color === 'w'
  const board = boardOf(move.after)
  const row = rowOf(move.to) + forward(white)
  return [-1, 1].some((d) => at(board, row, columnOf(move.to) + d) === pawnOf(!white))
}

/** A rook goes to another file without own pawns */
export function takesOpenFile(move: Move): boolean {
  if (move.piece !== 'r' || move.captured || move.from[0] === move.to[0]) return false
  return pawnsOn(boardOf(move.after), columnOf(move.to), move.color === 'w').length === 0
}

/** A knight or bishop on the fourth to sixth rank, protected by a pawn and out of reach of enemy pawns */
export function takesOutpost(move: Move): boolean {
  if (move.piece !== 'n' && move.piece !== 'b') return false
  const white = move.color === 'w'
  const board = boardOf(move.after)
  const row = rowOf(move.to)
  const column = columnOf(move.to)
  const rank = white ? 8 - row : row + 1
  if (rank < 4 || rank > 6) return false
  const ahead = (r: number) => (white ? r < row : r > row)
  return [-1, 1].some((d) => at(board, row - forward(white), column + d) === pawnOf(white)) && [-1, 1].every((d) => !pawnsOn(board, column + d, !white).some(ahead))
}

/** Isolated pawns plus pawns behind another one on the same file */
function weakPawns(board: Board, white: boolean): number {
  const files = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => pawnsOn(board, c, white).length)
  return files.reduce((n, pawns, c) => n + (pawns && !files[c - 1] && !files[c + 1] ? pawns : Math.max(0, pawns - 1)), 0)
}

/** After the move there are more isolated or doubled own pawns */
export function weakensPawns(move: Move): boolean {
  const white = move.color === 'w'
  return move.piece === 'p' && weakPawns(boardOf(move.after), white) > weakPawns(boardOf(move.before), white)
}

/** A pawn directly in front of the castled king moves */
export function opensKing(move: Move): boolean {
  if (move.piece !== 'p') return false
  const white = move.color === 'w'
  const king = boardOf(move.before).indexOf(white ? 'K' : 'k')
  const row = Math.floor(king / 8)
  const column = king % 8
  if (row !== (white ? 7 : 0) || (column > 2 && column < 6)) return false
  const distance = (rowOf(move.from) - row) * forward(white)
  return Math.abs(columnOf(move.from) - column) <= 1 && distance >= 1 && distance <= 2
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export type Idea = 'lever' | 'pawnPush' | 'openFile' | 'outpost' | 'trade' | 'regroup'

/** The one idea of a move, null for checks, castling, king moves and winning captures */
export function ideaOf(move: Move): Idea | null {
  if (/[+#]/.test(move.san)) return null
  if (isLever(move)) return 'lever'
  if (move.captured) return move.piece !== 'p' && VALUE[move.captured] === VALUE[move.piece] ? 'trade' : null
  if (move.piece === 'k') return null
  if (move.piece === 'p') return 'pawnPush'
  if (takesOpenFile(move)) return 'openFile'
  return takesOutpost(move) ? 'outpost' : 'regroup'
}
