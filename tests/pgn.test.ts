import { describe, expect, it } from 'vitest'
import { assumeDates, controlOf, decodePgn, gamesFromPgn, normaliseMoves, parsePgn, pgnDate, playerNames, sourceOf, speedOf } from '../src/import/pgn'

const CLUB = `[Event "Club Championship"]
[Site "Hamburg"]
[Date "2024.03.17"]
[White "Muster, Anna"]
[Black "Beispiel, Ben"]
[Result "1-0"]
[WhiteElo "1612"]
[BlackElo "1588"]

1. e4 $1 e5 {a comment (with brackets) and [text]} 2. Nf3 (2. f4 exf4 (2... d5 3. exd5) 3. Nf3) 2... Nc6
3. Bb5! a6 ; line comment 4. Bxc6
4. Ba4 Nf6 5. 0-0 Be7 1-0

[Event "League"]
[Date "2023.??.??"]
[White "Carlo Test"]
[Black "Muster, Anna"]
[Result "1/2-1/2"]

1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Nf3 Be7 1/2-1/2
`

describe('PGN reader', () => {
  it('keeps the main line and drops comments, variations and NAGs', () => {
    const games = parsePgn(CLUB)
    expect(games).toHaveLength(2)
    expect(games[0].moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5!', 'a6', 'Ba4', 'Nf6', '0-0', 'Be7'])
    expect(games[1].moves).toEqual(['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Be7'])
  })

  it('separates games even when a result is missing', () => {
    const games = parsePgn('[White "A"]\n\n1. e4 e5\n\n[White "B"]\n\n1. d4 d5 *')
    expect(games.map((g) => [g.tags.White, g.moves.length, g.result])).toEqual([['A', 2, '*'], ['B', 2, '*']])
  })

  it('reads clock times but ignores those inside variations', () => {
    const [g] = parsePgn('1. e4 {[%clk 0:03:00]} (1. d4 {[%clk 0:00:01]}) 1... e5 {[%clk 1:02:57.6]} 1-0')
    expect(g.clocks).toEqual([180, 3777.6])
  })

  it('writes castling with letters and rejects illegal moves', () => {
    expect(normaliseMoves(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', '0-0'])?.at(-1)).toBe('O-O')
    expect(normaliseMoves(['e4', 'e4'])).toBeNull()
  })

  it('reads umlauts from UTF-8 and Windows-1252', () => {
    expect(decodePgn(new TextEncoder().encode('Müller').buffer as ArrayBuffer)).toBe('Müller')
    expect(decodePgn(new Uint8Array([0x4d, 0xfc, 0x6c]).buffer)).toBe('Mül')
  })

  it('reads full and partial dates', () => {
    expect(new Date(pgnDate('2024.03.17')!).toISOString().slice(0, 10)).toBe('2024-03-17')
    expect(new Date(pgnDate('2024.03.??')!).toISOString().slice(0, 10)).toBe('2024-03-15')
    expect(new Date(pgnDate('2024.??.??')!).toISOString().slice(0, 7)).toBe('2024-07')
    expect(pgnDate('????.??.??')).toBeNull()
    expect(pgnDate(undefined)).toBeNull()
  })

  it('reads names with quotes, with and without a backslash', () => {
    const tags = (white: string) => parsePgn(`[Event "A"] [White "${white}"]\n[Black "B"]\n\n1. e4 e5 1-0`).map((g) => [g.tags, g.moves])
    for (const name of ['Anna "Ace" Muster', 'Anna \\"Ace\\" Muster']) expect(tags(name)).toEqual([[{ Event: 'A', White: 'Anna "Ace" Muster', Black: 'B' }, ['e4', 'e5']]])
  })

  it('classifies time controls', () => {
    expect(['5400+30', '40/7200:3600', '600', '180+2', '60', '1/86400', '-', undefined].map(speedOf)).toEqual([
      'classical', 'classical', 'rapid', 'blitz', 'bullet', 'correspondence', 'unknown', 'unknown',
    ])
  })

  it('does not take exported online games for over-the-board games', () => {
    expect(sourceOf({ Site: 'https://lichess.org/abcdefgh' })).toBe('lichess')
    expect(sourceOf({ Site: 'Chess.com' })).toBe('chesscom')
    expect(sourceOf({ Site: 'https://lichess.org/broadcast/x/y/z' })).toBe('otb')
    expect(sourceOf({ Site: 'Hamburg' })).toBe('otb')
  })
})

describe('games of the chosen player', () => {
  it('suggests the most frequent name', () => {
    expect(playerNames(parsePgn(CLUB))[0]).toEqual({ name: 'Muster, Anna', count: 2 })
  })

  it('sees each game from the player’s side', () => {
    const { games, skipped } = gamesFromPgn(parsePgn(CLUB), new Set(['Muster, Anna']))
    expect(skipped).toEqual({})
    expect(games[0]).toMatchObject({ source: 'otb', color: 'white', score: 1, opponent: 'Beispiel, Ben', myRating: 1612, opponentRating: 1588 })
    expect(games[1]).toMatchObject({ color: 'black', score: 0.5, opponent: 'Carlo Test' })
  })

  it('says why games were left out', () => {
    const pgn = `[White "Me"]\n[Black "X"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *
[White "Me"]\n[Black "X"]\n\n1. e4 e5 1-0
[White "Me"]\n[Black "X"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Ke4 1-0
[White "Y"]\n[Black "X"]\n\n1. e4 e5 1-0
[White "Me"]\n[Black "X"]\n[Variant "Chess960"]\n\n1. e4 e5 1-0`
    const { games, skipped } = gamesFromPgn(parsePgn(pgn), new Set(['Me']))
    expect(games).toHaveLength(0)
    expect(skipped).toEqual({ noResult: 1, tooShort: 1, illegal: 1, notPlayer: 1, variant: 1 })
  })
})

describe('controlOf', () => {
  it('reads starting time and increment', () => {
    expect(controlOf('180+2')).toEqual({ base: 180, increment: 2 })
    expect(controlOf('600')).toEqual({ base: 600, increment: 0 })
    expect(controlOf('40/7200:3600')).toEqual({ base: 7200, increment: 0 })
    expect(['1/86400', '-', '?', undefined].map(controlOf)).toEqual([undefined, undefined, undefined, undefined])
  })
})

describe('assumeDates', () => {
  const file = (...dates: (string | null)[]) => assumeDates(parsePgn(dates.map((d, i) => `[White "A"]\n[Black "B${i}"]\n${d ? `[Date "${d}"]\n` : ''}\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1-0`).join('\n\n')))
  const days = (raw: ReturnType<typeof file>) => gamesFromPgn(raw, new Set(['A'])).games.map((g) => (g.playedAt === null ? null : new Date(g.playedAt).toISOString().slice(0, 10)))

  it('puts games without a date between their neighbours, in both directions', () => {
    expect(days(file('2023.01.13', null, '????.??.??', '2023.09.14'))).toEqual(['2023-01-13', '2023-05-15', '2023-05-15', '2023-09-14'])
    expect(days(file('2023.09.14', null, '2023.01.13'))).toEqual(['2023-09-14', '2023-05-15', '2023-01-13'])
  })

  it('uses the only neighbour at the ends', () => {
    expect(days(file(null, '2022.02.01', '2022.03.01', null))).toEqual(['2022-02-01', '2022-02-01', '2022-03-01', '2022-03-01'])
  })

  it('does not guess in files that are not sorted or have too few dates', () => {
    expect(days(file('2023.01.13', null, '2021.09.14', '2024.01.01', '2020.01.01'))[1]).toBeNull()
    expect(days(file('2023.01.13', null))[1]).toBeNull()
  })

  it('does not change the id, so that an earlier import is replaced', () => {
    const raw = parsePgn('[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1-0')
    const id = (list: typeof raw) => gamesFromPgn(list, new Set(['A'])).games[0].id
    expect(id([{ ...raw[0], assumedDate: 1 }])).toBe(id(raw))
  })
})
