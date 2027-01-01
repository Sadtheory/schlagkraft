// Games and what was computed from them stay in this browser, in IndexedDB.

import type { GameResults } from '../analysis/results'
import type { Game } from '../model/game'
import type { Progress } from '../training/puzzles'
import { isReadOnly } from './stored'

const GAMES = 'games'
const RESULTS = 'results'
const TRAINING = 'training'

export interface StoredResults {
  /** of the game */
  id: string
  /** of the rules that were used */
  version: string
  signature: string
  results: GameResults
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // The first name of this project. Another one would lose the stored games.
    const request = indexedDB.open('schachplan', 3)
    request.onupgradeneeded = () => {
      for (const store of [GAMES, RESULTS, TRAINING]) if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact<T>(name: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  if (mode === 'readwrite' && isReadOnly()) return undefined as T
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(name, mode)
      const request = run(tx.objectStore(name))
      tx.oncomplete = () => resolve(request?.result as T)
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export function loadGames(): Promise<Game[]> {
  return transact<Game[]>(GAMES, 'readonly', (store) => store.getAll())
}

export function putGames(games: Game[]): Promise<void> {
  return transact<void>(GAMES, 'readwrite', (store) => games.forEach((g) => store.put(g)))
}

/** Stores a changed game, unless it was removed in the meantime, for example in another tab */
export function updateGame(game: Game): Promise<void> {
  return transact<void>(GAMES, 'readwrite', (store) => {
    const known = store.getKey(game.id)
    known.onsuccess = () => {
      if (known.result !== undefined) store.put(game)
    }
  })
}

export async function deleteGames(ids: string[]): Promise<void> {
  for (const name of [GAMES, RESULTS]) await transact<void>(name, 'readwrite', (store) => ids.forEach((id) => store.delete(id)))
}

export function loadResults(): Promise<StoredResults[]> {
  return transact<StoredResults[]>(RESULTS, 'readonly', (store) => store.getAll())
}

export function putResults(results: StoredResults[]): Promise<void> {
  return transact<void>(RESULTS, 'readwrite', (store) => results.forEach((r) => store.put(r)))
}

export function loadProgress(): Promise<Progress[]> {
  return transact<Progress[]>(TRAINING, 'readonly', (store) => store.getAll())
}

export function putProgress(progress: Progress): Promise<void> {
  return transact<void>(TRAINING, 'readwrite', (store) => void store.put(progress))
}
