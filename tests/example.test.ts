import { expect, it } from 'vitest'
import list from '../src/example/games.json'
import { readExample } from '../src/example/example'
import { Chess } from '../src/analysis/chess'

const games = readExample(list, Date.UTC(2027, 0, 1))

it('has complete games that can be replayed', () => {
  expect(games).toHaveLength(240)
  for (const g of games) {
    const chess = new Chess()
    for (const san of g.moves) chess.replay(san)
    expect(g.evals).toHaveLength(g.moves.length)
    expect(g.evals!.every((e) => e && Object.values(e).every(Number.isFinite))).toBe(true)
    expect(Object.entries(g.best!).every(([ply, move]) => Number(ply) < g.moves.length && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(move))).toBe(true)
  }
})

it('names no real player and no real game', () => {
  expect(games.every((g) => /^Gast \d+$/.test(g.opponent) && g.url === undefined)).toBe(true)
  expect(JSON.stringify(list)).not.toMatch(/http|lichess/)
})
