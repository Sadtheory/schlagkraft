// Looks for new games when the page is opened, for the accounts that were imported before.

import { fetchChesscom } from '../import/chesscom'
import type { FetchOptions } from '../import/http'
import { fetchLichess, fetchSlowLichess } from '../import/lichess'
import type { Game } from '../model/game'
import { analysis } from './analysis.svelte'
import { library } from './library.svelte'
import { readStored, writeStored } from './stored'

export type Site = 'lichess' | 'chesscom'

const SITES: Record<Site, (username: string, options: FetchOptions) => Promise<Game[]>> = { lichess: fetchLichess, chesscom: fetchChesscom }
/** Reloading the page several times should not ask again each time */
const PAUSE_MS = 15 * 60_000
/** Games are dated by their start or end, so the last day is asked again. Known games are no problem. */
const OVERLAP_MS = 86_400_000
const MAX_GAMES = 1000
/** Set while correspondence games could not be loaded: the time from which on they are missing */
const SLOW_FROM = 'slow-from-lichess'

/** Remembers when an account was last asked */
export const markFetched = (site: Site) => writeStored(`fetched-${site}`, Date.now())

class Updates {
  enabled = $state(readStored('auto-update', true))
  /** new games by site, only those with any */
  added = $state.raw<Partial<Record<Site, number>>>({})
  failed = $state.raw<Site[]>([])

  setEnabled(on: boolean): void {
    this.enabled = on
    writeStored('auto-update', on)
  }

  async run(): Promise<void> {
    if (!this.enabled || !navigator.onLine) return
    await Promise.all((Object.keys(SITES) as Site[]).map((site) => this.#update(site)))
  }

  async #update(site: Site): Promise<void> {
    const username = readStored(`user-${site}`, '')
    // Somebody who removed the games does not want them back
    const newest = Math.max(...library.all.filter((g) => g.source === site).map((g) => g.playedAt ?? -Infinity))
    if (!username || newest === -Infinity || Date.now() - readStored(`fetched-${site}`, 0) < PAUSE_MS) return
    try {
      const since = newest - OVERLAP_MS
      const games = await SITES[site](username, { max: MAX_GAMES, since })
      markFetched(site)
      if (site === 'lichess') games.push(...(await this.#slow(username, since)))
      // Only somebody who had everything analysed wants the new ones analysed at once
      const complete = library.games.every((g) => g.evals)
      const { added } = await library.add(games)
      if (!added) return
      this.added = { ...this.added, [site]: added }
      if (complete) analysis.start()
    } catch {
      this.failed = [...this.failed, site]
    }
  }

  /** Without them the other games still count. Then the next time starts where this one should have, because the newest game has moved on. */
  async #slow(username: string, since: number): Promise<Game[]> {
    const from = Math.min(since, readStored<number | null>(SLOW_FROM, null) ?? since)
    try {
      const games = await fetchSlowLichess(username, { max: MAX_GAMES, since: from })
      writeStored(SLOW_FROM, null)
      return games
    } catch {
      writeStored(SLOW_FROM, from)
      return []
    }
  }
}

export const updates = new Updates()
