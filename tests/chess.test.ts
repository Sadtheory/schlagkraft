import { Chess as Reference } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { Chess } from '../src/analysis/chess'

/** Always the same numbers, so that a failure can be repeated */
function random(seed: number): () => number {
  return () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
}

describe('Chess', () => {
  // chess.js takes its time
  it('agrees with chess.js in random games', { timeout: 30_000 }, () => {
    const next = random(7)
    for (let game = 0; game < 8; game++) {
      const reference = new Reference()
      const chess = new Chess()
      for (let ply = 0; ply < 120 && !reference.isGameOver(); ply++) {
        const all = reference.moves({ verbose: true })
        const move = all[Math.floor(next() * all.length)]
        const { from, to, promotion } = move
        const targets = all.filter((m) => m.to === to).map((m) => m.san).sort()
        expect(chess.movesTo(to).map((m) => m.san).sort()).toEqual(targets)
        expect(chess.attackers(to, 'w')).toEqual(reference.attackers(to, 'w'))
        const found = chess.find({ from, to, promotion })!
        expect([found.san, found.before, found.after, found.captured, found.piece]).toEqual([move.san, move.before, move.after, move.captured, move.piece])
        reference.move(move.san)
        chess.replay(move.san)
        expect(chess.fen()).toBe(reference.fen())
        expect([chess.isCheck(), chess.hasMove(), chess.isInsufficientMaterial()]).toEqual([reference.isCheck(), !(reference.isCheckmate() || reference.isStalemate()), reference.isInsufficientMaterial()])
      }
    }
  })

  it.each([
    ['castling', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'O-O-O'],
    ['a lost right after a captured rook', 'r3k2r/8/8/8/8/8/6B1/R3K2R w KQkq - 0 1', 'Bxa8'],
    ['en passant', 'rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 2', 'dxe3'],
    ['promotion with mate', '6k1/P4ppp/8/8/8/8/8/6K1 w - - 0 1', 'a8=Q#'],
    ['two knights on one file', '4k3/8/8/1N6/8/8/8/1N2K3 w - - 0 1', 'N1c3'],
    ['three queens', '7k/8/8/8/Q6Q/8/8/K6Q w - - 0 1', 'Qh1e4'],
  ])('knows %s', (_, fen, san) => {
    const chess = new Chess(fen)
    const move = chess.move(san)
    const expected = new Reference(fen).move(san)
    expect([move.san, move.after, chess.fen()]).toEqual([expected.san, expected.after, expected.after])
  })

  it('takes moves back and refuses illegal ones', () => {
    const chess = new Chess()
    const start = chess.fen()
    chess.move('e4')
    chess.move('d5')
    chess.move('exd5')
    chess.undo(); chess.undo(); chess.undo()
    expect(chess.fen()).toBe(start)
    expect(chess.find('Ke2')).toBeNull()
    expect(chess.find({ from: 'e1', to: 'h1' })).toBeNull()
    expect(() => chess.replay('Nd4')).toThrow()
  })
})
