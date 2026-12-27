import { untrack } from 'svelte'
import { tacticsCache } from '../analysis/tactics'
import { puzzlesOf } from '../training/puzzles'
import { library } from './library.svelte'
import { profile } from './profile.svelte'

class PuzzleList {
  /** Changes after each evaluation, because then the mistakes of all games are known and nothing has to be replayed */
  all = $derived(profile.current ? untrack(() => puzzlesOf(library.games.filter((g) => tacticsCache.has(g)))) : [])
}

export const puzzles = new PuzzleList()
