import { describe, expect, it } from 'vitest'
import { mergeGames, withBetterAnalysis, type Game } from '../src/model/game'
import { ageFactor, baseWeight, gameWeight, HALF_LIFE_DAYS, otbMinShare, UNDATED_AGE_DAYS, weighGames } from '../src/model/weights'

const NOW = Date.UTC(2026, 11, 26)
const DAY = 86_400_000

function game(over: Partial<Game> = {}): Game {
  return {
    id: 'a', source: 'lichess', playedAt: NOW, color: 'white', opponent: 'Opponent', score: 1, speed: 'rapid',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'], ...over,
  }
}

describe('weights', () => {
  it('counts over-the-board games three times, whatever the time control', () => {
    expect(baseWeight({ source: 'otb', speed: 'unknown' })).toBe(3)
    expect(baseWeight({ source: 'chesscom', speed: 'rapid' })).toBe(1)
    expect(baseWeight({ source: 'lichess', speed: 'blitz' })).toBe(0.5)
    expect(baseWeight({ source: 'lichess', speed: 'bullet' })).toBe(0.25)
  })

  it('halves every six months', () => {
    expect(ageFactor(NOW - HALF_LIFE_DAYS * DAY, NOW)).toBeCloseTo(0.5)
    expect(ageFactor(NOW - 2 * HALF_LIFE_DAYS * DAY, NOW)).toBeCloseTo(0.25)
    expect(ageFactor(NOW + DAY, NOW)).toBe(1)
    expect(ageFactor(null, NOW)).toBeCloseTo(0.5 ** (UNDATED_AGE_DAYS / HALF_LIFE_DAYS))
  })

  it('ranks a year-old over-the-board game below a fresh long online game', () => {
    const old = gameWeight(game({ source: 'otb', playedAt: NOW - 365.25 * DAY }), NOW)
    expect(old).toBeCloseTo(0.75)
    expect(old).toBeLessThan(gameWeight(game(), NOW))
  })
})

describe('minimum share of over-the-board games', () => {
  const many = (n: number, over: Partial<Game>) => Array.from({ length: n }, (_, i) => game({ id: `${over.source}${i}`, ...over }))
  const blitz = many(500, { source: 'lichess', speed: 'blitz' })
  const share = (games: Game[]) => {
    const weights = weighGames(games, NOW)
    const sum = (list: Game[]) => list.reduce((s, g) => s + weights.get(g.id)!, 0)
    return sum(games.filter((g) => g.source === 'otb')) / sum(games)
  }

  it('raises the minimum share slowly with the number of recent games', () => {
    for (const [count, expected] of [[1, 0.06], [3, 0.16], [7, 0.29], [20, 0.5], [37, 0.6], [60, 0.67]]) {
      expect(otbMinShare(many(count, { source: 'otb' }), NOW), `${count}`).toBeCloseTo(expected, 2)
    }
    expect(share([...blitz, ...many(7, { source: 'otb' })])).toBeCloseTo(otbMinShare(many(7, { source: 'otb' }), NOW))
    expect(otbMinShare(blitz, NOW)).toBe(0)
  })

  it('counts older games as less than one', () => {
    const old = many(20, { source: 'otb', playedAt: NOW - HALF_LIFE_DAYS * DAY })
    expect(otbMinShare(old, NOW)).toBeCloseTo(otbMinShare(many(10, { source: 'otb' }), NOW))
  })

  it('keeps newer over-the-board games ahead of older ones when raising them', () => {
    const old = game({ id: 'old', source: 'otb', playedAt: NOW - HALF_LIFE_DAYS * DAY })
    const weights = weighGames([...blitz, ...many(10, { source: 'otb' }), old], NOW)
    expect(weights.get('old')! / weights.get('otb0')!).toBeCloseTo(0.5)
  })

  it('never lowers a higher share and changes nothing without over-the-board games', () => {
    const few = [...many(10, { source: 'otb' }), game()]
    expect(weighGames(few, NOW).get('otb0')).toBe(3)
    expect(weighGames(blitz, NOW).get('lichess0')).toBe(0.5)
    expect(weighGames([], NOW).size).toBe(0)
  })
})

describe('merging', () => {
  it('replaces a known game, for example after Lichess analysed it', () => {
    const { games, added, duplicates } = mergeGames([game()], [game({ evals: [{ cp: 20 }] })])
    expect([games.length, added, duplicates]).toEqual([1, 0, 1])
    expect(games[0].evals).toEqual([{ cp: 20 }])
  })

  it('recognises the same game from another file', () => {
    expect(mergeGames([game()], [game({ id: 'b', playedAt: NOW - DAY / 2 })])).toMatchObject({ added: 0, duplicates: 1 })
  })

  it('keeps equal moves from different days or opponents', () => {
    const incoming = [game({ id: 'b', playedAt: NOW - 30 * DAY }), game({ id: 'c', opponent: 'Someone' })]
    expect(mergeGames([game()], incoming)).toMatchObject({ added: 2, duplicates: 0 })
  })

  it('keeps what a file does not say about a game that was loaded from the site', () => {
    const known = game({ speed: 'bullet', playedAt: NOW + 12_345, myRating: 1500, opponentRating: 1510, clocks: [60, 59], control: { base: 60, increment: 0 }, url: 'https://lichess.org/a' })
    for (const playedAt of [null, NOW - 3 * DAY]) {
      const copy = game({ speed: 'unknown', playedAt, opponent: '?' })
      expect(mergeGames([known], [copy]).games).toEqual([known])
    }
  })

  it('takes better data from a newer copy', () => {
    const known = game({ speed: 'unknown', playedAt: NOW })
    const copy = game({ speed: 'blitz', playedAt: NOW + 12_345, myRating: 1500 })
    expect(mergeGames([known], [copy]).games).toEqual([copy])
    // A corrected date of a game over the board
    const board = game({ source: 'otb', playedAt: NOW + 1 })
    expect(mergeGames([board], [{ ...board, playedAt: NOW - DAY }]).games[0].playedAt).toBe(NOW - DAY)
  })

  it('keeps the more precise analysis together with its level', () => {
    const quick = game({ evals: [{ cp: 1 }], depth: 1 })
    const precise = game({ evals: [{ cp: 2 }], depth: 2 })
    const lichess = game({ evals: [{ cp: 3 }] })
    expect(withBetterAnalysis(game(), quick)).toEqual(quick)
    expect(withBetterAnalysis(quick, precise)).toEqual(precise)
    expect(withBetterAnalysis(precise, quick)).toBe(precise)
    // Evaluations from Lichess count as the best level and carry none
    expect(mergeGames([lichess], [precise]).games[0]).toEqual(lichess)
  })

  it('sorts newest first with undated games last', () => {
    const incoming = [game({ id: 'x', playedAt: null }), game({ id: 'y', playedAt: NOW - 90 * DAY }), game({ id: 'z' })]
    expect(mergeGames([], incoming).games.map((g) => g.id)).toEqual(['z', 'y', 'x'])
  })
})
