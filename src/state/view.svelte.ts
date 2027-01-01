// Which section is on the page. The address remembers it (#plan), so links, reload and "back" work as usual.

import { tick } from 'svelte'
import { library } from './library.svelte'
import { profile } from './profile.svelte'
import { puzzles } from './puzzles.svelte'

export const PANES = ['games', 'training', 'skills', 'style', 'level', 'plan', 'books'] as const
export type Pane = (typeof PANES)[number]
/** Headings inside a section that links lead to */
const INSIDE: Record<string, Pane> = { import: 'games', analysis: 'games', overview: 'games', openings: 'style' }

const paneOf = (target: string): Pane | null => INSIDE[target] ?? PANES.find((p) => p === target) ?? null

class View {
  /** A section or a heading inside of one, empty before anything was chosen */
  target = $state(typeof location === 'undefined' ? '' : location.hash.slice(1))
  /** Null while the games are loading */
  pane = $derived.by((): Pane | null => {
    if (!library.loaded) return null
    const wanted = paneOf(this.target) ?? (library.games.some((g) => g.evals) ? 'skills' : 'games')
    // Before the first evaluation nobody knows what there will be
    return library.games.length && (!profile.current || this.has(wanted)) ? wanted : 'games'
  })
  pending = $derived(library.games.length > 0 && !profile.current)

  /** Whether there is something to see */
  has(pane: Pane): boolean {
    if (pane === 'games') return true
    if (!library.games.length) return false
    if (pane === 'training') return puzzles.all.length > 0
    if (pane === 'skills') return !!profile.current && profile.current.games + profile.current.unrated > 0
    return pane !== 'style' || !!profile.current
  }

  /** Stays where it is, without an entry in the history */
  keep(target: string): void {
    this.target = target
    history.replaceState(null, '', `#${target}`)
  }

  go(target: string): void {
    if (location.hash !== `#${target}`) history.pushState(null, '', `#${target}`)
    void this.show(target)
  }

  async show(target: string): Promise<void> {
    this.target = target
    await tick()
    if (INSIDE[target]) document.getElementById(target)?.scrollIntoView({ block: 'start' })
    else scrollTo(0, 0)
    // Keyboard and screen reader go on from there as well
    const heading = document.getElementById(target)
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
  }
}

export const view = new View()
