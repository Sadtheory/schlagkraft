// Measures how a game was played, not how well. Every trait is read off the position with a fixed rule.

import type { Game } from '../model/game'
import type { OpeningBook } from './openings'
import { positionsOf } from './positions'
import { observe } from './skills'
import { boardOf } from './subareas'

/**
 * - advance: share of the first 15 own moves that enter the opponent's half
 * - attack: share of the middlegame with at least two own pieces next to the enemy king
 * - keep: pieces of both sides on the board after 20 moves, without kings and pawns
 * - closed: pawns of both sides on the d and e files after 15 moves
 * - risk: at least a pawn behind for some time in the first 15 moves without a bad position
 * - imbalance: bishop against knight after 20 moves
 */
export const TRAITS = ['advance', 'attack', 'keep', 'closed', 'risk', 'imbalance'] as const
export type Trait = (typeof TRAITS)[number]

/** null where the game was too short to tell */
export type Traits = Record<Trait, number | null>

const MOVES_15 = 30
const MOVES_20 = 40
/** Shorter middlegames say nothing about attacking */
const MIN_MIDDLEGAME = 5
/** Trades are over after this many half moves, so a pawn behind for longer was given */
const GIVEN_FOR = 4
/** From here on being behind is no sacrifice but a loss, in centipawns */
const BAD = -80

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

const count = (board: readonly string[], pieces: string) => board.filter((p) => p !== '' && pieces.includes(p)).length

function material(board: readonly string[], white: boolean): number {
  return board.reduce((sum, p) => (p ? sum + (p < 'a' === white ? 1 : -1) * VALUE[p.toLowerCase()] : sum), 0)
}

/** The square a move in SAN goes to, castling stays at home */
const rankOf = (san: string) => Number(san.match(/[a-h]([1-8])(?=[^a-h]*$)/)?.[1] ?? 0)

export const traitsCache = new WeakMap<Game, Traits>()

export function traitsOf(game: Game, book: OpeningBook | null): Traits {
  const known = traitsCache.get(game)
  if (known) return known
  const fens = positionsOf(game)
  const white = game.color === 'white'
  const at = (ply: number) => (fens.length > ply ? boardOf(fens[ply]) : null)
  const early = at(MOVES_15)
  const later = at(MOVES_20)

  let advance: number | null = null
  let risk: number | null = null
  if (early) {
    const own = game.moves.slice(0, MOVES_15).filter((_, ply) => ply % 2 === (white ? 0 : 1)).map(rankOf)
    advance = own.filter((rank) => (white ? rank >= 5 : rank > 0 && rank <= 4)).length / own.length
    let behind = 0
    for (let ply = 8; ply <= MOVES_15; ply++) {
      const e = game.evals?.[ply - 1]
      if (!e || !('cp' in e) || (white ? e.cp : -e.cp) < BAD) continue
      if (material(boardOf(fens[ply]), white) <= -1) behind++
    }
    risk = behind >= GIVEN_FOR ? 1 : 0
  }
  const seen = observe(game, book)
  const middlegame = seen.middlegame.exposure
  const difference = later && [count(later, 'B') - count(later, 'b'), count(later, 'n') - count(later, 'N')]
  const traits: Traits = {
    advance,
    attack: middlegame >= MIN_MIDDLEGAME ? seen.attack.exposure / middlegame : null,
    keep: later && count(later, 'NBRQnbrq'),
    closed: early && early.filter((p, i) => (p === 'P' || p === 'p') && (i % 8 === 3 || i % 8 === 4)).length,
    risk,
    imbalance: difference && (difference[0] === difference[1] && difference[0] !== 0 ? 1 : 0),
  }
  traitsCache.set(game, traits)
  return traits
}
