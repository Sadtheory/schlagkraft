// Runs the engine over one game.

import type { Engine, Evaluation } from '../engine/uci'
import type { Eval, Game } from '../model/game'
import { Chess } from './chess'
import { lossOf, START_EVAL, THRESHOLDS } from './judge'

export type Analysis = Required<Pick<Game, 'evals' | 'best'>>

/** Positions the engine looks at per move: at every move, and around moves of the player that may be a mistake */
export interface Nodes {
  quick: number
  full: number
}

/** From this loss in the quick look on, a move may be a mistake */
const SUSPICIOUS = 3
/** Later positions hardly ever occur in two games */
const SHARED_PLIES = 24

/** Results of opening positions by the moves up to them, shared by all games */
export type SharedResults = Map<string, Evaluation & { nodes: number }>

/** The board has nothing left to calculate */
function finished(chess: Chess, white: boolean): Eval {
  if (!chess.hasMove()) return chess.isCheck() ? { mate: white ? 1 : -1 } : { cp: 0 }
  return chess.isInsufficientMaterial() ? { cp: 0 } : null
}

/**
 * Looks at all positions quickly and then again, more closely, at those before and after a suspicious move.
 * It goes from the last move to the first, because the engine remembers what it saw: the future of a position
 * is then already known. Resolves to null when `cancelled` turns true before the game is done.
 */
export async function analyseGame(engine: Engine, { moves, color }: Pick<Game, 'moves' | 'color'>, nodes: Nodes, cancelled: () => boolean, shared: SharedResults = new Map()): Promise<Analysis | null> {
  await engine.newGame()
  const chess = new Chess()
  const line: string[] = []
  const results: (Evaluation & { nodes: number })[] = []
  for (const san of moves) {
    const white = chess.turn() === 'w'
    const move = chess.move(san)
    line.push(move.from + move.to + (move.promotion ?? ''))
    results.push({ eval: finished(chess, white), best: null, nodes: 0 })
    if (results.at(-1)!.eval) results.at(-1)!.nodes = Infinity
  }

  const look = async (ply: number, wanted: number) => {
    const played = line.slice(0, ply + 1)
    const key = ply < SHARED_PLIES ? played.join(' ') : null
    const known = key === null ? undefined : shared.get(key)
    if (known && known.nodes >= wanted) results[ply] = known
    else {
      results[ply] = { ...(await engine.evaluate(played, wanted)), nodes: wanted }
      if (key !== null) shared.set(key, results[ply])
    }
  }
  const loss = (ply: number) => lossOf(ply ? results[ply - 1].eval : START_EVAL, results[ply].eval, ply % 2 === 0)

  for (let ply = moves.length - 1; ply >= 0; ply--) {
    if (cancelled()) return null
    if (!results[ply].nodes) await look(ply, nodes.quick)
  }
  const own = color === 'white' ? 0 : 1
  for (let ply = moves.length - 1; ply >= 0; ply--) {
    if (ply % 2 !== own) continue
    // The position before the move is only looked at again if the loss is still there
    for (const at of [ply, ply - 1]) {
      if (at < 0 || results[at].nodes >= nodes.full || (loss(ply) ?? 0) < SUSPICIOUS) continue
      if (cancelled()) return null
      await look(at, nodes.full)
    }
  }

  const best: Record<number, string> = {}
  for (const ply of moves.keys()) {
    const better = ply ? results[ply - 1].best : null
    if (better && better !== line[ply] && (loss(ply) ?? 0) >= THRESHOLDS.inaccuracy) best[ply] = better
  }
  return { evals: results.map((r) => r.eval), best }
}
