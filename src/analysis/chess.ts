// A small, fast chess board for replaying and explaining many games. It gives the same moves and FENs as
// chess.js, but names of moves and FENs are only built when somebody asks for them.

export type Side = 'w' | 'b'
export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type Square = string

export interface Move {
  color: Side
  from: Square
  to: Square
  piece: PieceSymbol
  captured?: PieceSymbol
  promotion?: PieceSymbol
  readonly san: string
  /** FEN before and after the move */
  readonly before: string
  readonly after: string
}

export interface Piece {
  type: PieceSymbol
  color: Side
  square: Square
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// Squares are 0 (a8) to 63 (h1), as in a FEN. Pieces are 1 to 6 for White and 9 to 14 for Black.
const [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] = [1, 2, 3, 4, 5, 6]
const BLACK = 8
const TYPES: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k']
const LETTERS = ' PNBRQK  pnbrqk'
const NAMES = Array.from({ length: 64 }, (_, i) => 'abcdefgh'[i & 7] + (8 - (i >> 3)))
const indexOf = (square: string) => (56 - square.charCodeAt(1)) * 8 + square.charCodeAt(0) - 97

function targets(steps: number[][], far: boolean): Int8Array[][] {
  return NAMES.map((_, i) =>
    steps.map(([dr, dc]) => {
      const line: number[] = []
      for (let row = (i >> 3) + dr, column = (i & 7) + dc; row >= 0 && row < 8 && column >= 0 && column < 8; row += dr, column += dc) {
        line.push(row * 8 + column)
        if (!far) break
      }
      return Int8Array.from(line)
    }).filter((line) => line.length),
  )
}
const STRAIGHT = [[-1, 0], [0, -1], [0, 1], [1, 0]]
const DIAGONAL = [[-1, -1], [-1, 1], [1, -1], [1, 1]]
const flat = (lines: Int8Array[][]) => lines.map((l) => Int8Array.from(l.flatMap((x) => [...x])))
const KNIGHT_TO = flat(targets([[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], false))
const KING_TO = flat(targets([...STRAIGHT, ...DIAGONAL], false))
const ROOK_LINES = targets(STRAIGHT, true)
const BISHOP_LINES = targets(DIAGONAL, true)

/** Castling rights that are lost when something moves from or to a square: K 1, Q 2, k 4, q 8 */
const RIGHTS = new Uint8Array(64)
RIGHTS[63] = 1; RIGHTS[56] = 2; RIGHTS[60] = 3; RIGHTS[7] = 4; RIGHTS[0] = 8; RIGHTS[4] = 12

/** A move is one number: from, to, promoted piece and whether it is en passant or castling */
const pack = (from: number, to: number, promotion = 0, special = 0) => from | (to << 6) | (promotion << 12) | (special << 15)

class PlayedMove implements Move {
  color: Side
  from: Square
  to: Square
  piece: PieceSymbol
  captured?: PieceSymbol
  promotion?: PieceSymbol
  #board: Chess
  #code: number
  #san: string | undefined
  #after: string | undefined

  /** `board` is a copy with the position before the move */
  constructor(board: Chess, code: number) {
    const [from, to, promotion] = [code & 63, (code >> 6) & 63, (code >> 12) & 7]
    this.color = board.turn()
    this.from = NAMES[from]
    this.to = NAMES[to]
    this.piece = TYPES[(board.squares[from] & 7) - 1]
    const taken = code >> 15 && this.piece === 'p' ? PAWN : board.squares[to] & 7
    if (taken) this.captured = TYPES[taken - 1]
    if (promotion) this.promotion = TYPES[promotion - 1]
    this.#board = board
    this.#code = code
  }

  get san(): string {
    return (this.#san ??= this.#board.sanOf(this.#code))
  }

  get before(): string {
    return this.#board.fen()
  }

  get after(): string {
    if (this.#after === undefined) {
      this.#board.play(this.#code)
      this.#after = this.#board.fen()
      this.#board.undo()
    }
    return this.#after
  }
}

export class Chess {
  /** only for reading */
  readonly squares = new Int8Array(64)
  #white = true
  #rights = 0
  #passant = -1
  #half = 0
  #number = 1
  #kings = [-1, -1]
  /** Everything needed to take moves back: code, taken piece, rights, en passant, half moves */
  #past: number[] = []

  constructor(fen: string = START) {
    const [board, turn, rights, passant, half, number] = fen.split(' ')
    let i = 0
    for (const c of board) {
      if (c === '/') continue
      if (c <= '8') i += Number(c)
      else this.squares[i++] = LETTERS.indexOf(c)
    }
    this.#kings = [this.squares.indexOf(KING), this.squares.indexOf(KING | BLACK)]
    this.#white = turn === 'w'
    for (const [k, letter] of [...'KQkq'].entries()) if (rights.includes(letter)) this.#rights |= 1 << k
    this.#passant = passant === '-' ? -1 : indexOf(passant)
    this.#half = Number(half)
    this.#number = Number(number)
  }

  #copy(): Chess {
    const next = new Chess('8/8/8/8/8/8/8/8 w - - 0 1')
    next.squares.set(this.squares)
    next.#white = this.#white
    next.#rights = this.#rights
    next.#passant = this.#passant
    next.#half = this.#half
    next.#number = this.#number
    next.#kings = [...this.#kings]
    return next
  }

  turn(): Side {
    return this.#white ? 'w' : 'b'
  }

  get(square: Square): { type: PieceSymbol; color: Side } | undefined {
    const piece = this.squares[indexOf(square)]
    return piece ? { type: TYPES[(piece & 7) - 1], color: piece & BLACK ? 'b' : 'w' } : undefined
  }

  /** All pieces from a8 to h1 */
  pieces(): Piece[] {
    const list: Piece[] = []
    for (let i = 0; i < 64; i++) {
      const piece = this.squares[i]
      if (piece) list.push({ type: TYPES[(piece & 7) - 1], color: piece & BLACK ? 'b' : 'w', square: NAMES[i] })
    }
    return list
  }

  /** Squares of the pieces that attack this one, from a8 to h1. Pinned pieces attack as well. */
  attackers(square: Square, by: Side): Square[] {
    return this.#attackersOf(indexOf(square), by === 'w').map((i) => NAMES[i])
  }

  #attackersOf(at: number, white: boolean): number[] {
    const { squares } = this
    const side = white ? 0 : BLACK
    const found: number[] = []
    for (const from of KNIGHT_TO[at]) if (squares[from] === (KNIGHT | side)) found.push(from)
    for (const from of KING_TO[at]) if (squares[from] === (KING | side)) found.push(from)
    const row = at + (white ? 8 : -8)
    if (row >= 0 && row < 64) {
      if ((at & 7) > 0 && squares[row - 1] === (PAWN | side)) found.push(row - 1)
      if ((at & 7) < 7 && squares[row + 1] === (PAWN | side)) found.push(row + 1)
    }
    for (const [lines, kind] of [[ROOK_LINES[at], ROOK], [BISHOP_LINES[at], BISHOP]] as const) {
      for (const line of lines) {
        for (let k = 0; k < line.length; k++) {
          const piece = squares[line[k]]
          if (!piece) continue
          if (piece === (kind | side) || piece === (QUEEN | side)) found.push(line[k])
          break
        }
      }
    }
    return found.sort((a, b) => a - b)
  }

  #isAttacked(at: number, white: boolean): boolean {
    const { squares } = this
    const side = white ? 0 : BLACK
    const row = at + (white ? 8 : -8)
    if (row >= 0 && row < 64 && (((at & 7) > 0 && squares[row - 1] === (PAWN | side)) || ((at & 7) < 7 && squares[row + 1] === (PAWN | side)))) return true
    const knights = KNIGHT_TO[at]
    for (let k = 0; k < knights.length; k++) if (squares[knights[k]] === (KNIGHT | side)) return true
    const kings = KING_TO[at]
    for (let k = 0; k < kings.length; k++) if (squares[kings[k]] === (KING | side)) return true
    return this.#onLine(ROOK_LINES[at], ROOK | side, QUEEN | side) || this.#onLine(BISHOP_LINES[at], BISHOP | side, QUEEN | side)
  }

