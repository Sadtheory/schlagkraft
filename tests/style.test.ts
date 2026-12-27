import { describe, expect, it } from 'vitest'
import type { OpeningBook } from '../src/analysis/openings'
import { adviceFor, deviation, MIN_GAMES, ownOpenings, styleOf, typeOf, type StyleRow, type TraitFit, type TraitResult } from '../src/analysis/style'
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
  it('compares with rating, speed and colour', () => {
    const fit: TraitFit = { base: 1, slope: 0.1, classical: 0.5, blitz: 0, bullet: 0, white: 0.2, sd: 2, between: 0.2, gap: 0 }
    expect(deviation('keep', 1.2, 1500, 'rapid', 'white', fit)).toBeCloseTo(0)
    expect(deviation('keep', 4.6, 1600, 'classical', 'black', fit)).toBeCloseTo(1.5)
  })
})

describe('typeOf', () => {
  const at = (some: Partial<Record<Trait, number>>) => typeOf({ ...(Object.fromEntries(TRAITS.map((t) => [t, 0])) as Record<Trait, number>), ...some })

  it('names the type whose direction fits best', () => {
    expect(at({ attack: 1.5, advance: 1 })).toEqual({ type: 'attacker', second: null })
    expect(at({ keep: -1.5 }).type).toBe('technician')
    expect(at({ closed: 1.5, keep: 1 }).type).toBe('strategist')
  })

  it('names a second type that is nearly as strong, and none without a clear trait', () => {
    expect(at({ imbalance: 1.5, risk: 1.6 })).toEqual({ type: 'original', second: 'gambler' })
    expect(at({ attack: 0.5 })).toEqual({ type: 'allrounder', second: null })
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
    expect(styleOf(list, book)!.own).toEqual([
      { slot: 'blackD4', name: 'Grünfeld Defense', recent: 60, games: 60, score: 0.5, fit: null },
      { slot: 'blackD4', name: "Queen's Gambit Declined", recent: 40, games: 40, score: 0.5, fit: null },
    ])
    // Given up more than a year before the latest game, or only tried twice
    const DAY = 86_400_000
    const later = list.map((r, i) => (i < 58 ? r : { ...r, game: { ...r.game, playedAt: 400 * DAY } }))
    expect(ownOpenings(later, book, [])).toMatchObject([{ name: "Queen's Gambit Declined", recent: 40 }])
    // With White a defence is not an own choice, unless it belongs to an opening of White
    const white = list.map((r) => ({ ...r, game: { ...r.game, color: 'white' as const } }))
    expect(ownOpenings(white, book, []).map((o) => o.name)).toEqual(["Queen's Gambit"])
    // The better fit comes first, whatever is played more
    const fits = [{ slot: 'blackD4' as const, name: "Queen's Gambit Declined", fit: 0.2, played: 40, because: [] }]
    expect(ownOpenings(list, book, fits).map((o) => o.fit)).toEqual([0.2, null])
  })
})

describe('adviceFor', () => {
  const book: OpeningBook = { names: [], positions: {} }
  const result = (trait: Trait, position: number, better: TraitResult['better'] = null): TraitResult => ({ trait, position, error: 0.1, marked: position !== 0, gain: null, better })

  it('suggests gambits to those who give material', () => {
    const advice = adviceFor([result('risk', 1.5)], [], book).filter((a) => a.slot === 'whiteOpen')
    expect(advice[0]).toMatchObject({ name: "King's Gambit", played: 0, because: [{ trait: 'risk', high: true }] })
    expect(advice.at(-1)!.fit).toBeLessThan(0)
  })

  it('follows clear results against the style, and is silent without either', () => {
    expect(adviceFor([result('risk', 1.5, 'low')], [], book).filter((a) => a.slot === 'whiteOpen').at(-1)!.name).toBe("King's Gambit")
    expect(adviceFor([result('risk', 0)], [], book)).toEqual([])
  })
})
