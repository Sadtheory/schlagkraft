import { describe, expect, it } from 'vitest'
import type { OpeningBook } from '../src/analysis/openings'
import { changesFor, deviation, MIN_GAMES, ownOpenings, practiceFor, styleOf, type OwnOpening, type StyleRow, type TraitFit, type TraitResult } from '../src/analysis/style'
import { observe } from '../src/analysis/skills'
import { typeOf, weakSpotOf, type AreaResult, type StrengthType } from '../src/analysis/types'
import type { SkillResult } from '../src/analysis/profile'
import { TRAITS, traitsOf, type Trait } from '../src/analysis/traits'
import type { Game } from '../src/model/game'

// Black trades the bishop on c3 for a knight, and both sides wait until move 20
const TRADE = 'd4 Nf6 c4 e6 Nc3 Bb4 e3 Bxc3+ bxc3 O-O Bd3 d6 Ne2 b6 O-O Bb7 f3 c5 e4 Nc6 Be3 Qe7 Qd2 Rad8 Rad1 Rfe8 Kh1 h6 h3 Kh8 Ng3 Kg8 Kg1 Kh8 Kh1 Kg8 Kg1 Kh8 Kh1 Kg8 Kg1'
// The Danish Gambit gives two pawns
const GAMBIT = 'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d6 Nf3 Nf6 O-O Be7 Nc3 O-O Re1 Bg4 h3 Bh5 g4 Bg6 Nd5 Nxd5 Qxd5 c6 Qd2 d5 exd5 cxd5 Bb3'

function game(moves: string, over: Partial<Game> = {}): Game {
  const list = moves.split(' ')
  return { id: Math.random().toString(36), source: 'lichess', playedAt: 0, color: 'white', opponent: 'x', score: 0.5, speed: 'rapid', myRating: 1500, opponentRating: 1500, moves: list, evals: list.map(() => ({ cp: 0 })), ...over }
}

describe('traitsOf', () => {
  it('sees bishop against knight and a closed centre', () => {
    expect(traitsOf(game(TRADE), null)).toMatchObject({ imbalance: 1, closed: 4, risk: 0, keep: 12 })
  })

  it('sees given pawns, but only from the side that gives them and in a playable position', () => {
    expect(traitsOf(game(GAMBIT), null)).toMatchObject({ risk: 1, imbalance: null })
    expect(traitsOf(game(GAMBIT, { color: 'black' }), null).risk).toBe(0)
    expect(traitsOf(game(GAMBIT, { evals: GAMBIT.split(' ').map(() => ({ cp: -300 })) }), null).risk).toBe(0)
  })

  it('counts moves into the other half for both colours', () => {
    // 15 own moves: exd5 and Nd5, Qxd5 reach the fifth rank
    expect(traitsOf(game(GAMBIT), null).advance).toBeCloseTo(3 / 15)
    expect(traitsOf(game('e4 e5 Nf3'), null)).toEqual({ advance: null, attack: null, keep: null, closed: null, risk: null, imbalance: null })
  })
})

describe('deviation', () => {
  it('compares games over the board with their own kind', () => {
    // As many pieces are more than usual online, but not there
    expect(deviation('keep', 9.4, 1800, 'board', 'white')).toBeLessThan(deviation('keep', 9.4, 1800, 'classical', 'white') - 0.3)
    expect(deviation('advance', 0.2, 1800, 'board', 'white')).toBeGreaterThan(deviation('advance', 0.2, 1800, 'classical', 'white') + 0.2)
  })

  it('compares with rating, speed and colour', () => {
    const fit: TraitFit = { base: 1, slope: 0.1, classical: 0.5, blitz: 0, bullet: 0, white: 0.2, sd: 2, between: 0.2, gap: 0 }
    expect(deviation('keep', 1.2, 1500, 'rapid', 'white', fit)).toBeCloseTo(0)
    expect(deviation('keep', 4.6, 1600, 'classical', 'black', fit)).toBeCloseTo(1.5)
  })
})

describe('typeOf', () => {
  const area = (type: StrengthType, ratio: number, error = 0.05, verdict: AreaResult['verdict'] = 'strength'): AreaResult => ({ type, ratio, likely: ratio, error, verdict })

  it('names the two best strengths, a certain one before an uncertain one', () => {
    expect(typeOf([area('opener', 0.75), area('finisher', 0.65, 0.12), area('tactician', 0.7)])).toEqual({ type: 'tactician', second: 'finisher' })
    expect(typeOf([area('endgamer', 0.7)])).toEqual({ type: 'endgamer', second: null })
  })

  it('names nothing that is not proven', () => {
    expect(typeOf([area('opener', 0.6, 0.3, 'unclear'), area('clock', 1.5, 0.1, 'weakness')])).toEqual({ type: 'allrounder', second: null })
  })
})

describe('weakSpotOf', () => {
  const skill = (name: string, ratio: number, count: number, verdict = 'weakness') => ({ skill: name, ratio, likely: ratio, count, verdict }) as SkillResult

  it('takes the weakness with the most additional mistakes, and the whole instead of a part', () => {
    expect(weakSpotOf([skill('hasty', 2, 10), skill('badTrade', 1.7, 100), skill('knightForBishop', 9, 200), skill('hungPiece', 3, 900, 'unclear')])!.skill).toBe('badTrade')
    expect(weakSpotOf([skill('savedGame', 0.5, 50), skill('endgame', 1, 500, 'typical')])).toBeNull()
  })
})

