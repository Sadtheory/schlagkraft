// The games of a made-up player, so that new visitors can look at a result first. See scripts/example.mjs.

import type { Color, Eval, Game, Speed } from '../model/game'

export interface PackedGame {
  /** days before today */
  day: number
  color: string
  score: number
  speed: string
  /** own one and the one of the opponent */
  ratings: number[]
  /** seconds at the start and per move */
  control: number[]
  moves: string
  clocks: string
  /** centipawns, or a mate as #3 */
  evals: string
  /** better moves, each after the number of its half move */
  best: string
}

const DAY = 86_400_000

const toEval = (text: string): Eval => (text[0] === '#' ? { mate: Number(text.slice(1)) } : { cp: Number(text) })

export function readExample(list: PackedGame[], now: number): Game[] {
  return list.map((g, i) => ({
    id: `example:${i}`,
    source: 'lichess',
    playedAt: now - g.day * DAY,
    color: (g.color === 'w' ? 'white' : 'black') satisfies Color,
    opponent: `Gast ${i + 1}`,
    score: g.score as Game['score'],
    speed: g.speed as Speed,
    myRating: g.ratings[0],
    opponentRating: g.ratings[1],
    moves: g.moves.split(' '),
    clocks: g.clocks.split(' ').map(Number),
    control: { base: g.control[0], increment: g.control[1] },
    evals: g.evals.split(' ').map(toEval),
    best: Object.fromEntries(g.best.split(' ').filter(Boolean).map((b) => [Number(/^\d+/.exec(b)![0]), b.replace(/^\d+/, '')])),
  }))
}

export async function loadExample(now: number): Promise<Game[]> {
  return readExample((await import('./games.json')).default, now)
}
