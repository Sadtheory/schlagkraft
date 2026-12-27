import { depthOf, mergeGames, type Depth, type Game, type Source } from '../model/game'
import type { Analysis } from '../analysis/analyse'
import { deleteGames, loadGames, putGames, updateGame } from './db'

class Library {
  games = $state.raw<Game[]>([])
  loaded = $state(false)
  /** set when the browser refuses storage, for example in some private windows */
  storageFailed = $state(false)
  /** one import at a time, so that none overwrites the result of another */
  #queue: Promise<unknown> = Promise.resolve()

  async load(): Promise<void> {
    try {
      this.games = mergeGames([], await loadGames()).games
    } catch {
      this.storageFailed = true
    }
    this.loaded = true
  }

  add(incoming: Game[]): Promise<{ added: number; duplicates: number }> {
    const run = this.#queue.then(async () => {
      const { games, added, duplicates } = mergeGames(this.games, incoming)
      const ids = new Set(incoming.map((g) => g.id))
      this.games = games
      try {
        await putGames(games.filter((g) => ids.has(g.id)))
      } catch {
        this.storageFailed = true
      }
      return { added, duplicates }
    })
    this.#queue = run
    return run
  }

  /** Adds an analysis made here. Ignored if the game was removed or already has one that is at least as precise. */
  saveAnalysis(id: string, { evals, best }: Analysis, depth: Depth): Promise<void> {
    const run = this.#queue.then(async () => {
      const known = this.games.find((g) => g.id === id)
      if (!known || depthOf(known) >= depth) return
      const game = { ...known, evals, best, depth }
      this.games = this.games.map((g) => (g === known ? game : g))
      try {
        await updateGame(game)
      } catch {
        this.storageFailed = true
      }
    })
    this.#queue = run
    return run
  }

  remove(source: Source): Promise<void> {
    const run = this.#queue.then(async () => {
      const ids = this.games.filter((g) => g.source === source).map((g) => g.id)
      this.games = this.games.filter((g) => g.source !== source)
      try {
        await deleteGames(ids)
      } catch {
        this.storageFailed = true
      }
    })
    this.#queue = run
    return run
  }
}

export const library = new Library()
