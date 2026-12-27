// Writes small ChessBase databases for the tests. No real file is part of the project.

type Bytes = number[]
const big = (value: number, size: number): Bytes => Array.from({ length: size }, (_, i) => Math.floor(value / 256 ** (size - 1 - i)) & 255)
const little = (value: number, size: number): Bytes => big(value, size).reverse()
const minusOne = (size: number): Bytes => Array(size).fill(255)
const utf8 = (value: string): Bytes => [...new TextEncoder().encode(value)]
const padded = (bytes: Bytes, size: number): Bytes => [...bytes, ...Array(size - bytes.length).fill(0)]
const put = (target: Bytes, at: number, bytes: Bytes) => bytes.forEach((b, i) => (target[at + i] = b))

export interface TestGame {
  white: number
  black: number
  /** a whole move record in the classic format, the content of one in the new format */
  moves: Bytes
  date: [year: number, month: number, day: number]
  /** 0 black won, 1 draw, 2 white won, 3 none */
  result: number
  /** 1 a game, 3 a text, 129 a deleted game */
  kind?: number
  tag?: number
}
export interface TestDatabase {
  players: [last: string, first: string][]
  event: string
  place: string
  type?: number
  games: TestGame[]
}

const packed = ([year, month, day]: TestGame['date']) => (year << 9) | (month << 5) | day

/** Mode and flags, length, then the stream */
export const classicRecord = (flags: number, stream: Bytes): Bytes => [flags, ...big(stream.length + 4, 3), ...stream]

export function classicFiles(name: string, db: TestDatabase, encode = utf8): { name: string; bytes: Uint8Array }[] {
  const moves: Bytes = Array(26).fill(0)
  const headers: Bytes = padded([0, 0, 44, 0, 46, 1], 46)
  for (const game of db.games) {
    const record: Bytes = Array(46).fill(0)
    record[0] = game.kind ?? 1
    put(record, 1, big(moves.length, 4))
    put(record, 9, big(game.white, 3))
    put(record, 12, big(game.black, 3))
    put(record, 0x18, big(packed(game.date), 3))
    record[0x1b] = game.result
    put(record, 0x1d, [3, 1])
    put(record, 0x1f, [...big(1810, 2), ...big(1795, 2)])
    headers.push(...record)
    moves.push(...game.moves)
  }
  const names = (size: number, entries: Bytes[]) => [
    ...[entries.length, 0, 1234567890, size, 0, entries.length, 0].flatMap((v) => little(v, 4)),
    ...entries.flatMap((entry) => [...minusOne(8), 0, ...padded(entry, size)]),
  ]
  const files = {
    cbh: headers,
    cbg: moves,
    cbp: names(58, db.players.map(([last, first]) => [...padded(encode(last), 30), ...encode(first)])),
    cbt: names(90, [[...padded(encode(db.event), 40), ...padded(encode(db.place), 34), db.type ?? 0]]),
  }
  return Object.entries(files).map(([extension, bytes]) => ({ name: `${name}.${extension}`, bytes: Uint8Array.from(bytes) }))
}

export const words = (...values: number[]): Bytes => values.flatMap((v) => little(v, 2))

export function modernFiles(name: string, db: TestDatabase, recordSize = 192): { name: string; bytes: Uint8Array }[] {
  const moves: Bytes = Array(12).fill(0)
  const headers: Bytes = Array(recordSize).fill(0)
  put(headers, 0x0a, little(recordSize, 2))
  for (const game of db.games) {
    const record: Bytes = Array(recordSize).fill(0)
    put(record, 0, [game.kind ?? 1, 0, 1])
    put(record, 8, little(moves.length, 8))
    put(record, 0x18, minusOne(64))
    put(record, 0x18, little(game.white, 8))
    put(record, 0x20, little(game.black, 8))
    put(record, 0x28, little(0, 8))
    record[0x58] = game.result
    put(record, 0x5a, [...little(3, 2), ...little(1, 2)])
    put(record, 0x60, little(1810, 2))
    put(record, 0x70, little(1795, 2))
    put(record, 0xbc, little(packed(game.date), 4))
    headers.push(...record)
    // Magic, length, spare room, checksum and tag come before the content, the whole length after it
    moves.push(0x88, 0x77, 0x66, 0x55, 0x44, 0x33, 0x22, 0x11, ...little(game.moves.length, 4), ...little(4, 4), ...Array(8).fill(0), ...little(game.tag ?? 1, 2))
    moves.push(...game.moves, 0, 0, 0, 0, ...little(game.moves.length + 38, 8))
  }
  const size = 128
  const entry = (...parts: Bytes[]) => padded([...little(parts.flat().length, 4), ...parts.flat()], size)
  const string = (value: string) => [...little(utf8(value).length, 4), ...utf8(value)]
  const names = padded([...big(184, 4), ...big(2, 4), ...[db.players.length, 1].flatMap((count) => [...big(size, 4), ...big(count, 8), ...minusOne(8)])], 184)
  db.players.forEach(([last, first], i) => {
    names.push(...entry(string(last), string(first)))
    names.push(...(i ? Array(size).fill(0) : entry(string(db.place), string(db.event), little(0, 4), [db.type ?? 0])))
  })
  const files = { '2cbh': headers, '2cbg': moves, '2lid': names }
  return Object.entries(files).map(([extension, bytes]) => ({ name: `${name}.${extension}`, bytes: Uint8Array.from(bytes) }))
}

/**
 * One-byte moves as cbh2pgn (MIT, https://github.com/harshitpawar64/cbh2pgn) lists them. That is a second
 * description of the format, independent of the one the reader follows. Knights and other pieces are
 * numbered from the a-file. The number of moves before is added to each byte.
 */
export const stream = (...tokens: number[]): Bytes => tokens.map((token, i) => (token + i) & 255)
