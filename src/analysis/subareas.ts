// Splits the phases of a game into smaller areas, with rules that can be read off the position.

import type { Move } from './chess'

/** 64 squares from a8 to h1, as in a FEN. Empty squares are ''. */
type Board = readonly string[]

let last: { fen: string; board: Board } | null = null

/** The last board is remembered, because several rules ask for the same position */
export function boardOf(fen: string): Board {
  if (last?.fen === fen) return last.board
  const board: string[] = []
  for (let i = 0; board.length < 64; i++) {
    const c = fen[i]
    if (c === '/') continue
    if (c <= '8') for (let n = Number(c); n > 0; n--) board.push('')
    else board.push(c)
  }
  last = { fen, board }
  return board
}

const square = (name: string) => (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97

// ---------- Opening ----------

const HOME: Record<'white' | 'black', Record<string, string[]>> = {
  white: { N: ['b1', 'g1'], B: ['c1', 'f1'], R: ['a1', 'h1'], Q: ['d1'] },
  black: { n: ['b8', 'g8'], b: ['c8', 'f8'], r: ['a8', 'h8'], q: ['d8'] },
}

/** Knights and bishops that have not moved yet */
function undeveloped(board: Board, white: boolean): number {
  const home = HOME[white ? 'white' : 'black']
  return (white ? ['N', 'B'] : ['n', 'b']).reduce((n, p) => n + home[p].filter((s) => board[square(s)] === p).length, 0)
}

/** Two minor pieces behind, or the same piece moved again while others wait at home */
export function neglectsDevelopment(fen: string, move: Move): boolean {
  const board = boardOf(fen)
  const white = move.color === 'w'
  const waiting = undeveloped(board, white)
  if (waiting - undeveloped(board, !white) >= 2) return true
  const piece = white ? move.piece.toUpperCase() : move.piece
  const home = HOME[white ? 'white' : 'black'][piece]
  return waiting > 0 && !move.captured && home !== undefined && !home.includes(move.from)
}

/** From this full move on a king in the middle is late */
const CASTLED_BY = 9

/** The king is still on the d, e or f file after the first eight moves */
export function kingInCentre(fen: string, ply: number, white: boolean): boolean {
  if (Math.floor(ply / 2) + 1 < CASTLED_BY) return false
  const file = boardOf(fen).indexOf(white ? 'K' : 'k') % 8
  return file >= 3 && file <= 5
}

export function pawnMove(move: Move): 'centre' | 'flank' | null {
  if (move.piece !== 'p') return null
  return 'cdef'.includes(move.from[0]) ? 'centre' : 'flank'
}

// ---------- Middlegame ----------

const STRAIGHT = [[0, 1], [0, -1], [1, 0], [-1, 0]]
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]

const WHITE_STEPS: Record<string, number[][] | undefined> = { N: JUMPS, B: DIAGONAL, R: STRAIGHT, Q: [...STRAIGHT, ...DIAGONAL] }
const BLACK_STEPS: Record<string, number[][] | undefined> = { n: JUMPS, b: DIAGONAL, r: STRAIGHT, q: WHITE_STEPS.Q }

/** Pieces besides pawns and king that reach a square at or next to the enemy king */
export function kingAttackers(board: Board, white: boolean): number {
  const king = board.indexOf(white ? 'k' : 'K')
  const kingRow = king >> 3
  const kingColumn = king & 7
  const reaches = (i: number, steps: number[][], jumps: boolean) => {
    for (const [dr, dc] of steps) {
      for (let row = (i >> 3) + dr, column = (i & 7) + dc; row >= 0 && row < 8 && column >= 0 && column < 8; row += dr, column += dc) {
        if (Math.abs(row - kingRow) <= 1 && Math.abs(column - kingColumn) <= 1) return true
        if (jumps || board[row * 8 + column] !== '') break
      }
    }
    return false
  }
  const steps = white ? WHITE_STEPS : BLACK_STEPS
  let count = 0
  for (let i = 0; i < 64; i++) {
    const own = board[i] === '' ? undefined : steps[board[i]]
    if (own && reaches(i, own, own === JUMPS)) count++
  }
  return count
}

export type Situation = 'attack' | 'defence' | 'transition' | 'quiet'

/** This many pieces near a king are an attack */
const ATTACKERS = 2
/** An endgame has at most six pieces, so with eight it is close */
const NEAR_ENDGAME = 8

export function situationOf(fen: string, white: boolean): Situation {
  const board = boardOf(fen)
  const own = kingAttackers(board, white)
  const enemy = kingAttackers(board, !white)
  if (own >= ATTACKERS && own > enemy) return 'attack'
  if (enemy >= ATTACKERS) return 'defence'
  const pieces = board.filter((p) => p !== '' && 'nbrqNBRQ'.includes(p))
  return pieces.length <= NEAR_ENDGAME || !(pieces.includes('q') || pieces.includes('Q')) ? 'transition' : 'quiet'
}

export const TRADES = ['bishopForKnight', 'knightForBishop', 'minorTrade', 'rookTrade', 'queenTrade'] as const
export type Trade = (typeof TRADES)[number]

/** By the own piece and the piece it takes */
const BY_TRADE: Record<string, Trade> = { BN: 'bishopForKnight', NB: 'knightForBishop', BB: 'minorTrade', NN: 'minorTrade', RR: 'rookTrade', QQ: 'queenTrade' }

/** The kind of an even trade. Without `answer` it is known that the opponent can take back. */
export function tradeOf(fen: string, san: string, answer?: string): Trade | null {
  const [, piece, target] = /^([NBRQ])[a-h1-8]*x([a-h][1-8])/.exec(san) ?? []
  if (!piece || (answer !== undefined && !answer.includes(`x${target}`))) return null
  return BY_TRADE[piece + boardOf(fen)[square(target)].toUpperCase()] ?? null
}

// ---------- Endgame ----------

export const ENDGAMES = ['pawnEndgame', 'rookEndgame', 'rookMinorEndgame', 'bishopEndgame', 'knightEndgame', 'bishopKnightEndgame', 'queenEndgame', 'queenRookEndgame', 'queenMinorEndgame'] as const
export type Endgame = (typeof ENDGAMES)[number]

/** By the kinds of pieces on the board, whoever owns them */
const BY_PIECES: Record<string, Endgame> = {
  '': 'pawnEndgame', r: 'rookEndgame', b: 'bishopEndgame', n: 'knightEndgame', bn: 'bishopKnightEndgame', q: 'queenEndgame', qr: 'queenRookEndgame',
  br: 'rookMinorEndgame', nr: 'rookMinorEndgame', bnr: 'rookMinorEndgame',
}

export function endgameOf(fen: string): Endgame {
  const kinds = [...new Set(fen.split(' ', 1)[0].toLowerCase().replace(/[^nbrq]/g, ''))].sort().join('')
  return BY_PIECES[kinds] ?? 'queenMinorEndgame'
}
