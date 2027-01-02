// Reads ChessBase databases, the classic format (.cbh) and the new one (.2cbh). Only the main line is kept.
// A database is a set of files with the same name: headers, moves, and names. All of them are only read.
//
// The formats are not documented by ChessBase. This reader follows cbvault
// (MIT, Copyright (c) 2026 cbvault Contributors, https://github.com/itshak/cbvault).
// Squares are numbered as ChessBase does it: a1 = 0, a2 = 1, b1 = 8.

import type { Speed } from '../model/game'
import { MODE_TABLES } from './chessbase-tables'
import { UNREADABLE, type RawGame } from './pgn'

export interface DatabaseFile {
  name: string
  bytes: Uint8Array
}

const REQUIRED = {
  classic: ['cbh', 'cbg', 'cbp', 'cbt'],
  modern: ['2cbh', '2cbg', '2lid'],
}
export const CHESSBASE_EXTENSIONS = [...REQUIRED.classic, ...REQUIRED.modern]

const extensionOf = (name: string) => name.slice(name.lastIndexOf('.') + 1).toLowerCase()
export const isChessBase = (name: string) => CHESSBASE_EXTENSIONS.includes(extensionOf(name))

export interface ChessBaseResult {
  /** the games of each database, in the order of the file */
  databases: RawGame[][]
  /** names of the files that have to be chosen as well */
  missing: string[]
  /** names of the chosen files that wait for those */
  waiting: string[]
  /** databases that could not be read */
  broken: string[]
}

export function readChessBase(files: DatabaseFile[]): ChessBaseResult {
  const sets = new Map<string, { name: string; kind: keyof typeof REQUIRED; files: Map<string, Uint8Array>; chosen: string[] }>()
  for (const file of files) {
    const extension = extensionOf(file.name)
    const name = file.name.slice(0, -extension.length - 1)
    const kind = REQUIRED.modern.includes(extension) ? 'modern' : 'classic'
    const key = `${kind}/${name.toLowerCase()}`
    const set = sets.get(key) ?? { name, kind, files: new Map<string, Uint8Array>(), chosen: [] as string[] }
    set.files.set(extension, file.bytes)
    set.chosen.push(file.name)
    sets.set(key, set)
  }

  const result: ChessBaseResult = { databases: [], missing: [], waiting: [], broken: [] }
  for (const { name, kind, files: found, chosen } of sets.values()) {
    const missing = REQUIRED[kind].filter((extension) => !found.has(extension))
    if (missing.length) {
      result.missing.push(...missing.map((extension) => `${name}.${extension}`))
      result.waiting.push(...chosen)
      continue
    }
    const parts = REQUIRED[kind].map((extension) => new Bytes(found.get(extension)!))
    try {
      result.databases.push(kind === 'modern' ? readModern(parts[0], parts[1], parts[2]) : readClassic(parts[0], parts[1], parts[2], parts[3]))
    } catch {
      result.broken.push(name)
    }
  }
  return result
}

/** Reads numbers and texts. Everything outside the file throws a RangeError. */
class Bytes {
  readonly length: number
  private readonly view: DataView

  constructor(readonly data: Uint8Array) {
    this.length = data.length
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  }
  u8 = (at: number) => this.view.getUint8(at)
  u16 = (at: number, little = false) => this.view.getUint16(at, little)
  i16 = (at: number, little = false) => this.view.getInt16(at, little)
  u24 = (at: number) => (this.u8(at) << 16) | this.u16(at + 1)
  u32 = (at: number, little = false) => this.view.getUint32(at, little)
  i32 = (at: number, little = false) => this.view.getInt32(at, little)
  /** Offsets and ids stay far below the limit of exact numbers */
  i64 = (at: number, little = false) => Number(this.view.getBigInt64(at, little))
  part(at: number, length: number): Uint8Array {
    if (at < 0 || length < 0 || at + length > this.length) throw new RangeError('outside the file')
    return this.data.subarray(at, at + length)
  }
}

const UTF8 = new TextDecoder('utf-8', { fatal: true })
const WESTERN = new TextDecoder('windows-1252')

