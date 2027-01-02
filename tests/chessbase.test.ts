import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { MODE_TABLES } from '../src/import/chessbase-tables'
import { isChessBase, readChessBase, wordCount, wordOf } from '../src/import/chessbase'
import { gamesFromPgn, normaliseMoves, playerNames } from '../src/import/pgn'
import { classicFiles, classicRecord, modernFiles, stream, words, type TestDatabase, type TestGame } from './chessbase-files'

// 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. O-O Bg4 6. h3 h5
const RUY = 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O Bg4 h3 h5'.split(' ')
const RUY_BYTES = stream(0xff, 0xff, 0xfe, 0xdd, 0x71, 0x2d, 0xf6, 0x90, 0x76, 0xd9, 0x12, 0x33)

const database = (...games: Partial<TestGame>[]): TestDatabase => ({
  players: [['Muster', 'Anna'], ['Gegner', '']],
  event: 'Stadtmeisterschaft',
  place: 'Musterstadt',
  games: games.map((g) => ({ white: 0, black: 1, moves: classicRecord(0, RUY_BYTES), date: [2025, 3, 17], result: 2, ...g })),
})
const readOne = (files: ReturnType<typeof classicFiles>) => {
  const { databases, missing, broken } = readChessBase(files)
  expect([missing, broken]).toEqual([[], []])
  return databases[0]
}
const TAGS = { Event: 'Stadtmeisterschaft', Site: 'Musterstadt', Date: '2025.03.17', Round: '3.1', White: 'Muster, Anna', Black: 'Gegner', WhiteElo: '1810', BlackElo: '1795' }

/** Writes legal moves in two bytes each, the way every mode allows it */
function twoBytes(mode: number, moves: string[]): number[] {
  const table = MODE_TABLES[mode].match(/../g)!.map((hex) => parseInt(hex, 16))
  const byte = (value: number, n: number) => (mode === 0 ? (table.indexOf(value) + n) & 255 : table.indexOf((value + n) & 255))
  const at = (name: string) => (name.charCodeAt(0) - 97) * 8 + Number(name[1]) - 1
  const chess = new Chess()
  return moves.flatMap((san, n) => {
    const { from, to, promotion } = chess.move(san)
    const word = at(from) | (at(to) << 6) | ('qrbn'.indexOf(promotion ?? 'q') << 12) | (mode === 5 && n === moves.length - 1 ? 0x4000 : 0)
    return [...(mode === 5 ? [] : [byte(235, n)]), byte(word >> 8, n), byte(word & 255, n)]
  })
}

describe('classic ChessBase format', () => {
  it('reads tags and one-byte moves', () => {
    const [game] = readOne(classicFiles('Partien', database({})))
    expect(game.tags).toEqual(TAGS)
    expect(game.result).toBe('1-0')
    expect(normaliseMoves(game.moves)).toEqual(RUY)
  })

  it.each([0, 4, 5])('reads two-byte moves of mode %i with promotion, en passant and both castlings', (mode) => {
    const line = 'e4 d5 e5 f5 exf6 Nc6 fxg7 Bf5 gxh8=N Qd7 Nf3 O-O-O Be2 e6 O-O Nf6 Nf7 Be7 Nxd8 Bxd8'.split(' ')
    const [game] = readOne(classicFiles('a', database({ moves: classicRecord(mode, twoBytes(mode, line)) })))
    expect(normaliseMoves(game.moves)).toEqual(line)
  })

  it('keeps the numbers of the pieces after captures', () => {
    // The knight from g1 is number two until the one from b1 is gone, then number one
    const bytes = stream(0x3d, 0x0b, 0xfe, 0xc5, 0x12, 0x90, 0xe9)
    const [game] = readOne(classicFiles('a', database({ moves: classicRecord(0, bytes) })))
    expect(normaliseMoves(game.moves)).toEqual('Nc3 d5 Nf3 d4 h3 dxc3 Nd4'.split(' '))
  })

  it('keeps only the main line', () => {
    const [start, fill, end] = [0xdc, 0x9f, 0x0c]
    // After e4 a variation starts at e5. The main line goes on to its end, then the other one follows.
    const bytes = [0xff, start + 1, fill + 1, 0xff + 1, 0xfe + 2, end + 3, 0xc5 + 1, end + 2].map((b) => b & 255)
    const [game] = readOne(classicFiles('a', database({ moves: classicRecord(0, bytes) })))
    expect(normaliseMoves(game.moves)).toEqual(['e4', 'e5', 'Nf3'])
  })

  it('leaves out texts and deleted games and marks other starting positions', () => {
    const games = readOne(classicFiles('a', database({ kind: 3 }, { kind: 129 }, { moves: classicRecord(0x40, Array(30).fill(0)) }, { moves: classicRecord(10, []) }, {})))
    expect(games.map((g) => g.tags.Variant)).toEqual(['From Position', 'From Position', undefined])
  })

  it('reads names in the old Windows encoding and the speed of the event', () => {
    const western = (value: string) => [...value].map((c) => c.charCodeAt(0))
    const [game] = readOne(classicFiles('a', { ...database({}), players: [['Müller', 'Jörg'], ['Gegner', '']], type: 0x20 }, western))
    expect(game.tags.White).toBe('Müller, Jörg')
    expect(game.speed).toBe('blitz')
  })
})

