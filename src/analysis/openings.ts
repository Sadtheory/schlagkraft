// Recognises openings by position, so that names are the same for all sources and transpositions count.

import type { Color, Game } from '../model/game'
import { ageFactor, baseWeight } from '../model/weights'
import { whiteChances } from './judge'
import values from './opening-values.json'
import { positionsOf } from './positions'

export interface OpeningBook {
  names: string[]
  /** board and side to move, as in a FEN, to an index in `names` */
  positions: Record<string, number>
}

/** The list is large, so it is only loaded when it is needed */
export async function loadOpenings(): Promise<OpeningBook> {
  return (await import('./openings.json')).default as OpeningBook
}

const BOOK_PLIES = 24
/** The opening is judged by the position after ten moves of both sides */
const JUDGED_PLY = 19
/** Scatter of the winning chances there between games, computed by scripts/reference.mjs */
export const DEVIATION = 22.3
const MIN_GAMES = 8
const MIN_POINTS = 5
const MIN_SIGMA = 2.5

export interface OpeningResult {
  name: string
  color: Color
  games: number
  /** share of the points won, 0 to 1 */
  score: number
  /** own winning chances after ten moves, 0 to 100 */
  chances: number
  /** difference to what is typical in this opening with this colour, in points */
  difference: number
  verdict: 'strength' | 'weakness' | 'typical' | 'unclear' | 'unknown'
}

/** Pieces and side to move, the key of the opening list */
export const placementOf = (fen: string) => fen.slice(0, fen.indexOf(' ') + 2)

export const openingCache = new WeakMap<Game, string | null>()

/** Name of the last known position of the game, without the variation */
export function openingOf(game: Game, book: OpeningBook): string | null {
  const known = openingCache.get(game)
  if (known !== undefined) return known
  let found: number | null = null
  for (const fen of positionsOf(game).slice(1, BOOK_PLIES + 1)) found = book.positions[placementOf(fen)] ?? found
  const name = found === null ? null : book.names[found]
  openingCache.set(game, name)
  return name
}

/** Typical winning chances after ten moves, for rare openings those of the colour */
export function typicalChances(name: string, color: Color): number {
  const own: Record<string, number> = values[color]
  return own[name] ?? own['']
}

/** Own winning chances after the opening, null if the game is not analysed */
export function openingChances(game: Game): number | null {
  const e = game.evals?.[Math.min(JUDGED_PLY, game.evals.length - 1)]
  if (!e) return null
  return game.color === 'white' ? whiteChances(e) : 100 - whiteChances(e)
}

/** The user's openings by colour, the most frequent first. Only analysed games count. */
export function openingResults(games: Game[], book: OpeningBook, now: number): OpeningResult[] {
  const groups = new Map<string, { name: string; color: Color; rows: { weight: number; score: number; chances: number }[] }>()
  for (const game of games) {
    const chances = openingChances(game)
    const name = chances === null ? null : openingOf(game, book)
    if (name === null) continue
    const key = `${game.color}|${name}`
    const group = groups.get(key) ?? { name, color: game.color, rows: [] }
    group.rows.push({ weight: baseWeight(game) * ageFactor(game.playedAt, now), score: game.score, chances: chances! })
    groups.set(key, group)
  }
  return [...groups.values()]
    .map(({ name, color, rows }): OpeningResult => {
      const total = rows.reduce((s, r) => s + r.weight, 0)
      const mean = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + r.weight * f(r), 0) / total
      const chances = mean((r) => r.chances)
      const difference = chances - typicalChances(name, color)
      const error = (DEVIATION * Math.sqrt(rows.reduce((s, r) => s + r.weight ** 2, 0))) / total
      const clear = Math.abs(difference) >= Math.max(MIN_POINTS, MIN_SIGMA * error)
      const verdict = rows.length < MIN_GAMES ? 'unknown' : Math.abs(difference) < MIN_POINTS ? 'typical' : !clear ? 'unclear' : difference > 0 ? 'strength' : 'weakness'
      return { name, color, games: rows.length, score: mean((r) => r.score), chances, difference, verdict }
    })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
}