/** Old programs wrote Windows-1252, newer ones UTF-8. A zero byte ends the text. */
function text(bytes: Uint8Array): string {
  const end = bytes.indexOf(0)
  const used = end < 0 ? bytes : bytes.subarray(0, end)
  try {
    return UTF8.decode(used).trim()
  } catch {
    return WESTERN.decode(used).trim()
  }
}

/** Forfeits were not played and count as no result */
const RESULTS = ['0-1', '1/2-1/2', '1-0']

interface Tournament {
  title: string
  place: string
  /** kind of the event, its high bits tell the speed */
  type: number
}

interface Head {
  white: string
  black: string
  tournament: Tournament | null
  /** packed as year, month and day */
  date: number
  round: number
  subround: number
  whiteElo: number
  blackElo: number
  result: number
  /** does not start from the usual position */
  setup: boolean
}

function speedOfEvent(type: number): Speed | undefined {
  if (type & 0x20) return 'blitz'
  if (type & 0x40) return 'rapid'
  if (type & 0x80) return 'correspondence'
  return undefined
}

/** Writes the tags as ChessBase does in a PGN file, so the same game from both files counts once */
function rawGame(head: Head, readMoves: () => string[]): RawGame {
  const part = (value: number, digits: number) => (value ? String(value).padStart(digits, '0') : '?'.repeat(digits))
  const tags: Record<string, string> = {
    Event: head.tournament?.title || '?',
    Site: head.tournament?.place || '?',
    Date: `${part((head.date >> 9) & 0xfff, 4)}.${part((head.date >> 5) & 15, 2)}.${part(head.date & 31, 2)}`,
    Round: head.round > 0 ? `${head.round}${head.subround > 0 ? `.${head.subround}` : ''}` : '?',
    White: head.white,
    Black: head.black,
  }
  if (head.whiteElo > 0) tags.WhiteElo = String(head.whiteElo)
  if (head.blackElo > 0) tags.BlackElo = String(head.blackElo)
  if (head.setup) tags.Variant = 'From Position'
  let moves: string[] | undefined
  return {
    tags,
    // A database can hold millions of games, but only those of the user are looked at
    get moves() {
      return (moves ??= readMoves())
    },
    clocks: [],
    result: RESULTS[head.result] ?? '*',
    speed: head.tournament ? speedOfEvent(head.tournament.type) : undefined,
  }
}

const playerName = (last: string, first: string) => (last && first ? `${last}, ${first}` : last || first || '?')

/** Looks up each id once, a player is named in many games */
function cached<T>(read: (id: number) => T): (id: number) => T {
  const known = new Map<number, T>()
  return (id) => {
    if (!known.has(id)) known.set(id, read(id))
    return known.get(id)!
  }
}

// --- Classic format, numbers are big-endian except in the name files

const CLASSIC_RECORD = 46
const NAMES_MAGIC = 1_234_567_890
const DELETED_NAME = -999

/** Position of the data of an entry in a name file, null if there is none */
function classicNames(file: Bytes): (id: number) => number | null {
  if (file.i32(8, true) !== NAMES_MAGIC) throw new Error('not a name file')
  const size = 9 + file.i32(0x0c, true)
  const start = 28 + file.i32(0x18, true)
  return (id) => {
    const at = start + id * size
    return at + size > file.length || file.i32(at, true) === DELETED_NAME ? null : at + 9
  }
}

