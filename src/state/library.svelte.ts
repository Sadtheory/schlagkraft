import { depthOf, mergeGames, type Depth, type Game, type Source } from '../model/game'
import type { Analysis } from '../analysis/analyse'
import { deleteGames, loadGames, putGames, updateGame } from './db'
import { isStartDate, startOf, type StartDate } from './start-date'
import { readStored, stopStoring, writeStored } from './stored'

function storedStart(): StartDate {
  const stored = readStored<unknown>('games-from', null)
  return isStartDate(stored) ? stored : { on: false, year: new Date().getFullYear() - 1, month: 0 }
}

class Library {
  /** everything that is stored */
  all = $state.raw<Game[]>([])
  from = $state.raw<StartDate>(storedStart())
  /** games that count. Without a date nobody knows whether they are older. */
  games = $derived.by(() => {
    if (!this.from.on) return this.all
    const start = startOf(this.from)
    return this.all.filter((g) => g.playedAt === null || g.playedAt >= start)
  })
  loaded = $state(false)
  /** set when the browser refuses storage, for example in some private windows */
  storageFailed = $state(false)
  /** the games are those of a made-up player, and nothing is stored */
  example = $state(false)
  /** imports that are running. Until they are done the example has to wait, because it ends all storing. */
  importing = $state(0)
  /** one import at a time, so that none overwrites the result of another */
  #queue: Promise<unknown> = Promise.resolve()

  async load(): Promise<void> {
    try {
      this.all = mergeGames([], await loadGames()).games
    } catch {
      this.storageFailed = true
    }
    this.loaded = true
  }

  /** For visitors without games. What they try out in the example must not mix with their own games later. */
  async showExample(): Promise<boolean> {
    const { loadExample } = await import('../example/example')
    const games = await loadExample(Date.now())
    // An import that was started in the meantime is what the visitor wants
    if (this.importing || this.all.length) return false
    stopStoring()
    this.from = { ...this.from, on: false }
    this.all = games
    this.example = true
    return true
  }

  setFrom(from: StartDate): void {
    this.from = from
    writeStored('games-from', from)
  }

  add(incoming: Game[]): Promise<{ added: number; duplicates: number }> {
    const run = this.#queue.then(async () => {
      const { games, added, duplicates } = mergeGames(this.all, incoming)
      const ids = new Set(incoming.map((g) => g.id))
      this.all = games
      try {
        const improved = new Map((await putGames(games.filter((g) => ids.has(g.id)))).map((g) => [g.id, g]))
        if (improved.size) this.all = this.all.map((g) => improved.get(g.id) ?? g)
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
      const known = this.all.find((g) => g.id === id)
      if (!known || depthOf(known) >= depth) return
      const game = { ...known, evals, best, depth }
      this.all = this.all.map((g) => (g === known ? game : g))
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
      const ids = this.all.filter((g) => g.source === source).map((g) => g.id)
      this.all = this.all.filter((g) => g.source !== source)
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

/** A fresh start is the surest way to leave nothing behind */
export function leaveExample(): void {
  history.replaceState(null, '', location.pathname + location.search)
  location.reload()
}
