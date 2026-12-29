import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { loadOpenings } from '../src/analysis/openings'
import { areaOf, CAPTURES, KINDS, observe, OPENING_AREAS, parentOf, PLANS, SIDES, SITUATIONS, THEMES, TRADE_CHOICES } from '../src/analysis/skills'
import { ideaOf, opensKing, weakensPawns } from '../src/analysis/plans'
import { boardOf, endgameOf, ENDGAMES, kingAttackers, kingInCentre, neglectsDevelopment, pawnMove, situationOf, tradeOf, TRADES } from '../src/analysis/subareas'
import { tacticsOf } from '../src/analysis/tactics'
import type { Eval, Game } from '../src/model/game'

const play = (fen: string, san: string) => new Chess(fen).move(san)

describe('opening areas', () => {
  it('notices a piece that moves twice while others wait', () => {
    const fen = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3'
    expect(neglectsDevelopment(fen, play(fen, 'Ng5'))).toBe(true)
    expect(neglectsDevelopment(fen, play(fen, 'Nc3'))).toBe(false)
    expect(neglectsDevelopment(fen, play(fen, 'd4'))).toBe(false)
  })

  it('notices two minor pieces behind, whatever is played', () => {
    const fen = 'rnbqkbnr/ppp2ppp/8/3pp3/4P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 0 3'
    expect(neglectsDevelopment(fen, play(fen, 'h6'))).toBe(true)
  })

  it('counts a king in the middle only after move eight', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R4RK1 w kq - 0 9'
    expect(kingInCentre(fen, 17, false)).toBe(true)
    expect(kingInCentre(fen, 15, false)).toBe(false)
    expect(kingInCentre(fen, 16, true)).toBe(false)
  })

  it('tells centre pawns from flank pawns', () => {
    const fen = new Chess().fen()
    expect(['e4', 'c4', 'h3', 'Nf3'].map((san) => pawnMove(play(fen, san)))).toEqual(['centre', 'centre', 'flank', null])
  })
})

describe('middlegame situations', () => {
  it('counts pieces that reach the squares around the king, but not through others', () => {
    expect(kingAttackers(boardOf('6k1/5ppp/8/8/8/3B4/8/K5R1 w - - 0 1'), true)).toBe(2)
    expect(kingAttackers(boardOf('6k1/5ppp/6n1/8/8/8/6P1/K5R1 w - - 0 1'), true)).toBe(0)
  })

  it('sees attack and defence from both sides', () => {
    const fen = 'r1bq1rk1/ppp2ppp/2n5/3p4/3P4/2PB1Q1R/PP3PPP/R5K1 w - - 0 15'
    expect(situationOf(fen, true)).toBe('attack')
    expect(situationOf(fen, false)).toBe('defence')
  })

  it('tells quiet positions from the way to the endgame', () => {
    expect(situationOf(new Chess().fen(), true)).toBe('quiet')
    expect(situationOf('r1b1kb1r/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R1B1KB1R w KQkq - 0 8', true)).toBe('transition')
  })
})

describe('trades', () => {
  const fen = '3qr1k1/8/2n3b1/1B6/4N3/8/8/3QR1K1 w - - 0 20'

  it('names the kind by the two pieces', () => {
    expect(tradeOf(fen, 'Bxc6')).toBe('bishopForKnight')
    expect(tradeOf(fen, 'Qxd8')).toBe('queenTrade')
    expect(tradeOf('6k1/8/8/3b4/8/2N5/8/6K1 w - - 0 20', 'Nxd5')).toBe('knightForBishop')
    expect(tradeOf('r5k1/8/8/8/8/8/8/R3R1K1 w - - 0 20', 'Raxa8+')).toBe('rookTrade')
  })

  it('needs pieces of the same value and an opponent who takes back', () => {
    expect(tradeOf(fen, 'Qxg6')).toBeNull()
    expect(tradeOf(fen, 'Nc5')).toBeNull()
    expect(tradeOf(fen, 'Bxc6', 'Kh8')).toBeNull()
    expect(tradeOf(fen, 'Bxc6', 'Rxe4')).toBeNull()
    expect(tradeOf(fen, 'Bxc6', 'bxc6')).toBe('bishopForKnight')
  })
})