describe('new ChessBase format', () => {
  const CASTLE = 0xb12a
  const content = (...moves: number[]) => words(0xfffc, ...moves, 0xffff)
  const RUY_WORDS = content(wordOf('e2e4'), wordOf('e7e5'), wordOf('g1f3'), wordOf('b8c6'), wordOf('f1b5'), wordOf('a7a6'), wordOf('b5c6') + 2, 0xfffd, wordOf('d7c6') + 1, CASTLE, wordOf('c8g4'), wordOf('h2h3'), wordOf('h7h5'), 0xffff, wordOf('b7c6'))

  it('numbers all moves up to the first castling', () => {
    expect(wordCount()).toBe(0xb129)
  })

  it.each([192, 208])('reads tags and moves with records of %i bytes', (size) => {
    const [game] = readOne(modernFiles('Partien', database({ moves: RUY_WORDS }), size))
    expect(game.tags).toEqual(TAGS)
    expect(normaliseMoves(game.moves)).toEqual(RUY)
  })

  it('leaves out deleted games and marks other starting positions', () => {
    const games = readOne(modernFiles('a', database({ kind: 129, moves: RUY_WORDS }, { moves: words(0xfffb, 1, 0, 0, 0xfffc, 0xffff) }, { moves: RUY_WORDS, tag: 2 }, { moves: RUY_WORDS })))
    expect(games.map((g) => g.tags.Variant)).toEqual(['From Position', 'From Position', undefined])
  })
})

describe('sets of files', () => {
  it('names the files that are missing', () => {
    expect(readChessBase(classicFiles('Partien', database({})).slice(0, 1)).missing).toEqual(['Partien.cbg', 'Partien.cbp', 'Partien.cbt'])
    expect(readChessBase(modernFiles('Neu', database({})).slice(1)).missing).toEqual(['Neu.2cbh'])
  })

  it('reports a file it does not know', () => {
    const files = classicFiles('a', database({})).map((f) => ({ ...f, bytes: f.name.endsWith('cbp') ? new Uint8Array(5) : f.bytes }))
    expect(readChessBase(files)).toEqual({ databases: [], missing: [], waiting: [], broken: ['a'] })
  })

  it('knows its files by the ending', () => {
    expect(['A.CBH', 'b.2lid', 'c.pgn'].map(isChessBase)).toEqual([true, true, false])
  })

  it('takes over the games of the user and counts unreadable ones', () => {
    const raw = readOne(classicFiles('a', database({}, { moves: classicRecord(9, RUY_BYTES) }, { result: 6 }, { white: 1, black: 0, result: 0 })))
    expect(playerNames(raw)[0]).toEqual({ name: 'Gegner', count: 4 })
    const { games, skipped } = gamesFromPgn(raw, new Set(['Muster, Anna']))
    expect(skipped).toEqual({ illegal: 1, noResult: 1 })
    expect(games.map((g) => [g.source, g.color, g.score, g.myRating, g.opponentRating])).toEqual([['otb', 'white', 1, 1810, 1795], ['otb', 'black', 1, 1795, 1810]])
    expect(games[0].moves).toEqual(RUY)
    expect(games[0].clocks).toBeUndefined()
  })
})