describe('styleOf', () => {
  const rows = (n: number, moves = TRADE, over: Partial<Game> = {}): StyleRow[] => Array.from({ length: n }, () => ({ game: game(moves, over), weight: 1, rating: 1500, speed: 'rapid' as const }))

  it('needs enough games', () => {
    expect(styleOf(rows(MIN_GAMES - 1), null)).toBeNull()
  })

  it('finds a player who looks for imbalances', () => {
    const style = styleOf(rows(100), null)!
    expect(style.traits.find((t) => t.trait === 'imbalance')).toMatchObject({ marked: true, position: 2.5, gain: null, better: null })
  })

  it('finds the kind of game that brings points', () => {
    const style = styleOf([...rows(60, TRADE, { score: 1 }), ...rows(60, GAMBIT, { score: 0 })], null)!
    expect(style.traits.find((t) => t.trait === 'closed')!.better).toBe('high')
    expect(style.traits.find((t) => t.trait === 'risk')!.better).toBe('low')
  })
})

describe('own openings', () => {
  it('lists what is played at the moment, even if it cannot be compared', () => {
    const list = Array.from({ length: 100 }, (_, i) => ({ game: game(i < 60 ? 'd4 Nf6 c4 g6 Nc3 d5' : 'd4 d5 c4 e6', { color: 'black' }), weight: 1, rating: 1500, speed: 'rapid' as const }))
    const book: OpeningBook = { names: ['Grünfeld Defense', "Queen's Gambit Declined"], positions: { 'rnbqkb1r/ppp1pp1p/5np1/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w': 0, 'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w': 1 } }
    const even = { slot: 'blackD4', score: 0.5, expected: 0.5, verdict: 'even' }
    expect(styleOf(list, book)!.own).toMatchObject([
      { ...even, name: 'Grünfeld Defense', recent: 60, games: 60 },
      { ...even, name: "Queen's Gambit Declined", recent: 40, games: 40 },
    ])
    // Given up more than a year before the latest game, or only tried twice
    const DAY = 86_400_000
    const later = list.map((r, i) => (i < 58 ? r : { ...r, game: { ...r.game, playedAt: 400 * DAY } }))
    expect(ownOpenings(later, book)).toMatchObject([{ name: "Queen's Gambit Declined", recent: 40 }])
    // With White a defence is not an own choice, unless it belongs to an opening of White
    const white = list.map((r) => ({ ...r, game: { ...r.game, color: 'white' as const } }))
    expect(ownOpenings(white, book).map((o) => o.name)).toEqual(["Queen's Gambit"])
  })

  const DANISH: OpeningBook = { names: ["King's Gambit"], positions: { 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w': 0 } }
  const played = (n: number, over: Partial<Game>, moves = GAMBIT): StyleRow[] => Array.from({ length: n }, () => ({ game: game(moves, over), weight: 1, rating: 1500, speed: 'rapid' as const }))

  it('judges an opening by the points against the expected ones, not by the points alone', () => {
    const verdict = (n: number, over: Partial<Game>) => ownOpenings(played(n, over), DANISH)[0].verdict
    expect(verdict(60, { score: 1 })).toBe('good')
    expect(verdict(60, { score: 0 })).toBe('bad')
    expect(verdict(60, { score: 0, opponentRating: 2300 })).toBe('even')
    expect(verdict(10, { score: 0 })).toBe('unknown')
    expect(verdict(60, { score: 0, opponentRating: undefined })).toBe('unknown')
  })

  it('finds the opening in which a weakness shows up, but not from a few cases', () => {
    const evals = GAMBIT.split(' ').map((_, i) => ({ cp: i < 14 ? 0 : -900 }))
    const rows = played(6, { evals }).map((r) => ({ ...r, seen: observe(r.game, DANISH) }))
    const found = practiceFor(rows, DANISH, 'opening')!
    expect(found).toMatchObject({ slot: 'whiteOpen', name: "King's Gambit", games: 6, cases: 6 })
    expect(found.ids.has(rows[0].game.id)).toBe(true)
    expect(practiceFor(rows.slice(0, 4), DANISH, 'opening')).toBeNull()
  })
})

describe('changesFor', () => {
  const own = (verdict: OwnOpening['verdict'], name = "King's Gambit"): OwnOpening => ({ slot: 'whiteOpen', name, recent: 9, games: 60, score: 0.3, expected: 0.5, chances: 0, verdict })
  const result = (trait: Trait, better: TraitResult['better'], position = 0): TraitResult => ({ trait, position, error: 0.1, marked: position !== 0, gain: null, better })

  it('leaves openings alone that do not clearly do badly', () => {
    expect(changesFor([own('even'), own('good'), own('unknown')], [result('risk', 'high')])).toEqual([])
  })

  it('suggests others by the results and never by the preferences', () => {
    const plain = changesFor([own('bad')], [])
    expect(plain[0].instead).toHaveLength(3)
    expect(plain[0].instead.map((o) => o.name)).not.toContain("King's Gambit")
    expect(changesFor([own('bad')], [result('risk', null, 2)])).toEqual(plain)
    expect(changesFor([own('bad', 'Italian Game')], [result('risk', 'high')])[0].instead[0]).toEqual({ name: "King's Gambit", because: [{ trait: 'risk', high: true }] })
  })
})
