// Names the tactical reason behind a mistake with fixed rules, so that every result can be traced to a position.

import type { Eval, Game } from '../model/game'
import { Chess, type Move, type PieceSymbol, type Side, type Square } from './chess'
import { lossOf, START_EVAL, THRESHOLDS } from './judge'
import { positionsOf } from './positions'

/** A forced mate in at most this many moves counts as something a player can be expected to see */
export const MATE_MOVES = 3
/** Winning less than this, in pawns, is no tactic. Two is the exchange or a piece for a pawn. */
const MIN_GAIN = 2

export const MOTIFS = ['missedMate', 'missedCapture', 'missedFork', 'allowedMate', 'hungPiece', 'allowedFork'] as const
export type Motif = (typeof MOTIFS)[number]

/**
 * - tactical: a motif, or the strong answer or the better move is a capture or check
 * - trade: an even exchange that should not have been made
 * - pawn: a quiet pawn move
 * - positional: the rest
 * An even trade gains no material, so a good one that was missed or allowed is no tactical mistake either.
 */
export type MistakeKind = 'tactical' | 'trade' | 'pawn' | 'positional'

/**
 * What the strong move of a tactical mistake does. Pin includes skewers. Recapture means that the
 * player captured and the opponent took back. Check and the captures are what remains.
 */
export type Theme = 'mate' | 'material' | 'fork' | 'pin' | 'discovered' | 'recapture' | 'check' | CaptureTheme

/**
 * - counter: the player took something, and instead of taking back the opponent takes at least as much elsewhere
 * - defender: the capture removes or draws away a defender
 * - pawnWin: wins a pawn
 * - sacrifice: gives material for the attack or a longer combination
 * - pieceTrade, pawnTrade: an even trade that is good for the side that starts it
 */
export type CaptureTheme = 'counter' | 'defender' | 'pawnWin' | 'sacrifice' | 'pieceTrade' | 'pawnTrade'

export interface TacticalError {
  /** index of the own move in `game.moves` */
  ply: number
  /** null when no rule fits, for example for positional mistakes and longer combinations */
  motif: Motif | null
  kind: MistakeKind
  /** for tactical mistakes. For trades only if pawns were traded, or if the trade was missed or allowed instead of played */
  theme?: Theme
  /** only with a theme: an own chance was missed, or a strong answer was allowed. Not for a pawn trade that was played. */
  side?: 'missed' | 'allowed'
  /** the move that was played, in SAN */
  played: string
  /** the better move in SAN, if known */
  better?: string
  /** the opponent's strong answer in SAN, for motifs the player allowed */
  answer?: string
}

