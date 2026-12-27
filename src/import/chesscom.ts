// Public games of a Chess.com account, one archive per month.
// Docs: https://www.chess.com/news/view/published-data-api

import { MIN_PLIES, type Color, type Game, type Speed } from '../model/game'
import { request, type FetchOptions } from './http'
import { controlOf, normaliseMoves, parsePgn } from './pgn'

interface ChesscomPlayer {
  username: string
  rating?: number
  result: string
}

export interface ChesscomGame {
  url: string
  pgn?: string
  /** seconds since 1970 */
  end_time: number
  time_class: string
  rules: string
  initial_setup?: string
  white: ChesscomPlayer
  black: ChesscomPlayer
}

const SPEEDS: Record<string, Speed> = { daily: 'correspondence', rapid: 'rapid', blitz: 'blitz', bullet: 'bullet' }
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** ".../openings/Vienna-Game-Max-Lange-3...g6-4.Bg2" becomes "Vienna Game Max Lange" */
export function openingFromUrl(url: string | undefined): string | undefined {
  const slug = url?.split('/openings/')[1]
  if (!slug) return undefined
  return decodeURIComponent(slug.replace(/-\d+\..*$/, '')).replaceAll('-', ' ')
}

export function fromChesscom(g: ChesscomGame, username: string): Game | null {
  if (g.rules !== 'chess' || !g.pgn || (g.initial_setup && g.initial_setup !== START)) return null
  const raw = parsePgn(g.pgn)[0]
  if (!raw || raw.moves.length < MIN_PLIES || raw.tags.FEN) return null
  const moves = normaliseMoves(raw.moves)
  if (!moves) return null
  const color: Color = g.white.username.toLowerCase() === username.toLowerCase() ? 'white' : 'black'
  const me = g[color]
  const opponent = g[color === 'white' ? 'black' : 'white']
  return {
    id: `chesscom:${g.url.split('/').pop()}`,
    source: 'chesscom',
    playedAt: g.end_time * 1000,
    color,
    opponent: opponent.username,
    score: me.result === 'win' ? 1 : opponent.result === 'win' ? 0 : 0.5,
    speed: SPEEDS[g.time_class] ?? 'unknown',
    myRating: me.rating,
    opponentRating: opponent.rating,
    opening: openingFromUrl(raw.tags.ECOUrl),
    moves,
    clocks: raw.clocks.some((s) => s !== null) ? raw.clocks : undefined,
    control: controlOf(raw.tags.TimeControl),
    url: g.url,
  }
}

/** Loads month by month, newest first, until enough games are found. Chess.com wants one request at a time. */
export async function fetchChesscom(username: string, { max, since = 0, signal, onProgress }: FetchOptions): Promise<Game[]> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/games/archives`
  const { archives } = (await (await request(base, { signal })).json()) as { archives: string[] }
  const games: Game[] = []
  for (const url of [...archives].reverse()) {
    // The list comes from the server, so only follow links to the same API
    if (!url.startsWith('https://api.chess.com/pub/player/')) continue
    // Newest first, so all others are older as well
    const [year, number] = url.split('/').slice(-2).map(Number)
    if (Date.UTC(year, number, 2) < since) break
    const month = (await (await request(url, { signal })).json()) as { games: ChesscomGame[] }
    for (const g of month.games.sort((a, b) => b.end_time - a.end_time)) {
      if (g.end_time * 1000 < since) break
      const game = fromChesscom(g, username)
      if (game) games.push(game)
      if (games.length >= max) break
    }
    onProgress?.(games.length)
    if (games.length >= max) break
  }
  return games
}
