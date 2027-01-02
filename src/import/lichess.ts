// Public games of a Lichess account. Docs: https://lichess.org/api

import { MIN_PLIES, type Color, type Eval, type Game, type Speed } from '../model/game'
import { request, type FetchOptions } from './http'

interface LichessEval {
  eval?: number
  mate?: number
  /** better move in UCI, only for mistakes */
  best?: string
}

interface LichessPlayer {
  user?: { id: string; name: string }
  rating?: number
}

export interface LichessGame {
  id: string
  variant: string
  speed: string
  status: string
  createdAt: number
  lastMoveAt?: number
  winner?: Color
  moves?: string
  players: { white: LichessPlayer; black: LichessPlayer }
  opening?: { name: string }
  clock?: { initial: number; increment: number }
  /** hundredths of a second */
  clocks?: number[]
  analysis?: LichessEval[]
}

const SPEEDS: Record<string, Speed> = {
  ultraBullet: 'bullet',
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  correspondence: 'correspondence',
}
const UNFINISHED = new Set(['created', 'started', 'aborted', 'noStart', 'unknownFinish', 'cheat'])

function toEval(a: LichessEval): Eval {
  if (a.mate !== undefined) return { mate: a.mate }
  return a.eval !== undefined ? { cp: a.eval } : null
}

/** Returns null for games that say nothing about the player, such as variants or games against the computer */
export function fromLichess(g: LichessGame, username: string): Game | null {
  const moves = g.moves?.split(' ').filter(Boolean) ?? []
  if (g.variant !== 'standard' || UNFINISHED.has(g.status) || moves.length < MIN_PLIES) return null
  const { white, black } = g.players
  if (!white.user || !black.user) return null
  const color: Color = white.user.id === username.toLowerCase() ? 'white' : 'black'
  const me = g.players[color]
  const opponent = g.players[color === 'white' ? 'black' : 'white']
  const evals = g.analysis?.map(toEval)
  // After checkmate Lichess sends "mate 0" or nothing at all, which does not tell who won
  const last = moves.length - 1
  if (evals && moves[last].endsWith('#')) evals[last] = { mate: last % 2 ? -1 : 1 }
  return {
    id: `lichess:${g.id}`,
    source: 'lichess',
    playedAt: g.createdAt,
    color,
    opponent: opponent.user!.name,
    score: !g.winner ? 0.5 : g.winner === color ? 1 : 0,
    speed: SPEEDS[g.speed] ?? 'unknown',
    myRating: me.rating,
    opponentRating: opponent.rating,
    opening: g.opening?.name,
    moves,
    clocks: g.clocks?.slice(0, moves.length).map((c) => c / 100),
    control: g.clock && { base: g.clock.initial, increment: g.clock.increment },
    evals,
    best: g.analysis && Object.fromEntries(g.analysis.flatMap((a, ply) => (a.best ? [[ply, a.best]] : []))),
    url: `https://lichess.org/${g.id}`,
  }
}

/** Streams the latest games, about 20 per second without a login */
export function fetchLichess(username: string, options: FetchOptions): Promise<Game[]> {
  return stream(username, options)
}

/** Correspondence games take weeks, half a year covers nearly all of them */
const SLOW_MS = 180 * 86_400_000

/** Correspondence games that ended after `since`. Lichess looks at their start, so they are asked for further back. */
export function fetchSlowLichess(username: string, options: FetchOptions & { since: number }): Promise<Game[]> {
  const { since } = options
  return stream(username, { ...options, since: since - SLOW_MS }, { perfType: 'correspondence' }, (g) => (g.lastMoveAt ?? g.createdAt) >= since)
}

async function stream(username: string, { max, since, signal, onProgress }: FetchOptions, filter: Record<string, string> = {}, wanted: (game: LichessGame) => boolean = () => true): Promise<Game[]> {
  const query = new URLSearchParams({ max: String(max), moves: 'true', opening: 'true', clocks: 'true', evals: 'true', ...filter, ...(since !== undefined && { since: String(Math.max(0, Math.floor(since))) }) })
  const response = await request(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?${query}`, {
    headers: { Accept: 'application/x-ndjson' },
    signal,
  })
  const games: Game[] = []
  let seen = 0
  const take = (line: string) => {
    if (!line.trim()) return
    const raw = JSON.parse(line) as LichessGame
    const game = wanted(raw) ? fromLichess(raw, username) : null
    if (game) games.push(game)
    onProgress?.(++seen)
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (rest + value).split('\n')
    rest = lines.pop() ?? ''
    lines.forEach(take)
  }
  take(rest)
  return games
}
