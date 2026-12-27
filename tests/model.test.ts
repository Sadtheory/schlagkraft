import { describe, expect, it } from 'vitest'
import { mergeGames, type Game } from '../src/model/game'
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

  it('gives ten recent games 40 percent against 500 blitz games', () => {
    expect(share([...blitz, ...many(10, { source: 'otb' })])).toBeCloseTo(0.4)
  })

  it('reaches the full share with ten games spread over the last year', () => {
    const spread = Array.from({ length: 10 }, (_, i) => game({ id: `s${i}`, source: 'otb', playedAt: NOW - (i + 0.5) * 36.5 * DAY }))
    expect(otbMinShare(spread, NOW)).toBeCloseTo(0.4)
  })

  it('gives less with few or old games', () => {
    expect(share([...blitz, ...many(5, { source: 'otb' })])).toBeCloseTo(0.2)
    expect(share([...blitz, ...many(10, { source: 'otb', playedAt: NOW - 365.25 * DAY })])).toBeCloseTo(0.2)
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

  it('sorts newest first with undated games last', () => {
    const incoming = [game({ id: 'x', playedAt: null }), game({ id: 'y', playedAt: NOW - 90 * DAY }), game({ id: 'z' })]
    expect(mergeGames([], incoming).games.map((g) => g.id)).toEqual(['z', 'y', 'x'])
  })
})