function readClassic(headers: Bytes, moves: Bytes, players: Bytes, tournaments: Bytes): RawGame[] {
  if (headers.u16(3) !== CLASSIC_RECORD) throw new Error('unknown record size')
  const playerAt = classicNames(players)
  const tournamentAt = classicNames(tournaments)
  const player = cached((id) => {
    const at = playerAt(id)
    return at === null ? '?' : playerName(text(players.part(at, 30)), text(players.part(at + 30, 20)))
  })
  const tournament = cached((id): Tournament | null => {
    const at = tournamentAt(id)
    return at === null ? null : { title: text(tournaments.part(at, 40)), place: text(tournaments.part(at + 40, 30)), type: tournaments.u8(at + 0x4a) }
  })

  const games: RawGame[] = []
  for (let at = CLASSIC_RECORD; at + CLASSIC_RECORD <= headers.length; at += CLASSIC_RECORD) {
    // Bit 0 is set for every entry, bit 1 for texts, bit 7 for deleted games
    if ((headers.u8(at) & 0x83) !== 1) continue
    const offset = headers.u32(at + 1)
    const flags = offset + 4 <= moves.length ? moves.u8(offset) : 0
    games.push(
      rawGame(
        {
          white: player(headers.u24(at + 0x09)),
          black: player(headers.u24(at + 0x0c)),
          tournament: tournament(headers.u24(at + 0x0f)),
          date: headers.u24(at + 0x18),
          result: headers.u8(at + 0x1b),
          round: headers.u8(at + 0x1d),
          subround: headers.u8(at + 0x1e),
          whiteElo: headers.u16(at + 0x1f),
          blackElo: headers.u16(at + 0x21),
          // Modes 10 and 11 are Chess960
          setup: (flags & 0x40) !== 0 || (flags & 0x3f) === 10 || (flags & 0x3f) === 11,
        },
        () => {
          try {
            return classicMoves(flags & 0x3f, moves.part(offset + 4, moves.u24(offset + 1) - 4))
          } catch {
            return [UNREADABLE]
          }
        },
      ),
    )
  }
  return games
}

const square = (file: number, rank: number) => file * 8 + rank
const nameOf = (at: number) => 'abcdefgh'[at >> 3] + ((at & 7) + 1)

const PROMOTIONS = ['q', 'r', 'b', 'n']
const QUEEN = 0
const ROOK = 1
const BISHOP = 2
const KNIGHT = 3
const PAWN = 4
const KING = 5

/** The pieces of one kind and side. Only the first three have a number that a one-byte move can name. */
class PieceList {
  constructor(
    private readonly squares: number[],
    private numbered = squares.length,
  ) {}
  get(index: number): number | undefined {
    return index < this.numbered ? this.squares[index] : undefined
  }
  /** A new piece gets the next number while there is one left */
  add(at: number) {
    if (this.numbered < 3) this.squares.splice(this.numbered++, 0, at)
    else this.squares.push(at)
  }
  remove(at: number) {
    const i = this.squares.indexOf(at)
    if (i < 0) return
    this.squares.splice(i, 1)
    if (i < this.numbered) this.numbered--
  }
  move(from: number, to: number) {
    const i = this.squares.indexOf(from)
    if (i >= 0) this.squares[i] = to
  }
}

/** The pieces of both sides in the order in which the moves number them. Moves are not checked here. */
class Position {
  side = 0
  private readonly board = new Map<number, { side: number; kind: number }>()
  private readonly lists: PieceList[][]
  /** Pawns keep their number for the whole game */
  private readonly pawns: (number | undefined)[][]
  private readonly kings = [square(4, 0), square(4, 7)]

