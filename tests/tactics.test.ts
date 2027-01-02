import { describe, expect, it } from 'vitest'
import { tacticsOf } from '../src/analysis/tactics'
import type { Eval, Game } from '../src/model/game'

const level: Eval = { cp: 0 }
/** Every position is level unless stated otherwise */
function game(line: string, over: { evals?: Record<number, Eval>; best?: Record<number, string>; color?: 'white' | 'black' } = {}): Game {
  const moves = line.split(' ')
  return {
    id: line, source: 'lichess', playedAt: 0, color: over.color ?? 'white', opponent: 'Ben', score: 0, speed: 'rapid',
    moves, evals: moves.map((_, i) => over.evals?.[i] ?? level), best: over.best,
  }
}
const motifs = (g: Game) => tacticsOf(g).errors.map((e) => [e.ply, e.motif])

describe('tacticsOf', () => {
  it('finds a hung piece from the answer that was played', () => {
    const g = game('e4 e5 Qh5 Nc6 Qxe5+ Nxe5', { evals: { 4: { cp: -900 }, 5: { cp: -900 } }, best: { 4: 'f1c4' } })
    expect(tacticsOf(g)).toEqual({ moves: 3, mateChances: 0, errors: [{ ply: 4, motif: 'hungPiece', kind: 'tactical', theme: 'material', side: 'allowed', played: 'Qxe5+', better: 'Bc4', answer: 'Nxe5' }] })
  })

  it('finds a hung piece the opponent did not take', () => {
    const g = game('e4 e5 Qg4 Nf6 Nc3 a6', { evals: { 4: { cp: -900 } }, best: { 5: 'f6g4' } })
    expect(tacticsOf(g).errors).toMatchObject([{ ply: 4, motif: 'hungPiece', answer: 'Nxg4' }])
    // For Black the same moment is a missed capture
    expect(tacticsOf({ ...g, color: 'black' }).errors).toMatchObject([{ ply: 5, motif: 'missedCapture', better: 'Nxg4' }])
  })

  it('does not call an even trade a hung piece', () => {
    const g = game('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6', { evals: { 6: { cp: -200 }, 7: { cp: -200 } } })
    expect(motifs(g)).toEqual([[6, null]])
  })

  it('does not call a protected piece hung', () => {
    const g = game('e4 e5 Nf3 Nc6 d3 Nd4 Nxd4 exd4', { evals: { 4: { cp: -200 } , 5: { cp: -200 } }, best: { 5: 'c6d4' } })
    expect(motifs(g)).toEqual([[4, null]])
  })

  it('finds allowed and missed forks', () => {
    // 5... Nxc2+ attacks king and rook
    const g = game('e4 e5 Nc3 Nc6 Qh5 Nd4 a3 Nxc2+', { evals: { 6: { cp: -500 }, 7: { cp: -500 } }, best: { 6: 'e1d1' } })
    expect(tacticsOf(g).errors).toMatchObject([{ ply: 6, motif: 'allowedFork', answer: 'Nxc2+' }])
    const missed = game('e4 e5 Nc3 Nc6 Qh5 Nd4 a3 a6', { evals: { 6: { cp: -500 } }, best: { 7: 'd4c2' }, color: 'black' })
    expect(tacticsOf(missed).errors).toMatchObject([{ ply: 7, motif: 'missedFork', better: 'Nxc2+' }])
  })

  it('counts the new piece when a capture promotes', () => {
    const line = 'e4 d5 exd5 c6 dxc6 a6 cxb7 a5 bxc8=Q Qxc8'
    // White has won a bishop for the pawn, so nothing was hung. Taking the rook was better.
    expect(tacticsOf(game(line, { evals: { 8: { cp: -900 }, 9: { cp: -900 } }, best: { 8: 'b7a8q' } })).errors).toMatchObject([{ ply: 8, motif: 'missedCapture', better: 'bxa8=Q' }])
    // The bishop is protected, but is lost for a pawn
    expect(tacticsOf(game(line, { evals: { 7: { cp: 900 }, 8: { cp: 900 }, 9: { cp: 900 } }, color: 'black' })).errors).toMatchObject([{ ply: 7, motif: 'hungPiece', answer: 'bxc8=Q' }])
  })

  it('counts mates on the board and those that were missed', () => {
    const found = game('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', { evals: { 5: { mate: 1 }, 6: { mate: 1 } } })
    expect(tacticsOf(found)).toMatchObject({ mateChances: 1, errors: [] })
    const missed = game('e4 e5 Bc4 Nc6 Qh5 Nf6 Nc3 d6', { evals: { 5: { mate: 1 } }, best: { 6: 'h5f7' } })
    expect(tacticsOf(missed)).toMatchObject({ mateChances: 1, errors: [{ ply: 6, motif: 'missedMate', better: 'Qxf7#' }] })
    // A slower mate is no mistake, nor is a mate that nobody can see
    expect(tacticsOf(game('e4 e5 Bc4 Nc6 Qh5 Nf6 Nc3 d6', { evals: { 5: { mate: 1 }, 6: { mate: 4 }, 7: { mate: 4 } } })).errors).toEqual([])
    expect(tacticsOf(game('e4 e5 Bc4 Nc6', { evals: { 1: { mate: 9 }, 2: { cp: 900 } } })).mateChances).toBe(0)
  })

  it('names a mate the player allowed, also as the last move of the game', () => {
    const g = game('e4 e5 Bc4 Nc6 Qh5 Nf6', { evals: { 5: { mate: 1 } }, color: 'black' })
    expect(motifs(g)).toEqual([[5, 'allowedMate']])
  })

  it('is empty without evaluations', () => {
    expect(tacticsOf({ ...game('e4 e5'), evals: undefined })).toEqual({ moves: 0, mateChances: 0, errors: [] })
  })
})

