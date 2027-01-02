import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchChesscom, fromChesscom, openingFromUrl, type ChesscomGame } from '../src/import/chesscom'
import { fetchLichess, fetchSlowLichess, fromLichess, type LichessGame } from '../src/import/lichess'

const lichess = (over: Partial<LichessGame> = {}): LichessGame => ({
  id: 'abcdefgh', variant: 'standard', speed: 'rapid', status: 'mate', createdAt: 1_700_000_000_000, winner: 'black',
  moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6',
  players: { white: { user: { id: 'other', name: 'Other' }, rating: 1500 }, black: { user: { id: 'tester', name: 'Tester' }, rating: 1480 } },
  clocks: [60000, 60000, 59000], analysis: [{ eval: 30 }, { mate: -2 }], ...over,
})

const chesscom = (over: Partial<ChesscomGame> = {}): ChesscomGame => ({
  url: 'https://www.chess.com/game/live/42', end_time: 1_700_000_000, time_class: 'blitz', rules: 'chess',
  pgn: '[ECOUrl "https://www.chess.com/openings/Vienna-Game-Max-Lange-3...g6-4.Bg2"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:59]} 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7 1-0',
  white: { username: 'Tester', rating: 1300, result: 'win' }, black: { username: 'Other', rating: 1310, result: 'resigned' }, ...over,
})

afterEach(() => vi.unstubAllGlobals())

describe('Lichess', () => {
  it('reads a game from the user’s side', () => {
    expect(fromLichess(lichess(), 'TESTER')).toMatchObject({
      id: 'lichess:abcdefgh', color: 'black', score: 1, opponent: 'Other', myRating: 1480, clocks: [600, 600, 590], evals: [{ cp: 30 }, { mate: -2 }],
    })
  })

  it('knows who won by checkmate, which Lichess does not say', () => {
    const mate = 'e4 e5 Bc4 Nc6 Qh5 Nf6 Nc3 a6 Qxf7#'
    const evals = Array.from({ length: 8 }, () => ({ eval: 0 }))
    for (const analysis of [evals, [...evals, { mate: 0 }]]) {
      const game = fromLichess({ ...lichess(), moves: mate, analysis }, 'tester')!
      expect(game.evals).toHaveLength(9)
      expect(game.evals![8]).toEqual({ mate: 1 })
    }
  })

  it('leaves out variants, running games and games against the computer', () => {
    expect(fromLichess(lichess({ variant: 'chess960' }), 'tester')).toBeNull()
    expect(fromLichess(lichess({ status: 'started' }), 'tester')).toBeNull()
    expect(fromLichess(lichess({ players: { white: {}, black: lichess().players.black } }), 'tester')).toBeNull()
  })

  it('puts lines back together that arrive in pieces', async () => {
    const text = `${JSON.stringify(lichess())}\n${JSON.stringify(lichess({ id: 'zzzzzzzz' }))}\n`
    const bytes = new TextEncoder().encode(text)
    const body = new ReadableStream({
      start(c) {
        c.enqueue(bytes.slice(0, 50))
        c.enqueue(bytes.slice(50, 700))
        c.enqueue(bytes.slice(700))
        c.close()
      },
    })
    vi.stubGlobal('fetch', async () => new Response(body))
    expect((await fetchLichess('tester', { max: 10 })).map((g) => g.id)).toEqual(['lichess:abcdefgh', 'lichess:zzzzzzzz'])
  })

  it('asks only for games from a time on', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => (calls.push(url), new Response('')))
    await fetchLichess('tester', { max: 10, since: 1234.5 })
    await fetchLichess('tester', { max: 10 })
    expect(calls.map((url) => new URL(url).searchParams.get('since'))).toEqual(['1234', null])
  })

  it('finds correspondence games that started long before they ended', async () => {
    const DAY = 86_400_000
    const since = 1_700_000_000_000
    const slow = (id: string, lastMoveAt: number) => lichess({ id, speed: 'correspondence', createdAt: since - 20 * DAY, lastMoveAt })
    const calls: URLSearchParams[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(new URL(url).searchParams)
      return new Response([slow('endednow', since + 1), slow('endedold', since - 1)].map((g) => JSON.stringify(g)).join('\n'))
    })
    expect((await fetchSlowLichess('tester', { max: 10, since })).map((g) => g.id)).toEqual(['lichess:endednow'])
    expect(calls[0].get('perfType')).toBe('correspondence')
    expect(Number(calls[0].get('since'))).toBeLessThan(since - 100 * DAY)
  })

  it('reports an unknown account', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }))
    await expect(fetchLichess('nobody', { max: 10 })).rejects.toMatchObject({ kind: 'notFound' })
  })
})

describe('Chess.com', () => {
  it('reads a game with clocks and opening', () => {
    const g = fromChesscom(chesscom(), 'tester')
    expect(g).toMatchObject({ id: 'chesscom:42', color: 'white', score: 1, speed: 'blitz', opening: 'Vienna Game Max Lange' })
    expect(g?.clocks?.slice(0, 3)).toEqual([180, 179, null])
  })

  it('tells draws from losses', () => {
    const drawn = chesscom({ white: { username: 'Tester', result: 'repetition' }, black: { username: 'Other', result: 'repetition' } })
    const lost = chesscom({ white: { username: 'Tester', result: 'timeout' }, black: { username: 'Other', result: 'win' } })
    expect([fromChesscom(drawn, 'tester')?.score, fromChesscom(lost, 'tester')?.score]).toEqual([0.5, 0])
  })

  it('leaves out variants', () => {
    expect(fromChesscom(chesscom({ rules: 'chess960' }), 'tester')).toBeNull()
  })

  it('reads the opening name from its link', () => {
    expect(openingFromUrl('https://www.chess.com/openings/Sicilian-Defense')).toBe('Sicilian Defense')
    expect(openingFromUrl(undefined)).toBeUndefined()
  })

  it('starts with the newest month and stops when it has enough games', async () => {
    const base = 'https://api.chess.com/pub/player/tester/games/'
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url)
      if (url.endsWith('archives')) return Response.json({ archives: [`${base}2024/01`, `${base}2024/02`] })
      return Response.json({ games: [chesscom({ url: 'https://x/1', end_time: 1 }), chesscom({ url: 'https://x/2', end_time: 2 })] })
    })
    expect((await fetchChesscom('Tester', { max: 1 })).map((g) => g.id)).toEqual(['chesscom:2'])
    expect(calls).toEqual([`${base}archives`, `${base}2024/02`])
  })

  it('stops at games from before a time', async () => {
    const calls: string[] = []
    const base = 'https://api.chess.com/pub/player/tester/games/'
    const at = (day: string, n: number) => chesscom({ url: `https://www.chess.com/game/live/${n}`, end_time: Date.parse(day) / 1000 })
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url)
      if (url.endsWith('archives')) return Response.json({ archives: ['2023/12', '2024/01', '2024/02'].map((m) => base + m) })
      return Response.json({ games: url.endsWith('02') ? [at('2024-02-03', 3)] : [at('2024-01-05', 1), at('2024-01-25', 2)] })
    })
    const games = await fetchChesscom('Tester', { max: 100, since: Date.parse('2024-01-20') })
    expect(games.map((g) => g.id)).toEqual(['chesscom:3', 'chesscom:2'])
    expect(calls).toEqual([`${base}archives`, `${base}2024/02`, `${base}2024/01`])
  })
})
