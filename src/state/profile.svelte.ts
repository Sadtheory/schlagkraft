import { buildProfile, type Profile } from '../analysis/profile'
import { loadOpenings, type OpeningBook } from '../analysis/openings'
import { hasResults, restoreResults, resultsOf, signatureOf } from '../analysis/results'
import { observe } from '../analysis/skills'
import type { Game } from '../model/game'
import version from 'virtual:rules-version'
import { loadResults, putResults, type StoredResults } from './db'
import { readStored, writeStored } from './stored'

/** The page stays responsive if no step takes longer than 50 ms. Shorter steps lose time, because browsers wait 4 ms between them. */
const SLICE_MS = 40
/** While games are being analysed new results arrive all the time, but nobody can read that fast */
const PAUSE_MS = 1500
/** Results are stored in groups, so that little is lost when the page is closed early */
const BATCH = 100

/** Over-the-board and online games on their own */
export interface Split {
  board: Profile
  online: Profile
}

class ProfileState {
  current = $state.raw<Profile | null>(null)
  /** null unless there are analysed games of both kinds */
  split = $state.raw<Split | null>(null)
  /** over-the-board rating typed in by the user, for games without one */
  ownRating = $state<number | null>(readStored<number | null>('own-rating', null))
  /** only set when the calculation takes noticeably long */
  busy = $state(false)
  #latest = 0
  /** results by game, read from the browser once */
  #stored: Promise<Map<string, StoredResults>> | null = null
  #book: Promise<OpeningBook | null> | null = null
  /** when and with which rating `current` was computed */
  #built = { at: -Infinity, ownRating: null as number | null }

  /** Reads everything the evaluation needs. Called early, so that it happens while the games are still loading. */
  preload(): void {
    // Without the list, for example offline, everything else still works. The next evaluation tries again.
    this.#book ??= loadOpenings().catch(() => (this.#book = null))
    // Without storage everything is computed on every visit
    this.#stored ??= loadResults().then((list) => new Map(list.filter((r) => r.version === version).map((r) => [r.id, r])), () => new Map())
  }

  setOwnRating(rating: number | null): void {
    this.ownRating = rating
    writeStored('own-rating', rating)
  }

  /** Replaying hundreds of games takes seconds, so it is done in slices and the results are stored. */
  async update(games: Game[], ownRating: number | null): Promise<void> {
    const run = ++this.#latest
    const wait = this.#built.ownRating === ownRating ? this.#built.at + PAUSE_MS - performance.now() : 0
    if (wait > 0) {
      await new Promise((r) => setTimeout(r, wait))
      if (run !== this.#latest) return
    }
    const started = performance.now()
    const analysed = games.filter((g) => g.evals)
    if (analysed.length) this.preload()
    const [book, stored] = analysed.length ? await Promise.all([this.#book, this.#stored!]) : [null, new Map<string, StoredResults>()]
    if (run !== this.#latest) return
    const fresh: StoredResults[] = []
    const store = () => void (fresh.length && putResults(fresh.splice(0)).catch(() => {}))
    let sliceEnd = performance.now() + SLICE_MS
    for (const game of analysed) {
      if (!book) observe(game)
      else if (!hasResults(game)) {
        const signature = signatureOf(game)
        const known = stored.get(game.id)
        if (known?.signature === signature) restoreResults(game, known.results)
        else {
          const entry = { id: game.id, version, signature, results: resultsOf(game, book) }
          stored.set(game.id, entry)
          fresh.push(entry)
          if (fresh.length >= BATCH) store()
        }
      }
      if (performance.now() < sliceEnd) continue
      await new Promise((r) => setTimeout(r))
      if (run !== this.#latest) return store()
      sliceEnd = performance.now() + SLICE_MS
      if (performance.now() - started > 300) this.busy = true
    }
    store()
    this.busy = false
    const now = Date.now()
    this.current = buildProfile(games, now, ownRating, book)
    this.#built = { at: analysed.length ? performance.now() : -Infinity, ownRating }

    // With games of one kind only both parts would be the same work again for nothing
    if (!analysed.some((g) => g.source === 'otb') || analysed.every((g) => g.source === 'otb')) {
      this.split = null
      return
    }
    // One after the other, so that the page can draw in between
    const part = async (only: (game: Game) => boolean) => {
      await new Promise((r) => setTimeout(r))
      return run === this.#latest ? buildProfile(games, now, ownRating, book, only) : null
    }
    const board = await part((g) => g.source === 'otb')
    const online = await part((g) => g.source !== 'otb')
    if (run === this.#latest) this.split = board?.games && online?.games ? { board, online } : null
  }
}

export const profile = new ProfileState()
