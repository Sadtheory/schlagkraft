import { describe, expect, it } from 'vitest'
import book from '../src/analysis/openings.json'
import type { OpeningBook } from '../src/analysis/openings'
import { buildProfile } from '../src/analysis/profile'
import { hasResults, restoreResults, resultsOf, signatureOf } from '../src/analysis/results'
import type { Game } from '../src/model/game'

const MOVES = 'e4 e5 Qg4 Nf6 Nc3 a6 Qd1 Nc6 Nf3 d6 Be2 Be7 O-O O-O a3 h6 h3 Be6 d3 Qd7'.split(' ')
const game: Game = {
  id: 'a', source: 'lichess', playedAt: 0, color: 'white', opponent: 'x', score: 1, speed: 'rapid', myRating: 1500, opponentRating: 1500,
  moves: MOVES, evals: MOVES.map((_, i) => ({ cp: i === 4 ? -900 : 0 })), best: { 5: 'f6g4' },
}

describe('stored results', () => {
  it('give the same profile as computed ones', () => {
    // The browser stores a copy
    const stored = structuredClone(resultsOf(game, book as OpeningBook))
    const copy = structuredClone(game)
    expect(hasResults(copy)).toBe(false)
    restoreResults(copy, stored)
    expect(hasResults(copy)).toBe(true)
    // Any replay would fail now
    const broken = Object.defineProperty(copy, 'moves', { value: new Proxy(MOVES, { get: (list, key) => { if (key === Symbol.iterator) throw new Error('replayed'); return Reflect.get(list, key) } }) })
    const plain = (g: Game) => JSON.stringify(buildProfile([g], 0, null, book as OpeningBook))
    expect(plain(broken)).toBe(plain(game))
  })

  it('belong to one state of the game', () => {
    const same = signatureOf(structuredClone(game))
    expect(signatureOf(game)).toBe(same)
    for (const change of [{ evals: undefined }, { score: 0 as const }, { best: { 5: 'f6e4' } }, { color: 'black' as const }, { moves: [...MOVES, 'Be3'] }]) {
      expect(signatureOf({ ...game, ...change })).not.toBe(same)
    }
    // Not part of the results
    expect(signatureOf({ ...game, myRating: 1700, opponent: 'y' })).toBe(same)
  })
})
