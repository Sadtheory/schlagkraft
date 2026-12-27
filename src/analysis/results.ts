// Everything that is computed from one game alone. Replaying a game takes long, so the browser keeps these results.

import type { Game } from '../model/game'
import { openingCache, openingOf, type OpeningBook } from './openings'
import { reviewCache, reviewGame } from './review'
import { observe, observationCache } from './skills'
import { tacticsCache, tacticsOf } from './tactics'
import { traitsCache, traitsOf } from './traits'

/** Holds plain data only, so that it can be stored */
export interface GameResults {
  review: ReturnType<typeof reviewGame>
  tactics: ReturnType<typeof tacticsOf>
  observations: ReturnType<typeof observe>
  traits: ReturnType<typeof traitsOf>
  opening: string | null
}

/** Without the opening list the results are incomplete, so there are none to keep */
export function resultsOf(game: Game, book: OpeningBook): GameResults {
  return { review: reviewGame(game), tactics: tacticsOf(game), observations: observe(game, book), traits: traitsOf(game, book), opening: openingOf(game, book) }
}

export function hasResults(game: Game): boolean {
  return observationCache.has(game) && traitsCache.has(game) && openingCache.has(game)
}

/** Puts stored results where the functions above look first */
export function restoreResults(game: Game, results: GameResults): void {
  reviewCache.set(game, results.review)
  tacticsCache.set(game, results.tactics)
  observationCache.set(game, results.observations)
  traitsCache.set(game, results.traits)
  openingCache.set(game, results.opening)
}

/** Changes when anything about the game changes that the results depend on, for example with a new analysis */
export function signatureOf({ color, score, moves, evals, best, clocks, control }: Game): string {
  const text = JSON.stringify([color, score, moves, evals, best, clocks, control])
  // cyrb53, 53 bits are plenty because only versions of the same game are compared
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