describe('themes', () => {
  const theme = (moves: string, bad: number, best: Record<number, string> = {}, white = true) => {
    const list = moves.split(' ')
    const g = game(moves, { evals: Object.fromEntries(list.map((_, i) => [i, { cp: i >= bad ? (white ? -400 : 400) : 0 }])), best })
    const { theme, side, kind } = tacticsOf({ ...g, color: white ? 'white' : 'black' }).errors[0]
    return kind === 'tactical' ? [theme, side] : [theme, side, kind]
  }

  it('sees a pin', () => {
    // 3. Qxe5 takes a pawn and pins the bishop to the king
    expect(theme('e4 e5 Qh5 Be7 Qxe5', 3, {}, false)).toEqual(['pin', 'allowed'])
  })

  it('sees a discovered attack', () => {
    // The known trap: 9. Bb5+ opens the d file and wins the queen on d4
    expect(theme('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4 Bb5+', 15, {}, false)).toEqual(['discovered', 'allowed'])
  })

  it('tells a wrong capture from other captures', () => {
    expect(theme('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 d6 Nxc6 bxc6', 8)[0]).toBeUndefined()
    // A knight for a protected pawn
    expect(theme('e4 e5 Nf3 Nc6 Nxe5 Nxe5', 4)[2]).toBeUndefined()
    expect(theme('e4 d5 Nc3 d4 Nd5 e6 Nf4 Qg5 a3 Qxf4', 8)).toEqual(['material', 'allowed'])
  })

  it('sorts the other captures by what they do to the material', () => {
    // 3. Bc4 leaves the pawn on e4
    expect(theme('e4 e5 Nf3 Nf6 Bc4 Nxe4', 4)).toEqual(['pawnWin', 'allowed'])
    // 5. Bxf6 takes the only defender of the bishop on d5
    expect(theme('d4 d6 Nc3 Nf6 Bg5 Be6 e3 Bd5 Bxf6', 7, {}, false)).toEqual(['defender', 'allowed'])
    // 4. Nxe5 gives a knight for a pawn
    expect(theme('e4 e5 Nf3 Nc6 Nc3 Be7 Nxe5', 5, {}, false)).toEqual(['sacrifice', 'allowed'])
  })

  it('does not call an even trade tactical, whoever starts it', () => {
    // 4. Bxc6 trades bishop for knight, the pawn on e5 is not enough for a removed defender
    expect(theme('e4 e5 Nf3 Nc6 Bb5 Be7 Bxc6', 5, {}, false)).toEqual(['pieceTrade', 'allowed', 'trade'])
    // Pawns, traded by the player and by the opponent
    expect(theme('e4 d5 exd5 Qxd5', 2)).toEqual(['pawnTrade', undefined, 'trade'])
    expect(theme('e4 e6 d4 d5 Nc3 dxe4 Nxe4', 4)).toEqual(['pawnTrade', 'allowed', 'trade'])
  })
})