  constructor() {
    const back = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK]
    const files = [0, 1, 2, 3, 4, 5, 6, 7]
    for (const side of [0, 1]) {
      for (const file of files) {
        this.board.set(square(file, side * 7), { side, kind: back[file] })
        this.board.set(square(file, side ? 6 : 1), { side, kind: PAWN })
      }
    }
    this.lists = [0, 7].map((rank) => [[3], [0, 7], [2, 5], [1, 6]].map((on) => new PieceList(on.map((file) => square(file, rank)))))
    this.pawns = [1, 6].map((rank) => files.map((file) => square(file, rank)))
  }

  find(kind: number, index: number): number | undefined {
    if (kind === KING) return this.kings[this.side]
    return kind === PAWN ? this.pawns[this.side][index] : this.lists[this.side][kind].get(index)
  }

  /** Plays a move and returns it as "e2e4". `promotion` is only used if a pawn reaches the last rank. */
  play(from: number, to: number, promotion: number): string {
    const piece = this.board.get(from)
    if (piece?.side !== this.side || this.board.get(to)?.side === this.side) throw new Error('impossible move')
    const { kind } = piece
    const promotes = kind === PAWN && (to % 8 === 0 || to % 8 === 7)
    const enPassant = kind === PAWN && from >> 3 !== to >> 3 && !this.board.has(to)
    this.take(enPassant ? square(to >> 3, from % 8) : to)
    this.board.delete(from)
    this.board.set(to, { side: this.side, kind: promotes ? promotion : kind })

    if (kind === KING) {
      this.kings[this.side] = to
      if (from >> 3 === 4 && Math.abs((to >> 3) - 4) === 2) {
        const [corner, beside] = to >> 3 === 6 ? [7, 5] : [0, 3]
        this.board.delete(square(corner, to % 8))
        this.board.set(square(beside, to % 8), { side: this.side, kind: ROOK })
        this.lists[this.side][ROOK].move(square(corner, to % 8), square(beside, to % 8))
      }
    } else if (kind === PAWN) {
      const pawns = this.pawns[this.side]
      pawns[pawns.indexOf(from)] = promotes ? undefined : to
      if (promotes) this.lists[this.side][promotion].add(to)
    } else {
      this.lists[this.side][kind].move(from, to)
    }
    this.side = 1 - this.side
    return nameOf(from) + nameOf(to) + (promotes ? PROMOTIONS[promotion] : '')
  }

  private take(at: number) {
    const taken = this.board.get(at)
    if (!taken || taken.kind === KING) return
    this.board.delete(at)
    if (taken.kind === PAWN) {
      const pawns = this.pawns[taken.side]
      pawns[pawns.indexOf(at)] = undefined
    } else {
      this.lists[taken.side][taken.kind].remove(at)
    }
  }
}

type Step = [file: number, rank: number]
const KING_STEPS: Step[] = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]
const KNIGHT_STEPS: Step[] = [[2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]]
const STRAIGHT: Step[] = [[0, 1], [1, 0]]
const DIAGONAL: Step[] = [[1, 1], [1, -1]]

interface Code {
  kind: number
  index: number
  step: Step
}

/** What each value of a one-byte move means. Steps run over the edge, so "seven up" is also "one down". */
const CODES = (() => {
  const codes: Code[] = []
  const add = (first: number, kind: number, index: number, steps: Step[]) => steps.forEach((step, i) => (codes[first + i] = { kind, index, step }))
  const lines = (directions: Step[]) => directions.flatMap(([file, rank]) => [1, 2, 3, 4, 5, 6, 7].map((n): Step => [file * n, rank * n]))
  add(1, KING, 0, KING_STEPS)
  add(9, KING, 0, [[2, 0], [-2, 0]])
  ;[11, 143, 171].forEach((first, i) => add(first, QUEEN, i, lines([...STRAIGHT, ...DIAGONAL])))
  ;[39, 53, 199].forEach((first, i) => add(first, ROOK, i, lines(STRAIGHT)))
  ;[67, 81, 213].forEach((first, i) => add(first, BISHOP, i, lines(DIAGONAL)))
  ;[95, 103, 227].forEach((first, i) => add(first, KNIGHT, i, KNIGHT_STEPS))
  // Seen from the side to move
  for (let pawn = 0; pawn < 8; pawn++) add(111 + 4 * pawn, PAWN, pawn, [[0, 1], [0, 2], [1, 1], [-1, 1]])
  return codes
})()

const TWO_BYTES = 235
const FILLER = 236
const VARIATION = 254
const END_OF_LINE = 255

const tables = cached((mode) => Uint8Array.from(MODE_TABLES[mode].match(/../g)!, (hex) => parseInt(hex, 16)))