describe('endgames', () => {
  it('sorts by material', () => {
    const of = (pieces: string) => endgameOf(`4k3/pp6/8/8/8/${pieces}/PP6/4K3 w - - 0 40`)
    expect(['8', 'r6R', 'r5NR', 'b6B', 'n6N', 'b6N', 'q6Q', 'q5RQ', 'q5NQ', 'qr4NQ'].map(of)).toEqual([
      'pawnEndgame', 'rookEndgame', 'rookMinorEndgame', 'bishopEndgame', 'knightEndgame', 'bishopKnightEndgame', 'queenEndgame', 'queenRookEndgame', 'queenMinorEndgame', 'queenMinorEndgame',
    ])
  })
})

describe('plans', () => {
  const idea = (fen: string, san: string) => ideaOf(play(fen, san))

  it('recognises pawn levers, also by capturing', () => {
    const fen = '4k3/pp3ppp/4p3/3p4/2P5/8/PP3PPP/4K3 w - - 0 20'
    expect(idea('4k3/pp3ppp/4p3/3p4/8/8/PPP2PPP/4K3 w - - 0 20', 'c4')).toBe('lever')
    expect(idea(fen, 'cxd5')).toBe('lever')
    expect(idea(fen, 'c5')).toBe('pawnPush')
  })

  it('recognises open files and outposts', () => {
    const fen = '6k1/pp3ppp/4p3/8/3P4/2N5/PP3PPP/R5K1 w - - 0 20'
    expect(idea(fen, 'Rc1')).toBe('openFile')
    expect(idea(fen, 'Rd1')).toBe('regroup')
    expect(idea(fen, 'Ne4')).toBe('regroup')
    expect(idea('6k1/pp3p1p/8/8/3P1N2/8/PP3PPP/6K1 w - - 0 20', 'Nd5')).toBe('regroup')
    expect(idea('6k1/pp3ppp/4p3/8/3P4/3N4/PP3PPP/6K1 w - - 0 20', 'Ne5')).toBe('regroup')
    expect(idea('6k1/pp4pp/4p3/8/3P4/3N4/PP3PPP/6K1 w - - 0 20', 'Ne5')).toBe('outpost')
    expect(idea('6k1/pp3ppp/3n4/3p4/8/8/PP4PP/6K1 b - - 0 20', 'Ne4')).toBe('outpost')
  })

  it('recognises even trades and leaves out checks and king moves', () => {
    const fen = '6k1/pp3ppp/8/3b4/8/2N5/PP3PPP/3R2K1 w - - 0 20'
    expect(idea(fen, 'Nxd5')).toBe('trade')
    expect(idea(fen, 'Kf1')).toBeNull()
    expect(idea('6k1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 20', 'Rd8#')).toBeNull()
  })

  it('sees weakened pawns and a weakened king', () => {
    const trade = '6k1/pp3ppp/8/4p3/3P4/8/PPP3PP/6K1 w - - 0 20'
    expect(weakensPawns(play(trade, 'dxe5'))).toBe(true)
    expect(weakensPawns(play(trade, 'c3'))).toBe(false)
    expect(opensKing(play(trade, 'g4'))).toBe(true)
    expect(opensKing(play(trade, 'b4'))).toBe(false)
    expect(opensKing(play(trade.replace(' w ', ' b '), 'h6'))).toBe(true)
  })
})

