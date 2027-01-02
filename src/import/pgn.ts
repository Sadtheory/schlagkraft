// PGN reader for files from ChessBase, tournament sites, Lichess and Chess.com.
// Only the main line is kept. Comments, variations and NAGs are skipped, clock times are read.

import { Chess } from 'chess.js'
import { isGameLink, MIN_PLIES, type Color, type Game, type Source, type Speed, type TimeControl } from '../model/game'

export interface RawGame {
  tags: Record<string, string>
  moves: string[]
  clocks: (number | null)[]
  result: string
  /** taken from the games around it, if the game has no date itself */
  assumedDate?: number
  /** the assumed date is only the latest possible one */
  latest?: boolean
  /** the colour of the player, if the names do not tell */
  me?: Color
  /** known without a TimeControl tag */
  speed?: Speed
}

/** Marks the place where the moves of a game cannot be read any further. No move looks like this. */
export const UNREADABLE = '?'

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*'])

/** ChessBase often writes Windows-1252 instead of UTF-8 */
export function decodePgn(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function clockSeconds(comment: string): number | null {
  const m = comment.match(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}

/** Quotes inside of a value should have a backslash, but some programs forget it. Then the value ends at the quote before the bracket. */
function tagAt(text: string, at: number): RegExpExecArray | null {
  for (const tag of [/\[\s*(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]/y, /\[\s*(\w+)\s+"((?:\\.|[^\\\r\n])*?)"[ \t]*\]/y]) {
    tag.lastIndex = at
    const m = tag.exec(text)
    if (m) return m
  }
  return null
}

/** Splits a PGN file into games. Moves are not checked here, see `normaliseMoves`. */
export function parsePgn(text: string): RawGame[] {
  const games: RawGame[] = []
  // The cast keeps TypeScript from narrowing to null, the closures below assign it
  let current = null as RawGame | null
  let depth = 0
  let i = 0

  const game = () => (current ??= { tags: {}, moves: [], clocks: [], result: '' })
  const finish = () => {
    if (current && (current.moves.length || Object.keys(current.tags).length)) {
      current.result ||= current.tags.Result ?? '*'
      games.push(current)
    }
    current = null
    depth = 0
  }

  while (i < text.length) {
    const c = text[i]
    const lineStart = i === 0 || text[i - 1] === '\n'
    if (/\s|\uFEFF/.test(c)) {
      i++
    } else if (c === '{') {
      const end = text.indexOf('}', i)
      const comment = text.slice(i + 1, end < 0 ? undefined : end)
      if (depth === 0 && current && current.moves.length) {
        const seconds = clockSeconds(comment)
        if (seconds !== null) current.clocks[current.moves.length - 1] = seconds
      }
      i = end < 0 ? text.length : end + 1
    } else if (c === ';' || (c === '%' && lineStart)) {
      const end = text.indexOf('\n', i)
      i = end < 0 ? text.length : end + 1
    } else if (c === '[' && (depth === 0 || lineStart)) {
      const m = tagAt(text, i)
      if (!m) {
        i++
        continue
      }
      // Tags after moves belong to the next game, even if the result is missing
      if (current && current.moves.length) finish()
      game().tags[m[1]] = m[2].replace(/\\(.)/g, '$1')
      i += m[0].length
    } else if (c === '(') {
      depth++
      i++
    } else if (c === ')') {
      depth = Math.max(0, depth - 1)
      i++
    } else {
      const token = /[^\s{}()[\];]+/y
      token.lastIndex = i
      const m = token.exec(text)
      if (!m) {
        i++
        continue
      }
      i = token.lastIndex
      if (depth > 0) continue
      if (RESULTS.has(m[0])) {
        game().result = m[0]
        finish()
        continue
      }
      // "12.", "12..." and a bare "12" are move numbers, "0-0" is a move
      const san = m[0].replace(/^\d+$/, '').replace(/^\d*\.+/, '')
      if (!san || san.startsWith('$') || /^[!?]+$/.test(san) || san === 'e.p.') continue
      game().moves.push(san)
      game().clocks.push(null)
    }
  }
  finish()
  return games
}

/** Replays the moves and returns them in standard SAN, or null if one of them is illegal */
export function normaliseMoves(moves: string[]): string[] | null {
  const chess = new Chess()
  try {
    // Old files write castling with zeros
    return moves.map((m) => chess.move(m.replace(/0-0-0/, 'O-O-O').replace(/0-0/, 'O-O').replace(/[!?]+$/, '')).san)
  } catch {
    return null
  }
}

/** Reads "2024.03.17", also partial dates such as "2024.03.??" or "2024.??.??" (middle of the period) */
export function pgnDate(value: string | undefined): number | null {
  const m = value?.match(/^(\d{4})[.\-/](\d{2}|\?\?)[.\-/](\d{2}|\?\?)/)
  if (!m || Number(m[1]) < 1800) return null
  if (m[2] === '??') return Date.UTC(Number(m[1]), 6, 1)
  const month = Number(m[2])
  const day = m[3] === '??' ? 15 : Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return Date.UTC(Number(m[1]), month - 1, day, 12)
}

const dateOf = (tags: Record<string, string>) => pgnDate(tags.UTCDate || tags.Date) ?? pgnDate(tags.EventDate)

/** Below this share of neighbours in the same order a file is not sorted by date */
const SORTED_FROM = 0.9

/**
 * Collections and studies are mostly sorted by date. There a game without a date was played between its
 * neighbours. At the ends of the file it gets the date of the only one. Call it once for each file.
 */
export function assumeDates(file: RawGame[]): RawGame[] {
  const created = file.map((g) => createdAt(g.tags))
  const games = betweenNeighbours(file.map((g, i) => (created[i] === null ? g : { ...g, tags: { ...g.tags, Date: '', UTCDate: '' } })))
  // Nobody enters a game before it was played
  return games.map((g, i) => (created[i] === null ? g : { ...g, assumedDate: Math.min(g.assumedDate ?? Infinity, created[i]), latest: g.assumedDate === undefined }))
}

/** Neither the game nor the games around it say when it was played */
export const isUndated = (game: RawGame) => dateOf(game.tags) === null && (game.assumedDate === undefined || !!game.latest)

/** For a chapter without a date Lichess writes the day on which the chapter was made, as `Date` and as `UTCDate` */
function createdAt(tags: Record<string, string>): number | null {
  if (!tags.ChapterURL || !tags.UTCDate || tags.UTCDate !== tags.Date || sourceOf(tags) !== 'otb') return null
  return pgnDate(tags.UTCDate)
}

function betweenNeighbours(games: RawGame[]): RawGame[] {
  const dates = games.map((g) => dateOf(g.tags))
  const known = dates.filter((d) => d !== null)
  const steps = known.slice(1).map((d, i) => d - known[i]).filter((step) => step !== 0)
  const forward = steps.filter((step) => step > 0).length
  if (known.length < 2 || Math.max(forward, steps.length - forward) < SORTED_FROM * steps.length) return games
  return games.map((game, i) => {
    if (dates[i] !== null) return game
    const before = dates.slice(0, i).reverse().find((d) => d !== null)
    const after = dates.slice(i + 1).find((d) => d !== null)
    return { ...game, assumedDate: ((before ?? after)! + (after ?? before)!) / 2 }
  })
}

/** Speed from a TimeControl tag such as "5400+30" or "40/7200:3600", using Lichess' limits */
export function speedOf(timeControl: string | undefined): Speed {
  const m = timeControl?.match(/^(?:\d+\/)?(\d+)(?:\+(\d+))?/)
  if (!m) return 'unknown'
  if (/^1\/\d{5,}$/.test(timeControl!)) return 'correspondence'
  const estimate = Number(m[1]) + 40 * Number(m[2] ?? 0)
  if (estimate < 180) return 'bullet'
  if (estimate < 480) return 'blitz'
  if (estimate < 1500) return 'rapid'
  return 'classical'
}

/** Starting time and increment from a TimeControl tag. Later stages such as the hour after move 40 are left out. */
export function controlOf(timeControl: string | undefined): TimeControl | undefined {
  const m = timeControl?.match(/^(?:\d+\/)?(\d+)(?:\+(\d+))?(?::|$)/)
  if (!m || /^1\/\d{5,}$/.test(timeControl!) || !Number(m[1])) return undefined
  return { base: Number(m[1]), increment: Number(m[2] ?? 0) }
}

/** Online games exported as PGN must not get the higher weight of over-the-board games */
export function sourceOf(tags: Record<string, string>): Source {
  const origin = `${tags.Site ?? ''} ${tags.Link ?? ''} ${tags.Event ?? ''}`.toLowerCase()
  // Broadcasts and studies on Lichess hold over-the-board games
  if (/lichess\.org\/(broadcast|study)/.test(origin)) return 'otb'
  if (origin.includes('lichess.org')) return 'lichess'
  if (origin.includes('chess.com')) return 'chesscom'
  return 'otb'
}

/** All player names in a file, the most frequent first. That is usually the user. */
export function playerNames(games: RawGame[]): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const g of games) {
    for (const name of [g.tags.White, g.tags.Black]) {
      if (name && name !== '?') counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

function hash(text: string): string {
  let h = 0xcbf29ce484222325n
  for (const byte of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(byte)) * 0x100000001b3n)
  return h.toString(36)
}

function rating(value: string | undefined): number | undefined {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export type SkipReason = 'notPlayer' | 'noResult' | 'variant' | 'tooShort' | 'illegal'

/** Turns raw PGN games into games of the chosen player. `names` may hold several spellings. */
export function gamesFromPgn(raw: RawGame[], names: ReadonlySet<string>): { games: Game[]; skipped: Partial<Record<SkipReason, number>> } {
  const games: Game[] = []
  const skipped: Partial<Record<SkipReason, number>> = {}
  const skip = (reason: SkipReason) => (skipped[reason] = (skipped[reason] ?? 0) + 1)

  for (const game of raw) {
    const { tags, clocks, result, assumedDate } = game
    const isWhite = game.me ? game.me === 'white' : names.has(tags.White)
    if (!game.me && isWhite === names.has(tags.Black)) {
      skip('notPlayer')
      continue
    }
    if (result === '*' || !RESULTS.has(result)) {
      skip('noResult')
      continue
    }
    if (tags.FEN || (tags.Variant && !/^(standard|chess|normal)$/i.test(tags.Variant))) {
      skip('variant')
      continue
    }
    // Read late, because games from a database decode their moves only when asked
    const { moves } = game
    if (moves.length < MIN_PLIES && !moves.includes(UNREADABLE)) {
      skip('tooShort')
      continue
    }
    const san = normaliseMoves(moves)
    if (!san) {
      skip('illegal')
      continue
    }
    const color: Color = isWhite ? 'white' : 'black'
    const source = sourceOf(tags)
    const url = [tags.Link, tags.Site, tags.ChapterURL].find(isGameLink)
    const date = tags.UTCDate || tags.Date
    games.push({
      // Without names only the chapter tells two short games with the same moves apart
      id: pgnId(source, url) ?? `pgn:${hash([...(game.me ? [tags.ChapterURL] : [tags.White, tags.Black, date, tags.Round]), san.join(' ')].join('|'))}`,
      source,
      playedAt: dateOf(tags) ?? assumedDate ?? null,
      color,
      opponent: (isWhite ? tags.Black : tags.White) || '?',
      score: result === '1/2-1/2' ? 0.5 : (result === '1-0') === isWhite ? 1 : 0,
      speed: game.speed ?? speedOf(tags.TimeControl),
      myRating: rating(isWhite ? tags.WhiteElo : tags.BlackElo),
      opponentRating: rating(isWhite ? tags.BlackElo : tags.WhiteElo),
      opening: tags.Opening && tags.Opening !== '?' ? tags.Opening : undefined,
      moves: san,
      clocks: clocks.some((s) => s !== null) ? clocks : undefined,
      control: controlOf(tags.TimeControl),
      url,
    })
  }
  return { games, skipped }
}

/** Two games of this length with the same moves are the same game */
const COPY_FROM = 40

/** Leaves out games that are known from elsewhere, such as a study with games that were also loaded as a file */
export function withoutCopies(games: Game[], known: Game[]): Game[] {
  const key = (g: Game) => `${g.color} ${g.moves.join(' ')}`
  const ids = new Map(known.filter((g) => g.moves.length >= COPY_FROM).map((g) => [key(g), g.id]))
  return games.filter((g) => (ids.get(key(g)) ?? g.id) === g.id)
}

/** Same id as the direct import, so a game never counts twice */
function pgnId(source: Source, url: string | undefined): string | null {
  if (source === 'lichess') {
    const m = url?.match(/lichess\.org\/([A-Za-z0-9]{8})/)
    return m ? `lichess:${m[1]}` : null
  }
  if (source === 'chesscom' && url) return `chesscom:${url.split('/').pop()}`
  return null
}
