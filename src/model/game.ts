// One game, normalised across all sources and seen from the user's side.

export type Source = 'lichess' | 'chesscom' | 'otb'
export type Speed = 'classical' | 'rapid' | 'blitz' | 'bullet' | 'correspondence' | 'unknown'
export type Color = 'white' | 'black'

/** Engine evaluation after a move, from White's point of view */
export type Eval = { cp: number } | { mate: number } | null

/** 1 quick, 2 precise, 3 very precise */
export type Depth = 1 | 2 | 3

export interface TimeControl {
  base: number
  increment: number
}

export interface Game {
  id: string
  source: Source
  /** ms since 1970, null when a PGN carries no usable date */
  playedAt: number | null
  color: Color
  opponent: string
  /** 1 win, 0.5 draw, 0 loss */
  score: 0 | 0.5 | 1
  speed: Speed
  myRating?: number
  opponentRating?: number
  opening?: string
  /** main line in SAN */
  moves: string[]
  /** seconds left after each half move, null where unknown */
  clocks?: (number | null)[]
  /** starting time and increment in seconds */
  control?: TimeControl
  /** evaluation after each half move, from Lichess or from the engine in the browser */
  evals?: Eval[]
  /** better moves in UCI by index of the mistake in `moves` */
  best?: Record<number, string>
  /** how closely the engine in the browser looked, missing for evaluations from Lichess and for older ones */
  depth?: Depth
  url?: string
}

/** 0 without an analysis. The one of Lichess is as good as the best one here, older ones from here were precise. */
export function depthOf({ evals, depth, source }: Game): Depth | 0 {
  return evals ? (depth ?? (source === 'lichess' ? 3 : 2)) : 0
}

/** Shorter games say nothing about playing strength */
export const MIN_PLIES = 8

const DAY = 86_400_000

/** True when both are the same game, for example an online game that was also exported as PGN */
export function isSameGame(a: Game, b: Game): boolean {
  if (a.id === b.id) return true
  if (a.color !== b.color || a.moves.length !== b.moves.length) return false
  // Short drawing lines repeat, so identical moves alone are not enough
  if (a.playedAt === null || b.playedAt === null || Math.abs(a.playedAt - b.playedAt) > 2 * DAY) return false
  if (a.score !== b.score || a.opponent.toLowerCase() !== b.opponent.toLowerCase()) return false
  return a.moves.every((move, i) => move === b.moves[i])
}

/**
 * Adds new games. A game with a known id is replaced, because Lichess may have analysed it since.
 * An analysis made here is kept if the new copy has none or a less precise one.
 */
export function mergeGames(existing: Game[], incoming: Game[]): { games: Game[]; added: number; duplicates: number } {
  const byId = new Map(existing.map((g) => [g.id, g]))
  const bucket = (g: Game) => `${g.color}|${g.moves.length}|${g.opponent.toLowerCase()}`
  const buckets = new Map<string, Game[]>()
  for (const g of existing) buckets.set(bucket(g), [...(buckets.get(bucket(g)) ?? []), g])

  let added = 0
  let duplicates = 0
  for (const g of incoming) {
    if (byId.has(g.id)) {
      const known = byId.get(g.id)!
      byId.set(g.id, g.evals && depthOf(g) >= depthOf(known) ? g : { ...g, evals: known.evals, best: known.best, ...(known.depth && { depth: known.depth }) })
      duplicates++
      continue
    }
    const candidates = buckets.get(bucket(g)) ?? []
    if (candidates.some((c) => isSameGame(c, g))) {
      duplicates++
      continue
    }
    byId.set(g.id, g)
    buckets.set(bucket(g), [...candidates, g])
    added++
  }
  const games = [...byId.values()].sort((a, b) => (b.playedAt ?? -Infinity) - (a.playedAt ?? -Infinity) || 0)
  return { games, added, duplicates }
}

/** Games come from files as well, so only links to the two sites are kept */
export function isGameLink(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/(lichess\.org|(www\.)?chess\.com)\//.test(url)
}