  #onLine(lines: Int8Array[], a: number, b: number): boolean {
    for (let l = 0; l < lines.length; l++) {
      const line = lines[l]
      for (let k = 0; k < line.length; k++) {
        const piece = this.squares[line[k]]
        if (!piece) continue
        if (piece === a || piece === b) return true
        break
      }
    }
    return false
  }

  play(code: number): void {
    const { squares } = this
    const from = code & 63
    const to = (code >> 6) & 63
    const promotion = (code >> 12) & 7
    const special = code >> 15
    const piece = squares[from]
    const taken = squares[to]
    this.#past.push(code, taken, this.#rights, this.#passant, this.#half)
    squares[to] = promotion ? promotion | (piece & BLACK) : piece
    squares[from] = 0
    this.#passant = -1
    const kind = piece & 7
    if (kind === KING) {
      this.#kings[this.#white ? 0 : 1] = to
      if (special) {
        const short = to > from
        squares[short ? to - 1 : to + 1] = squares[short ? to + 1 : to - 2]
        squares[short ? to + 1 : to - 2] = 0
      }
    } else if (kind === PAWN) {
      if (special) squares[this.#white ? to + 8 : to - 8] = 0
      else if (from - to === 16 || to - from === 16) {
        const enemy = PAWN | (this.#white ? BLACK : 0)
        if (((to & 7) > 0 && squares[to - 1] === enemy) || ((to & 7) < 7 && squares[to + 1] === enemy)) this.#passant = (from + to) >> 1
      }
    }
    this.#rights &= ~(RIGHTS[from] | RIGHTS[to])
    this.#half = kind === PAWN || taken ? 0 : this.#half + 1
    if (!this.#white) this.#number++
    this.#white = !this.#white
  }

  undo(): void {
    const { squares } = this
    const past = this.#past
    this.#half = past.pop()!
    this.#passant = past.pop()!
    this.#rights = past.pop()!
    const taken = past.pop()!
    const code = past.pop()!
    const from = code & 63
    const to = (code >> 6) & 63
    this.#white = !this.#white
    if (!this.#white) this.#number--
    const piece = (code >> 12) & 7 ? PAWN | (this.#white ? 0 : BLACK) : squares[to]
    squares[from] = piece
    squares[to] = taken
    if ((piece & 7) === KING) {
      this.#kings[this.#white ? 0 : 1] = from
      if (code >> 15) {
        const short = to > from
        squares[short ? to + 1 : to - 2] = squares[short ? to - 1 : to + 1]
        squares[short ? to - 1 : to + 1] = 0
      }
    } else if (code >> 15) squares[this.#white ? to + 8 : to - 8] = PAWN | (this.#white ? BLACK : 0)
  }

  /** The king of the side to move is not attacked after the move */
  #isLegal(code: number): boolean {
    const white = this.#white
    this.play(code)
    const king = this.#kings[white ? 0 : 1]
    const legal = king < 0 || !this.#isAttacked(king, !white)
    this.undo()
    return legal
  }

  /** Moves of the piece on a square, without looking at the own king. `only` limits them to one target. */
  #from(from: number, only = -1): number[] {
    const { squares } = this
    const list: number[] = []
    const white = this.#white
    const piece = squares[from]
    const kind = piece & 7
    const free = (to: number) => !squares[to] || (squares[to] & BLACK) === (white ? BLACK : 0)
    const add = (to: number) => {
      if ((only < 0 || only === to) && free(to)) list.push(pack(from, to))
    }
    if (kind === PAWN) {
      const step = white ? -8 : 8
      const push = (to: number, special = 0) => {
        if (only >= 0 && only !== to) return
        if (to < 8 || to > 55) for (const p of [KNIGHT, BISHOP, ROOK, QUEEN]) list.push(pack(from, to, p))
        else list.push(pack(from, to, 0, special))
      }
      if (!squares[from + step]) {
        push(from + step)
        if (from >> 3 === (white ? 6 : 1) && !squares[from + 2 * step]) push(from + 2 * step)
      }
      for (const side of [-1, 1]) {
        if ((from & 7) + side < 0 || (from & 7) + side > 7) continue
        const to = from + step + side
        if (squares[to] ? (squares[to] & BLACK) === (white ? BLACK : 0) : to === this.#passant) push(to, squares[to] ? 0 : 1)
      }
    } else if (kind === KNIGHT || kind === KING) {
      for (const to of (kind === KNIGHT ? KNIGHT_TO : KING_TO)[from]) add(to)
      if (kind === KING && this.#rights & (white ? 3 : 12)) {
        const enemy = !white
        const calm = (...at: number[]) => at.every((s) => !this.#isAttacked(s, enemy))
        if (this.#rights & (white ? 1 : 4) && (only < 0 || only === from + 2) && !squares[from + 1] && !squares[from + 2] && calm(from, from + 1, from + 2)) list.push(pack(from, from + 2, 0, 1))
        if (this.#rights & (white ? 2 : 8) && (only < 0 || only === from - 2) && !squares[from - 1] && !squares[from - 2] && !squares[from - 3] && calm(from, from - 1, from - 2)) list.push(pack(from, from - 2, 0, 1))
      }
    } else {
      for (const lines of kind === ROOK ? [ROOK_LINES[from]] : kind === BISHOP ? [BISHOP_LINES[from]] : [ROOK_LINES[from], BISHOP_LINES[from]]) {
        for (const line of lines) {
          for (let k = 0; k < line.length; k++) {
            add(line[k])
            if (squares[line[k]]) break
          }
        }
      }
    }
    return list
  }

  #own(from: number, kind = 0): boolean {
    const piece = this.squares[from]
    return piece !== 0 && (piece & BLACK) === (this.#white ? 0 : BLACK) && (!kind || (piece & 7) === kind)
  }

  /** Legal moves to a square, of all pieces or of one kind */
  #to(to: number, kind = 0): number[] {
    const list: number[] = []
    for (let from = 0; from < 64; from++) if (this.#own(from, kind)) for (const code of this.#from(from, to)) if (this.#isLegal(code)) list.push(code)
    return list
  }

  hasMove(): boolean {
    for (let from = 0; from < 64; from++) if (this.#own(from) && this.#from(from).some((code) => this.#isLegal(code))) return true
    return false
  }

  isCheck(): boolean {
    return this.#isAttacked(this.#kings[this.#white ? 0 : 1], !this.#white)
  }

  /** Nobody can give mate: bare kings, one knight or bishop, or only bishops on squares of one colour */
  isInsufficientMaterial(): boolean {
    let knights = 0
    const bishops = [0, 0]
    for (let i = 0; i < 64; i++) {
      const kind = this.squares[i] & 7
      if (!kind || kind === KING) continue
      if (kind === KNIGHT) knights++
      else if (kind === BISHOP) bishops[((i >> 3) + i) & 1]++
      else return false
    }
    return knights ? knights === 1 && !bishops[0] && !bishops[1] : !bishops[0] || !bishops[1]
  }

  sanOf(code: number): string {
    const from = code & 63
    const to = (code >> 6) & 63
    const kind = this.squares[from] & 7
    const special = code >> 15
    let san = ''
    if (kind === KING && special) san = to > from ? 'O-O' : 'O-O-O'
    else {
      const takes = this.squares[to] !== 0 || special !== 0
      if (kind === PAWN) san = takes ? NAMES[from][0] : ''
      else {
        san = LETTERS[kind]
        if (kind !== KING) {
          const others = this.#to(to, kind).map((c) => c & 63).filter((f) => f !== from)
          const sameRow = others.some((f) => f >> 3 === from >> 3)
          const sameColumn = others.some((f) => (f & 7) === (from & 7))
          if (others.length) san += sameRow && sameColumn ? NAMES[from] : sameColumn ? NAMES[from][1] : NAMES[from][0]
        }
      }
      san += (takes ? 'x' : '') + NAMES[to]
      const promotion = (code >> 12) & 7
      if (promotion) san += `=${LETTERS[promotion]}`
    }
    this.play(code)
    if (this.isCheck()) san += this.hasMove() ? '+' : '#'
    this.undo()
    return san
  }

  #parse(san: string): number {
    const text = san.replace(/[+#!?=]/g, '')
    if (text.startsWith('O-O')) {
      const king = this.#kings[this.#white ? 0 : 1]
      return this.#from(king, king + (text === 'O-O' ? 2 : -2)).find((c) => c >> 15 && this.#isLegal(c)) ?? -1
    }
    let end = text.length
    let promotion = 0
    if ('NBRQ'.includes(text[end - 1])) promotion = LETTERS.indexOf(text[--end])
    const to = indexOf(text.slice(end - 2, end))
    const kind = Math.max(PAWN, 'PNBRQK'.indexOf(text[0]) + 1)
    // What is left between the piece and the target tells pieces of one kind apart
    const hint = text.slice(kind === PAWN ? 0 : 1, end - 2).replace('x', '')
    for (let from = 0; from < 64; from++) {
      if (!this.#own(from, kind)) continue
      if (hint && ![...hint].every((c) => NAMES[from].includes(c))) continue
      for (const code of this.#from(from, to)) if (((code >> 12) & 7) === promotion && this.#isLegal(code)) return code
    }
    return -1
  }

  /** Plays a move in SAN that only has to be replayed. Throws if it is illegal. */
  replay(san: string): void {
    const code = this.#parse(san)
    if (code < 0) throw new Error(`Invalid move: ${san}`)
    this.play(code)
  }

  /** Looks a move up without playing it, null if it is illegal */
  find(move: string | { from: string; to: string; promotion?: string }): Move | null {
    const code = this.#codeOf(move)
    return code < 0 ? null : new PlayedMove(this.#copy(), code)
  }

  #codeOf(move: string | { from: string; to: string; promotion?: string }): number {
    if (typeof move === 'string') return this.#parse(move)
    const from = indexOf(move.from)
    if (!this.#own(from)) return -1
    return this.#from(from, indexOf(move.to)).find((c) => (!((c >> 12) & 7) || LETTERS[(c >> 12) & 7].toLowerCase() === move.promotion) && this.#isLegal(c)) ?? -1
  }

  /** Plays a move and describes it. Throws if it is illegal. */
  move(move: string | { from: string; to: string; promotion?: string }): Move {
    const found = this.find(move)
    if (!found) throw new Error(`Invalid move: ${JSON.stringify(move)}`)
    this.play(this.#codeOf(move))
    return found
  }

  /** Plays a move that is only a means to an end. False if it is illegal. */
  tryMove(from: Square, to: Square, promotion?: PieceSymbol): boolean {
    const code = this.#codeOf({ from, to, promotion })
    if (code >= 0) this.play(code)
    return code >= 0
  }

  /** Legal moves to a square */
  movesTo(square: Square): Move[] {
    const codes = this.#to(indexOf(square))
    if (!codes.length) return []
    const before = this.#copy()
    return codes.map((code) => new PlayedMove(before, code))
  }

  /** The en passant square is only given if the capture is legal */
  fen(): string {
    let fen = ''
    for (let row = 0; row < 64; row += 8) {
      if (row) fen += '/'
      let empty = 0
      for (let i = row; i < row + 8; i++) {
        const piece = this.squares[i]
        if (!piece) empty++
        else {
          if (empty) fen += empty
          empty = 0
          fen += LETTERS[piece]
        }
      }
      if (empty) fen += empty
    }
    let rights = ''
    for (let k = 0; k < 4; k++) if (this.#rights & (1 << k)) rights += 'KQkq'[k]
    let passant = '-'
    if (this.#passant >= 0 && this.#to(this.#passant, PAWN).length) passant = NAMES[this.#passant]
    return `${fen} ${this.#white ? 'w' : 'b'} ${rights || '-'} ${passant} ${this.#half} ${this.#number}`
  }
}