/** Every byte is translated by a table and by the number of moves before it. The main line comes first. */
function classicMoves(mode: number, stream: Uint8Array): string[] {
  const table = tables(mode)
  const position = new Position()
  const moves: string[] = []
  const value = (i: number) => {
    if (i >= stream.length) throw new RangeError('move runs past the end')
    return mode === 0 ? table[(stream[i] - moves.length) & 255] : (table[stream[i]] - moves.length) & 255
  }
  const byWord = (word: number) => position.play(word & 63, (word >> 6) & 63, (word >> 12) & 3)

  try {
    if (mode === 5) {
      for (let i = 0; i < stream.length; i += 2) {
        const word = (value(i) << 8) | value(i + 1)
        moves.push(byWord(word))
        if (word & 0x4000) break
      }
      return moves
    }
    for (let i = 0; i < stream.length; i++) {
      const code = value(i)
      if (code === END_OF_LINE) break
      if (code === FILLER || code === VARIATION) continue
      if (code === TWO_BYTES) {
        moves.push(byWord((value(i + 1) << 8) | value(i + 2)))
        i += 2
        continue
      }
      const { kind, index, step } = CODES[code]
      const from = position.find(kind, index)!
      const forward = kind === PAWN && position.side ? -1 : 1
      const to = square(((from >> 3) + step[0] * (kind === PAWN ? forward : 1)) & 7, ((from & 7) + step[1] * forward) & 7)
      moves.push(position.play(from, to, QUEEN))
    }
    return moves
  } catch {
    return [...moves, UNREADABLE]
  }
}

// --- New format, numbers are little-endian except at the start of the name file

const HEADER_AT_LEAST = 192
const MOVES_MAGIC = 0x1122334455667788n
const DELETED_ENTRY = 0x9988776655443322n
const SET_UP = 0xfffb
const MOVES = 0xfffc
const ALTERNATIVE = 0xfffd
const LINE_END = 0xffff
const FIRST_CASTLING = 0xb129

/** Position and length of an entry in the name file, null if there is none */
function modernNames(file: Bytes): (type: number, id: number) => { at: number; end: number } | null {
  const plausible = (size: number) => size >= 64 && size <= 65536
  const little = !plausible(file.i32(0)) && plausible(file.i32(0, true))
  const start = file.i32(0, little)
  const types = file.i32(4, little)
  if (!plausible(start) || types < 2 || types > 32) throw new Error('unknown name file')
  const sizes = Array.from({ length: types }, (_, i) => file.i32(8 + 20 * i, little))
  const block = sizes.reduce((sum, size) => sum + size, 0)
  return (type, id) => {
    if (id < 0 || id >= file.i64(12 + 20 * type, little)) return null
    const at = start + id * block + sizes.slice(0, type).reduce((sum, size) => sum + size, 0)
    if (at + 4 > file.length) return null
    const length = file.i32(at, true)
    if (length <= 0 || length > sizes[type] - 4 || at + 4 + length > file.length) return null
    if (length === 16 && BigInt.asUintN(64, BigInt(file.u32(at + 4, true)) | (BigInt(file.u32(at + 8, true)) << 32n)) === DELETED_ENTRY) return null
    return { at: at + 4, end: at + 4 + length }
  }
}

function readModern(headers: Bytes, moves: Bytes, names: Bytes): RawGame[] {
  const size = headers.u16(0x0a, true)
  if (size < HEADER_AT_LEAST || size > 1024) throw new Error('unknown record size')
  const entry = modernNames(names)
  /** Two texts, each with its length before it */
  const texts = (type: number, id: number) => {
    const found = entry(type, id)
    if (!found) return null
    const first = names.i32(found.at, true)
    const second = names.i32(found.at + 4 + first, true)
    const end = found.at + 8 + first + second
    if (end > found.end) return null
    return { first: text(names.part(found.at + 4, first)), second: text(names.part(found.at + 8 + first, second)), end, last: found.end }
  }
  const player = cached((id) => {
    const name = texts(0, id)
    return name ? playerName(name.first, name.second) : '?'
  })
  const tournament = cached((id): Tournament | null => {
    const found = texts(1, id)
    // A date of four bytes comes before the kind of the event
    return found && { place: found.first, title: found.second, type: found.end + 4 < found.last ? names.u8(found.end + 4) : 0 }
  })

  const games: RawGame[] = []
  for (let at = size; at + size <= headers.length; at += size) {
    // Byte 2 is 1 for games, other values are texts, analyses or deleted entries
    if (headers.u8(at + 2) !== 1 || headers.u8(at) & 0x82) continue
    const offset = headers.i64(at + 0x08, true)
    let setup = false
    try {
      // Tag 2 is Chess960
      setup = (moves.u16(offset + 0x18, true) & 255) === 2 || moves.u16(offset + 0x1a, true) === SET_UP
    } catch {
      // The moves will be unreadable as well
    }
    games.push(
      rawGame(
        {
          white: player(headers.i64(at + 0x18, true)),
          black: player(headers.i64(at + 0x20, true)),
          tournament: tournament(headers.i64(at + 0x28, true)),
          date: headers.i32(at + 0xbc, true),
          result: headers.u8(at + 0x58),
          round: headers.i16(at + 0x5a, true),
          subround: headers.i16(at + 0x5c, true),
          whiteElo: headers.u16(at + 0x60, true),
          blackElo: headers.u16(at + 0x70, true),
          setup,
        },
        () => modernMoves(moves, offset),
      ),
    )
  }
  return games
}

