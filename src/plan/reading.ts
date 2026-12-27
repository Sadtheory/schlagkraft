// The books somebody owns, and which of them belong to which part of the week.

import type { Topic } from './material'

export interface OwnBook {
  /** as in `MATERIAL`, or typed in. No title comes twice. */
  title: string
  topic: Topic
  /** page the reader has reached, 0 before the start */
  page: number
  /** null if unknown */
  pages: number | null
  /** whether the weekly plan uses it */
  planned: boolean
}

export const TOPICS: Topic[] = ['tactics', 'strategy', 'trades', 'endgame', 'openings', 'practice']
export const MAX_PAGE = 5000
export const MAX_TITLE = 150
const MAX_BOOKS = 200

const isPage = (n: unknown, min: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= MAX_PAGE

/** Stored lists and backups can come from anywhere */
export function isOwnBook(b: unknown): b is OwnBook {
  if (typeof b !== 'object' || b === null) return false
  const { title, topic, page, pages, planned } = b as Record<string, unknown>
  return typeof title === 'string' && title.trim() !== '' && title.length <= MAX_TITLE && TOPICS.includes(topic as Topic) && isPage(page, 0) && (pages === null || (isPage(pages, 1) && page <= pages)) && typeof planned === 'boolean'
}

const key = (title: string) => title.trim().toLowerCase()
export const hasBook = (books: OwnBook[], title: string) => books.some((b) => key(b.title) === key(title))

/** Adds what is new. Of a known book the later page counts. */
export function mergeBooks(known: OwnBook[], incoming: OwnBook[]): OwnBook[] {
  const merged = known.map((b) => {
    const other = incoming.find((o) => key(o.title) === key(b.title))
    return other && other.page > b.page ? { ...b, page: other.page, pages: other.pages ?? (b.pages !== null && b.pages >= other.page ? b.pages : null) } : b
  })
  for (const b of incoming) if (!hasBook(merged, b.title)) merged.push(b)
  return merged.slice(0, MAX_BOOKS)
}

export const isFinished = (b: OwnBook) => b.pages !== null && b.page >= b.pages
/** Books the plan can use now */
export const readingOf = (books: OwnBook[], topics: Topic[]) => books.filter((b) => b.planned && !isFinished(b) && topics.includes(b.topic))
