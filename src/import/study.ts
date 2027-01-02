// Tournament games kept in a Lichess study. Private ones need a permission, see lichess-login.ts.

import { ImportError, request } from './http'
import { isUndated, parsePgn, pgnDate, type RawGame } from './pgn'
import { MIN_PLIES, type Color } from '../model/game'

/**
 * The studies in a pasted text, one or several links. The address bar always shows a single chapter,
 * but the whole study is meant, so the chapter is ignored.
 */
export function studyIds(text: string): string[] {
  const links = [...text.matchAll(/lichess\.org\/study\/(?:embed\/)?([A-Za-z0-9]{8})(?![A-Za-z0-9])/g)].map((m) => m[1])
  if (!links.length && /^[A-Za-z0-9]{8}$/.test(text.trim())) return [text.trim()]
  return [...new Set(links)]
}

/** Lichess sends about ten chapters per second */
export async function fetchStudy(id: string, signal?: AbortSignal, token?: string): Promise<RawGame[]> {
  const response = await request(`https://lichess.org/api/study/${id}.pgn?comments=false&variations=false&clocks=true`, { signal, ...(token && { headers: { Authorization: `Bearer ${token}` } }) })
  let text: string
  try {
    text = await response.text()
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ImportError('network')
  }
  return parsePgn(text)
}

/** What the player adds to a chapter that says too little */
export interface Answer {
  /** 'skip' if they do not know any more, then the game does not count */
  me?: Color | 'skip'
  result?: '1-0' | '0-1' | '1/2-1/2'
  /** 1 to 12, may stay open */
  month?: number
  year?: number
}
export type Answers = Record<string, Answer>

/** For backups, which can hold anything */
export function isAnswers(value: unknown): value is Answers {
  const within = (n: unknown, from: number, to: number) => n === undefined || (Number.isInteger(n) && (n as number) >= from && (n as number) <= to)
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every((a: Answer | null) =>
    !!a && typeof a === 'object' && [undefined, 'white', 'black', 'skip'].includes(a.me) && [undefined, '1-0', '0-1', '1/2-1/2'].includes(a.result) && within(a.month, 1, 12) && within(a.year, 1800, 3000))
}

export interface Question {
  /** link to the chapter, also the key of its answer */
  key: string
  title: string
  moves: string[]
  color: boolean
  result: boolean
  date: boolean
}

export const isSide = (me: Answer['me']): me is Color => me === 'white' || me === 'black'
const isNamed = (name: string | undefined) => !!name && !/^[?\s]*$/.test(name)

/** Chapters that can only count with the help of the player. `names` are the names chosen as their own. */
export function questionsOf(games: RawGame[], names: ReadonlySet<string>, answers: Answers): Question[] {
  return games.flatMap((game) => {
    const { tags, moves, result } = game
    const key = tags.ChapterURL
    // Positions to study and empty chapters are no games
    if (!key || tags.FEN || moves.length < MIN_PLIES) return []
    const known = names.has(tags.White) || names.has(tags.Black)
    const color = !known && !(isNamed(tags.White) && isNamed(tags.Black))
    const mine = known || (color && isSide(answers[key]?.me))
    const question = { key, title: tags.ChapterName || tags.Event || '?', moves, color, result: mine && result === '*', date: mine && isUndated(game) }
    return question.color || question.result || question.date ? [question] : []
  })
}

/** The date of a chapter. What it does not say itself comes from the date for all. */
export function dateOfAnswer(answer: Answer, all: Pick<Answer, 'month' | 'year'>): Pick<Answer, 'month' | 'year'> {
  return answer.year ? { month: answer.month, year: answer.year } : { month: answer.month ?? all.month, year: all.year }
}

/** Adds the answers of a backup. Those given here count, a backup can be older. */
export function mergeAnswers(own: Answers, other: Answers): Answers {
  const merged = { ...other, ...own }
  for (const key of Object.keys(own)) if (other[key]) merged[key] = { ...other[key], ...own[key], ...dateOfAnswer(own[key], other[key]) }
  return merged
}

/** Fills the answers in. A date for all is used where a chapter has none of its own. */
export function withAnswers(games: RawGame[], names: ReadonlySet<string>, answers: Answers, all: Pick<Answer, 'month' | 'year'> = {}): RawGame[] {
  const questions = new Map(questionsOf(games, names, answers).map((q) => [q.key, q]))
  return games.map((game) => {
    const question = questions.get(game.tags.ChapterURL)
    if (!question) return game
    const answer = answers[question.key] ?? {}
    const { year, month } = dateOfAnswer(answer, all)
    const guess = question.date && year ? pgnDate(`${year}.${month ? String(month).padStart(2, '0') : '??'}.??`) : null
    return {
      ...game,
      ...(question.color && isSide(answer.me) && { me: answer.me }),
      ...(question.result && answer.result && { result: answer.result }),
      // The day on which the chapter was made is the latest possible
      ...(guess !== null && { assumedDate: Math.min(guess, game.assumedDate ?? Infinity) }),
    }
  })
}
