// Stockfish in a web worker. One engine evaluates one position at a time.

import type { Eval } from '../model/game'

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`

/** No answer takes this long, not even on a slow phone. Some crashes inside the worker are only noticed by silence. */
const TIMEOUT_MS = 60_000

export interface Evaluation {
  eval: Eval
  /** best move in UCI, for example "e2e4" */
  best: string | null
}

export interface Engine {
  newGame(): Promise<void>
  /** Evaluates the position after these UCI moves. The full line lets the engine see repetitions. */
  evaluate(moves: string[], nodes: number): Promise<Evaluation>
  stop(): void
}

/** Reads the score of an "info" line and turns it to White's point of view */
export function parseScore(line: string, whiteToMove: boolean): Eval {
  const m = line.match(/ score (cp|mate) (-?\d+)/)
  // Bounds are only half finished results
  if (!m || / (lower|upper)bound/.test(line)) return null
  const value = Number(m[2]) * (whiteToMove ? 1 : -1)
  return m[1] === 'cp' ? { cp: value } : { mate: value }
}

export class StockfishEngine implements Engine {
  #worker: Worker
  #onLine: (line: string) => void = () => {}
  #fail: (error: Error) => void = () => {}
  #broken: Error | null = null

  private constructor() {
    this.#worker = new Worker(ENGINE_URL)
    this.#worker.onmessage = (e: MessageEvent<unknown>) => this.#onLine(String(e.data))
    this.#worker.onerror = (e) => {
      this.#broken = new Error(e.message || 'engine crashed')
      this.#fail(this.#broken)
    }
  }

  static async start(): Promise<StockfishEngine> {
    const engine = new StockfishEngine()
    try {
      await engine.#ask(['uci'], 'uciok')
      await engine.#ask(['setoption name Hash value 16', 'isready'], 'readyok')
    } catch (e) {
      engine.stop()
      throw e
    }
    return engine
  }

  #ask(commands: string[], until: string, onInfo?: (line: string) => void): Promise<string> {
    if (this.#broken) return Promise.reject(this.#broken)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.#fail(new Error('engine does not answer')), TIMEOUT_MS)
      this.#fail = (error) => {
        clearTimeout(timer)
        reject(error)
      }
      this.#onLine = (line) => {
        if (line.startsWith(until)) {
          clearTimeout(timer)
          resolve(line)
        } else onInfo?.(line)
      }
      for (const c of commands) this.#worker.postMessage(c)
    })
  }

  async newGame(): Promise<void> {
    await this.#ask(['ucinewgame', 'isready'], 'readyok')
  }

  async evaluate(moves: string[], nodes: number): Promise<Evaluation> {
    let score: Eval = null
    const position = `position startpos${moves.length ? ` moves ${moves.join(' ')}` : ''}`
    const answer = await this.#ask([position, `go nodes ${nodes}`], 'bestmove', (line) => {
      score = parseScore(line, moves.length % 2 === 0) ?? score
    })
    const best = answer.split(' ')[1]
    return { eval: score, best: best && best !== '(none)' ? best : null }
  }

  /** Ends the worker. A running evaluation is rejected. */
  stop(): void {
    this.#worker.terminate()
    this.#broken ??= new Error('stopped')
    this.#fail(this.#broken)
  }
}