describe('counting', () => {
  const OPEN = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6 Qd2 Nbd7 a4 Rc8 a5 Qc7 h3 h6'.split(' ')
  let id = 0
  const game = (at: Record<number, Eval>, best?: Record<number, string>): Game => ({
    id: `a${id++}`, source: 'lichess', playedAt: 0, color: 'white', opponent: 'Ben', score: 1, speed: 'rapid', moves: OPEN,
    evals: OPEN.map((_, i) => at[i] ?? { cp: 0 }), ...(best ? { best: OPEN.map((_, i) => best[i] ?? null) } : {}),
  } as Game)

  it('puts every move into exactly one situation, and the kinds add up to the phase', async () => {
    const seen = observe(game({ 20: { cp: -300 }, 24: { cp: -300 } }), await loadOpenings())
    const sum = (skills: readonly (keyof typeof seen)[], what: (s: keyof typeof seen) => number) => skills.reduce((n, s) => n + what(s), 0)
    expect(sum(SITUATIONS, (s) => seen[s].exposure)).toBe(seen.middlegame.exposure)
    expect(sum(ENDGAMES, (s) => seen[s].exposure)).toBe(seen.endgame.exposure)
    expect(sum(KINDS, (s) => seen[s].events.length)).toBe(seen.middlegame.events.length)
    expect(seen.badPawnMove.events.length).toBeGreaterThan(0)
  })

  it('separates theory from the moves right after it', async () => {
    const book = await loadOpenings()
    const early = observe(game({ 2: { cp: -300 } }), book)
    expect([early.inBook.events.length, early.afterBook.events.length]).toEqual([1, 0])
    // Theory ends with move nine, and the game with move thirteen
    expect(early.afterBook.exposure).toBe(4)
    const without = observe(game({ 2: { cp: -300 } }))
    expect([without.inBook.exposure, without.afterBook.exposure]).toEqual([0, 0])
  })

  it('remembers a game with and without the opening list apart', async () => {
    const book = await loadOpenings()
    const g = game({ 2: { cp: -300 } })
    const without = observe(g)
    expect(observe(g)).toBe(without)
    expect(observe(g, book).inBook.exposure).toBeGreaterThan(0)
    expect(observe(g)).toBe(without)
  })

  it('names an even exchange that loses as a bad trade', () => {
    const moves = 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6'.split(' ')
    const g = { ...game({}), moves, evals: moves.map((_, i) => (i === 6 ? { cp: -300 } : { cp: 0 })) }
    expect(tacticsOf(g).errors.map((e) => e.kind)).toEqual(['trade'])
  })

  it('counts a missed plan by the better move, unless there was a tactical motif', async () => {
    const book = await loadOpenings()
    const seen = observe(game({ 24: { cp: -300 } }, { 24: 'b3c1' }), book)
    expect([seen.missedPlan, seen.missedFile].map((o) => o.events.length)).toEqual([1, 0])
    expect(seen.missedPlan.events[0]).toMatchObject({ ply: 24, played: 'h3', better: 'Nc1' })
    // The d file has no white pawn any more
    expect(observe(game({ 24: { cp: -300 } }, { 24: 'a1d1' }), book).missedFile.events).toHaveLength(1)
    expect(seen.weakenedKing.events).toHaveLength(1)
  })

  it('splits bad trades by kind and measures them by the trades', async () => {
    const book = await loadOpenings()
    // Black takes the knight on d5 with the bishop, once as a mistake and once not
    const moves = [...OPEN.slice(0, 24), 'Nd5', 'Bxd5', 'exd5']
    const evals = (bad: boolean) => moves.map((_, i) => ({ cp: bad && i >= 25 ? 300 : 0 }))
    const [wrong, right] = [true, false].map((bad) => observe({ ...game({}), color: 'black', moves, evals: evals(bad) }, book))
    expect(wrong.badTrade.events).toHaveLength(1)
    expect([wrong.bishopForKnight.exposure, wrong.bishopForKnight.events.length]).toEqual([1, 1])
    expect([right.bishopForKnight.exposure, right.bishopForKnight.events.length]).toEqual([1, 0])
  })

  it('counts a missed or allowed even trade as a trade and not as tactics', async () => {
    const book = await loadOpenings()
    // Nd5 lets Black trade the bishop for the knight
    const allowed = observe({ ...game({ 24: { cp: -300 }, 25: { cp: -300 } }), moves: [...OPEN.slice(0, 24), 'Nd5', 'Bxd5', 'exd5'], evals: [...OPEN.slice(0, 24).map(() => ({ cp: 0 })), { cp: -300 }, { cp: -300 }, { cp: -300 }] }, book)
    expect([allowed.badTrade, allowed.midTradeAllowed, allowed.tacticalMistake, allowed.midAllowed].map((o) => o.events.length)).toEqual([1, 1, 0, 0])
    // Not a wrong trade that was played
    expect(allowed.bishopForKnight.events).toHaveLength(0)
  })

  it('knows the phase of every area', () => {
    for (const s of [...OPENING_AREAS, ...SITUATIONS, ...KINDS, ...PLANS, ...TRADES, ...THEMES, ...CAPTURES, ...SIDES, ...TRADE_CHOICES, ...ENDGAMES]) {
      expect(areaOf(s)).toBe('phases')
      expect(parentOf(s)).not.toBeNull()
    }
    expect([parentOf('middlegame'), parentOf('hungPiece')]).toEqual([null, null])
  })
})