export interface GameTactics {
  /** own moves with a known evaluation */
  moves: number
  /** own moves with a forced mate on the board */
  mateChances: number
  errors: TacticalError[]
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

/** Looks a move up without playing it */
const find = (chess: Chess, move: string | undefined): Move | null => (move ? chess.find(move) : null)

/** Material the side to move wins by capturing on this square, if both sides capture sensibly */
function exchange(chess: Chess, square: Square): number {
  const target = chess.get(square)
  if (!target) return 0
  const attackers = chess.attackers(square, chess.turn())
  const pawns = new Set(attackers.filter((from) => chess.get(from)!.type === 'p'))
  attackers.sort((a, b) => VALUE[chess.get(a)!.type] - VALUE[chess.get(b)!.type])
  // Attackers may be pinned
  const from = attackers.find((from) => chess.tryMove(from, square, 'q'))
  if (!from) return 0
  const promoted = pawns.has(from) && (square[1] === '8' || square[1] === '1')
  const gain = VALUE[target.type] + (promoted ? VALUE.q - VALUE.p : 0) - exchange(chess, square)
  chess.undo()
  return Math.max(0, gain)
}

/** Material a move wins at first, before the other side takes back */
const taken = (move: Move) => (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - VALUE.p : 0)

/** Material a capture wins on its target square */
function gainOf(chess: Chess, move: Move): number {
  if (!move.captured) return 0
  chess.move(move)
  const gain = taken(move) - exchange(chess, move.to)
  chess.undo()
  return gain
}

/**
 * The moved piece is safe and attacks at least two targets: the king, a more valuable piece,
 * or an undefended piece. Pawns are no targets.
 */
function isFork(chess: Chess, move: Move): boolean {
  if (move.piece === 'k') return false
  const enemy: Side = move.color === 'w' ? 'b' : 'w'
  chess.move(move)
  let targets = 0
  if (exchange(chess, move.to) === 0) {
    const value = VALUE[chess.get(move.to)!.type]
    for (const piece of chess.pieces()) {
      if (piece.color !== enemy || piece.type === 'p') continue
      if (!chess.attackers(piece.square, move.color).includes(move.to)) continue
      if (VALUE[piece.type] > value || !chess.attackers(piece.square, enemy).length) targets++
    }
  }
  chess.undo()
  return targets >= 2
}

/** What a strong move wins. `paid` is the material the other side took one move before. */
function winBy(chess: Chess, move: Move, paid = 0): 'capture' | 'fork' | null {
  if (gainOf(chess, move) - paid >= MIN_GAIN) return 'capture'
  return isFork(chess, move) ? 'fork' : null
}

/** Moves until the player gives mate, or null */
function mateFor(e: Eval | undefined, white: boolean): number | null {
  if (!e || !('mate' in e)) return null
  const n = white ? e.mate : -e.mate
  return n > 0 && n <= MATE_MOVES ? n : null
}

function parse(chess: Chess, uci: string | undefined): Move | null {
  if (!uci) return null
  return chess.find({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
}

/** The move before was a mistake of the opponent */
function opponentErred(game: Game, ply: number): boolean {
  const evals = game.evals!
  return ply > 0 && (lossOf(ply > 1 ? evals[ply - 2] : START_EVAL, evals[ply - 1], ply % 2 === 1) ?? 0) >= THRESHOLDS.mistake
}

/**
 * A mistake gives something away or misses something. If the opponent had just made a mistake, the
 * chance was missed. Otherwise the move itself allowed the answer. The other side is tried second.
 */
function explain(chess: Chess, game: Game, ply: number, san: string): Pick<TacticalError, 'motif' | 'better' | 'answer'> {
  const evals = game.evals!
  const white = ply % 2 === 0
  const bestMove = parse(chess, game.best?.[ply])
  const better = bestMove?.san

  const missed = () => {
    const win = bestMove && winBy(chess, bestMove)
    return win ? { motif: win === 'capture' ? ('missedCapture' as const) : ('missedFork' as const), better } : null
  }
  const allowed = () => {
    const played = chess.move(san)
    try {
      // The better move is known where the opponent did not punish the mistake, otherwise the answer was good
      const best = game.best?.[ply + 1]
      const answer = best ? parse(chess, best) : find(chess, game.moves[ply + 1])
      if (mateFor(evals[ply], !white) !== null) return { motif: 'allowedMate' as const, better, answer: answer?.san }
      if (!answer) return null
      const win = winBy(chess, answer, taken(played))
      return win ? { motif: win === 'capture' ? ('hungPiece' as const) : ('allowedFork' as const), better, answer: answer.san } : null
    } finally {
      chess.undo()
    }
  }

  return (opponentErred(game, ply) ? (missed() ?? allowed()) : (allowed() ?? missed())) ?? { motif: null, better }
}

const LINES: Partial<Record<PieceSymbol, number[][]>> = {
  r: [[0, 1], [0, -1], [1, 0], [-1, 0]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
}
LINES.q = [...LINES.r!, ...LINES.b!]

/** The first two pieces a line piece meets in each direction */
function* linesFrom(chess: Chess, square: Square): Generator<{ type: PieceSymbol; color: Side; square: Square }[]> {
  const piece = chess.get(square)
  for (const [dc, dr] of (piece && LINES[piece.type]) ?? []) {
    const met = []
    for (let c = square.charCodeAt(0) + dc, r = Number(square[1]) + dr; c >= 97 && c <= 104 && r >= 1 && r <= 8 && met.length < 2; c += dc, r += dr) {
      const at = (String.fromCharCode(c) + r) as Square
      const found = chess.get(at)
      if (found) met.push({ ...found, square: at })
    }
    yield met
  }
}

/** The moved piece is safe and holds a piece in front of a more valuable one, or attacks one through a more valuable one */
function isPin(chess: Chess, move: Move): boolean {
  chess.move(move)
  try {
    if (exchange(chess, move.to) > 0) return false
    const own = VALUE[chess.get(move.to)!.type]
    for (const [front, behind] of linesFrom(chess, move.to)) {
      if (!behind || front.color === move.color || behind.color === move.color || front.type === 'p' || behind.type === 'p') continue
      if (VALUE[behind.type] > VALUE[front.type] && VALUE[behind.type] > own) return true
      if (VALUE[front.type] > VALUE[behind.type] && VALUE[front.type] > own) return true
    }
    return false
  } finally {
    chess.undo()
  }
}

/** The move opens the line of another own piece to the king, a more valuable piece or an undefended one */
function isDiscovered(chess: Chess, move: Move): boolean {
  const enemy: Side = move.color === 'w' ? 'b' : 'w'
  chess.move(move)
  try {
    for (const piece of chess.pieces()) {
      if (piece.color !== move.color || piece.square === move.to || !LINES[piece.type]) continue
      for (const [target] of linesFrom(chess, piece.square)) {
        if (!target || target.color !== enemy || target.type === 'p' || !between(piece.square, move.from, target.square)) continue
        if (VALUE[target.type] > VALUE[piece.type] || !chess.attackers(target.square, enemy).length) return true
      }
    }
    return false
  } finally {
    chess.undo()
  }
}

/** `middle` lies on the straight line between the two other squares */
function between(a: Square, middle: Square, b: Square): boolean {
  const [ax, ay, mx, my, bx, by] = [a, middle, b].flatMap((s) => [s.charCodeAt(0), Number(s[1])])
  return (mx - ax) * (by - ay) === (my - ay) * (bx - ax) && (mx - ax) * (mx - bx) + (my - ay) * (my - by) < 0
}

const MOTIF_THEMES: Record<Motif, Pick<Required<TacticalError>, 'theme' | 'side'>> = {
  missedMate: { theme: 'mate', side: 'missed' },
  missedCapture: { theme: 'material', side: 'missed' },
  missedFork: { theme: 'fork', side: 'missed' },
  allowedMate: { theme: 'mate', side: 'allowed' },
  hungPiece: { theme: 'material', side: 'allowed' },
  allowedFork: { theme: 'fork', side: 'allowed' },
}

/** After every way to take back, the capturing side wins at least a piece in total on a square where it could not before */
function removesDefender(chess: Chess, move: Move): boolean {
  const enemy: Side = move.color === 'w' ? 'b' : 'w'
  const targets = () => chess.pieces().filter((p) => p.color === enemy && p.type !== 'k').map((p) => p.square)
  const before = new Map(targets().map((square) => [square, exchange(chess, square)]))
  chess.move(move)
  try {
    const answers = chess.movesTo(move.to)
    return answers.length > 0 && answers.every((answer) => {
      chess.move(answer)
      const balance = taken(move) - taken(answer)
      const wins = targets().some((square) => {
        const gain = square === answer.to ? 0 : exchange(chess, square)
        return gain > (before.get(square) ?? 0) && balance + gain >= MIN_GAIN
      })
      chess.undo()
      return wins
    })
  } finally {
    chess.undo()
  }
}

/** Sorts the captures that no motif explains by what they do to the material */
function captureTheme(chess: Chess, move: Move): CaptureTheme {
  const gain = gainOf(chess, move)
  if (gain >= MIN_GAIN) return 'counter'
  if (removesDefender(chess, move)) return 'defender'
  if (gain > 0) return 'pawnWin'
  if (gain < 0) return 'sacrifice'
  return move.captured === 'p' ? 'pawnTrade' : 'pieceTrade'
}

/** Theme and side of a mistake that is known to be tactical */
function themeOf(chess: Chess, game: Game, ply: number, san: string, motif: Motif | null, better: string | undefined): Pick<TacticalError, 'theme' | 'side'> {
  if (motif) return MOTIF_THEMES[motif]
  const forcing = (move: Move | null) => (move && /[x+#]/.test(move.san) ? move : null)
  const name = (move: Move): Theme => (isDiscovered(chess, move) ? 'discovered' : isPin(chess, move) ? 'pin' : /[+#]/.test(move.san) ? 'check' : captureTheme(chess, move))
  const missed = () => {
    const move = better ? forcing(find(chess, better)) : null
    return move && { theme: name(move), side: 'missed' as const }
  }
  const allowed = () => {
    const played = chess.move(san)
    try {
      const best = game.best?.[ply + 1]
      const move = forcing(best ? parse(chess, best) : find(chess, game.moves[ply + 1]))
      if (!move) return null
      const theme = name(move)
      const back = played.captured && move.to === played.to && theme !== 'pin' && theme !== 'discovered'
      return { theme: back ? ('recapture' as const) : theme, side: 'allowed' as const }
    } finally {
      chess.undo()
    }
  }
  return (opponentErred(game, ply) ? (missed() ?? allowed()) : (allowed() ?? missed())) ?? {}
}

function kindOf(chess: Chess, game: Game, ply: number, san: string, motif: Motif | null, better: string | undefined): MistakeKind {
  if (motif) return 'tactical'
  const played = chess.move(san)
  const best = game.best?.[ply + 1]
  const answer = best ? parse(chess, best) : find(chess, game.moves[ply + 1])
  chess.undo()
  if (played.captured && VALUE[played.captured] === VALUE[played.piece] && answer?.to === played.to) return 'trade'
  if (played.piece === 'p' && !played.captured) return 'pawn'
  return /[x+#]/.test(`${answer?.san ?? ''}${better ?? ''}`) ? 'tactical' : 'positional'
}

/** Kind, theme and side of a mistake */
function sortOut(chess: Chess, game: Game, ply: number, san: string, motif: Motif | null, better: string | undefined): Pick<TacticalError, 'kind' | 'theme' | 'side'> {
  const kind = kindOf(chess, game, ply, san, motif, better)
  if (kind === 'trade' && /^[a-h]/.test(san)) return { kind, theme: 'pawnTrade' }
  if (kind !== 'tactical') return { kind }
  const found = themeOf(chess, game, ply, san, motif, better)
  return { kind: found.theme === 'pieceTrade' || found.theme === 'pawnTrade' ? 'trade' : kind, ...found }
}

export const tacticsCache = new WeakMap<Game, GameTactics>()

/** Tactical mistakes of the user in an analysed game */
export function tacticsOf(game: Game): GameTactics {
  const known = tacticsCache.get(game)
  if (known) return known
  const result: GameTactics = { moves: 0, mateChances: 0, errors: [] }
  const evals = game.evals ?? []
  const own = game.color === 'white' ? 0 : 1
  const white = own === 0
  const interesting: { ply: number; missedMate: boolean }[] = []
  for (let ply = own; ply < game.moves.length; ply += 2) {
    const before = ply ? evals[ply - 1] : START_EVAL
    const after = evals[ply]
    const loss = lossOf(before, after, white)
    if (loss === null) continue
    result.moves++
    const mate = mateFor(before, white) !== null
    if (mate) result.mateChances++
    // A longer mate is still a mate
    const missedMate = mate && !('mate' in after! && (white ? after.mate > 0 : after.mate < 0))
    if (missedMate || loss >= THRESHOLDS.mistake) interesting.push({ ply, missedMate })
  }
  const fens = interesting.length ? positionsOf(game) : []
  for (const { ply, missedMate } of interesting) {
    const chess = new Chess(fens[ply])
    const san = game.moves[ply]
    const found = missedMate ? { motif: 'missedMate' as const, better: parse(chess, game.best?.[ply])?.san } : explain(chess, game, ply, san)
    result.errors.push({ ply, played: san, ...found, ...sortOut(chess, game, ply, san, found.motif, found.better) })
  }
  tacticsCache.set(game, result)
  return result
}