function modernMoves(file: Bytes, offset: number): string[] {
  const moves: string[] = []
  try {
    const magic = BigInt(file.u32(offset, true)) | (BigInt(file.u32(offset + 4, true)) << 32n)
    const length = file.i32(offset + 8, true)
    const content = offset + 0x1a
    if (magic !== MOVES_MAGIC || content + length > file.length || file.u16(content, true) !== MOVES) return [UNREADABLE]
    for (let at = content + 2; at + 2 <= content + length; at += 2) {
      const word = file.u16(at, true)
      if (word === LINE_END) break
      if (word === ALTERNATIVE) continue
      const castling = word - FIRST_CASTLING
      const move = castling < 0 ? moveWords()[word] : castling < 4 ? ['O-O-O', 'O-O'][castling % 2] : UNREADABLE
      moves.push(move)
      if (move === UNREADABLE) break
    }
    return moves
  } catch {
    return [...moves, UNREADABLE]
  }
}

let words: string[] | undefined

/** The new format numbers every possible move of every piece, once for each piece that may be taken */
function moveWords(): string[] {
  if (words) return words
  const list: string[] = [UNREADABLE]
  const add = (from: number, to: number, times: number) => {
    for (let i = 0; i < times; i++) list.push(nameOf(from) + nameOf(to))
  }
  const around: Step[] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
  const jumps: Step[] = [[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2]]
  const diagonal: Step[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  const straight: Step[] = [[-1, 0], [0, -1], [1, 0], [0, 1]]
  const inside = (n: number) => n >= 0 && n < 8
  const pieces: [Step[], number][] = [[around, 1], [[...diagonal, ...straight], 7], [jumps, 1], [diagonal, 7], [straight, 7]]
  for (let side = 0; side < 2; side++) {
    for (const [steps, reach] of pieces) {
      for (let from = 0; from < 64; from++) {
        for (const [file, rank] of steps) {
          for (let n = 1; n <= reach; n++) {
            const [toFile, toRank] = [(from >> 3) + file * n, (from & 7) + rank * n]
            if (!inside(toFile) || !inside(toRank)) break
            // Nothing, queen, knight, bishop, rook or pawn taken
            add(from, square(toFile, toRank), 6)
          }
        }
      }
    }
  }
  const promote = (from: number, to: number) => {
    for (const piece of ['q', 'n', 'b', 'r']) list.push(nameOf(from) + nameOf(to) + piece)
  }
  for (const [forward, start, last, enPassant] of [[1, 1, 6, 4], [-1, 6, 1, 3]]) {
    for (let file = 0; file < 8; file++) {
      for (let rank = 1; rank < 7; rank++) {
        const from = square(file, rank)
        const ahead = square(file, rank + forward)
        if (rank === start) add(from, square(file, rank + 2 * forward), 1)
        if (rank === last) promote(from, ahead)
        else add(from, ahead, 1)
        for (const beside of [file - 1, file + 1].filter(inside)) {
          const to = square(beside, rank + forward)
          if (rank === last) for (let taken = 0; taken < 4; taken++) promote(from, to)
          else add(from, to, rank === enPassant ? 6 : 5)
        }
      }
    }
  }
  return (words = list)
}

/** For the test: the number of the first castling word follows from the moves before it */
export const wordCount = () => moveWords().length
export const wordOf = (move: string) => moveWords().indexOf(move)
