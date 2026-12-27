import { hasBook, isOwnBook, mergeBooks, type OwnBook } from '../plan/reading'
import { readStored, writeStored } from './stored'

function stored(): OwnBook[] {
  const list = readStored<unknown>('books', [])
  return Array.isArray(list) ? list.filter(isOwnBook) : []
}

/** The books of the user */
class Books {
  all = $state.raw<OwnBook[]>(stored())

  #set(list: OwnBook[]): void {
    this.all = list
    writeStored('books', list)
  }

  has(title: string): boolean {
    return hasBook(this.all, title)
  }

  add(books: OwnBook[]): void {
    this.#set(mergeBooks(this.all, books))
  }

  change(title: string, change: Partial<Omit<OwnBook, 'title'>>): void {
    this.#set(this.all.map((b) => (b.title === title ? { ...b, ...change } : b)))
  }

  remove(title: string): void {
    this.#set(this.all.filter((b) => b.title !== title))
  }
}

export const books = new Books()
