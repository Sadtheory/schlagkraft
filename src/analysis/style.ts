// How somebody plays compared with others, in which games it works, and how the own openings do.

import type { Color, Game } from '../model/game'
import type { Setting } from './reference'
import { DEVIATION, openingChances, openingOf, typicalChances, type OpeningBook } from './openings'
import type { Skill, observe } from './skills'
import board from './style-board.json'
import values from './style-values.json'
import { TRAITS, traitsOf, type Trait } from './traits'

export interface TraitFit {
  /** linear model of a typical game: base + slope * (rating - 1500) / 100 + offsets */
  base: number
  slope: number
  classical: number
  blitz: number
  bullet: number
  white: number
  /** scatter between games */
  sd: number
  /** scatter between players, in units of `sd` */
  between: number
  /** by how much games above the typical value score better than those below, for anyone */
  gap: number
  /** a typical game over the board, computed by scripts/board.mjs */
  board?: { base: number; slope: number; white: number }
}

interface OpeningStyle {
  games: number
  /** mean of each trait compared with other games, in units of `sd`, pulled towards zero for few games */
  traits: Record<Trait, number>
}

const FITS = Object.fromEntries(TRAITS.map((trait) => [trait, { ...(values.traits as Record<Trait, TraitFit>)[trait], board: (board as Record<Trait, TraitFit['board']>)[trait] }])) as Record<Trait, TraitFit>
/** Ratings on the scale of Lichess that the models were made for */
const within = (rating: number, low: number, high: number) => (Math.max(low, Math.min(high, rating)) - 1500) / 100
const OPENINGS = values.openings as Record<Color, Record<string, OpeningStyle>>

/** Difference of one game to a typical one, in units of the scatter between games */
export function deviation(trait: Trait, value: number, rating: number, speed: Setting, color: Color, fit: TraitFit = FITS[trait]): number {
  if (speed === 'board' && fit.board) return (value - fit.board.base - fit.board.slope * within(rating, 1300, 2600) - (color === 'white' ? fit.board.white : 0)) / fit.sd
  const offset = speed === 'board' || speed === 'classical' || speed === 'correspondence' ? fit.classical : speed === 'blitz' ? fit.blitz : speed === 'bullet' ? fit.bullet : 0
  return (value - fit.base - fit.slope * within(rating, 800, 2200) - offset - (color === 'white' ? fit.white : 0)) / fit.sd
}

/** With fewer games almost everybody would look average */
export const MIN_GAMES = 100
/** In standard deviations between players. Two thirds of all players are within one. */
const MARKED = 0.5
const MIN_SIGMA = 2.5
/** Scatter of the score of a game around the expected one */
const SCORE_SD = 0.46
/** A smaller difference in points per game is of no use */
const MIN_GAIN = 0.05
/** Per side of the comparison */
const MIN_SIDE = 15
const LIMIT = 2.5

export interface TraitResult {
  trait: Trait
  /** -2.5 to 2.5, in standard deviations between players */
  position: number
  /** standard error of `position` */
  error: number
  /** clearly different from the average player */
  marked: boolean
  /** points per game that games with much of the trait bring more than games with little, null with too few games */
  gain: number | null
  /** the better side, null if it is not clear */
  better: 'high' | 'low' | null
}

export interface StyleResult {
  games: number
  traits: TraitResult[]
  /** the openings the player currently chooses */
  own: OwnOpening[]
  /** other openings for every moment where the own one does badly */
  changes: Change[]
}

export interface StyleRow {
  game: Game
  weight: number
  /** on the scale of Lichess */
  rating: number
  speed: Setting
  /** the measured skills of this game */
  seen?: ReturnType<typeof observe>
}

/** Points expected from the ratings of both players */
const expectedScore = (game: Game) => (game.myRating && game.opponentRating ? 1 / (1 + 10 ** ((game.opponentRating - game.myRating) / 400)) : null)

export function styleOf(rows: StyleRow[], book: OpeningBook | null): StyleResult | null {
  if (rows.length < MIN_GAMES) return null
  const traits = TRAITS.map((trait): TraitResult => {
    const fit = FITS[trait]
    const known = rows.flatMap((row) => {
      const value = traitsOf(row.game, book)[trait]
      return value === null ? [] : [{ ...row, z: deviation(trait, value, row.rating, row.speed, row.game.color), expected: expectedScore(row.game) }]
    })
    const total = known.reduce((s, r) => s + r.weight, 0)
    if (!total) return { trait, position: 0, error: Infinity, marked: false, gain: null, better: null }
    const mean = known.reduce((s, r) => s + r.weight * r.z, 0) / total
    const error = Math.sqrt(known.reduce((s, r) => s + r.weight ** 2, 0)) / total
    // Few games are pulled towards the average player
    const raw = (mean / fit.between) * (fit.between ** 2 / (fit.between ** 2 + error ** 2))
    const position = Math.max(-LIMIT, Math.min(LIMIT, raw))

    const side = (high: boolean) => {
      const list = known.filter((r) => r.expected !== null && r.z > 0 === high)
      const sum = list.reduce((s, r) => s + r.weight, 0)
      return { n: list.length, mean: list.reduce((s, r) => s + r.weight * (r.game.score - r.expected!), 0) / sum, variance: (SCORE_SD ** 2 * list.reduce((s, r) => s + r.weight ** 2, 0)) / sum ** 2 }
    }
    const [high, low] = [side(true), side(false)]
    const gain = high.n >= MIN_SIDE && low.n >= MIN_SIDE ? high.mean - low.mean - fit.gap : null
    const clear = gain !== null && Math.abs(gain) >= Math.max(MIN_GAIN, MIN_SIGMA * Math.sqrt(high.variance + low.variance))
    return {
      trait, position, error: error / fit.between,
      marked: Math.abs(position) >= MARKED && Math.abs(mean) >= MIN_SIGMA * error,
      gain, better: clear ? (gain > 0 ? 'high' : 'low') : null,
    }
  })
  const own = book ? ownOpenings(rows, book) : []
  return { games: rows.length, traits, own, changes: changesFor(own, traits) }
}

// ---------- Openings ----------

export const SLOTS = ['whiteFirst', 'whiteOpen', 'blackE4', 'blackD4'] as const
export type Slot = (typeof SLOTS)[number]

/** Sound openings by the moment of choice. The names are those of the list of Lichess, an entry may join several. */
export const CHOICES: Record<Slot, { color: Color; openings: Record<string, string[]> }> = {
  whiteFirst: {
    color: 'white',
    openings: {
      "Queen's Gambit": ["Queen's Gambit Declined", "Queen's Gambit Accepted", 'Slav Defense', 'Semi-Slav Defense', "Queen's Gambit"],
      "Queen's Pawn Game": ["Queen's Pawn Game", 'London System', 'Colle System'],
      'English Opening': ['English Opening'],
      'Zukertort Opening': ['Zukertort Opening', 'Réti Opening'],
      'Nimzo-Larsen Attack': ['Nimzo-Larsen Attack'],
      'Bird Opening': ['Bird Opening'],
    },
  },
  whiteOpen: {
    color: 'white',
    openings: {
      'Italian Game': ['Italian Game'], 'Ruy Lopez': ['Ruy Lopez'], 'Scotch Game': ['Scotch Game'], 'Four Knights Game': ['Four Knights Game'],
      'Vienna Game': ['Vienna Game', 'Vienna Gambit'], "Bishop's Opening": ["Bishop's Opening"], "King's Gambit": ["King's Gambit", "King's Gambit Accepted", "King's Gambit Declined"],
    },
  },
  blackE4: {
    color: 'black',
    openings: {
      'Sicilian Defense': ['Sicilian Defense'], 'French Defense': ['French Defense'], 'Caro-Kann Defense': ['Caro-Kann Defense'], 'Scandinavian Defense': ['Scandinavian Defense'],
      'Pirc Defense': ['Pirc Defense'], 'Modern Defense': ['Modern Defense'], 'Philidor Defense': ['Philidor Defense'], "Petrov's Defense": ["Petrov's Defense"], 'Alekhine Defense': ['Alekhine Defense'],
      '1. e4 e5 2. Nf3 Nc6': ['Italian Game', 'Ruy Lopez', 'Scotch Game', 'Four Knights Game', 'Three Knights Opening'],
    },
  },
  blackD4: {
    color: 'black',
    openings: {
      "Queen's Gambit Declined": ["Queen's Gambit Declined"], "Queen's Gambit Accepted": ["Queen's Gambit Accepted"], 'Slav Defense': ['Slav Defense', 'Semi-Slav Defense'],
      "King's Indian Defense": ["King's Indian Defense"], 'Nimzo-Indian Defense': ['Nimzo-Indian Defense'], "Queen's Indian Defense": ["Queen's Indian Defense"],
      'Grünfeld Defense': ['Grünfeld Defense'], 'Dutch Defense': ['Dutch Defense'], 'Benoni Defense': ['Benoni Defense'],
    },
  },
}

function slotOf({ color, moves }: Game): Slot | null {
  if (color === 'white') return moves[0] !== 'e4' ? 'whiteFirst' : moves[1] === 'e5' ? 'whiteOpen' : null
  return moves[0] === 'e4' ? 'blackE4' : moves[0] === 'd4' ? 'blackD4' : null
}

const YEAR_MS = 365.25 * 86_400_000
/** Fewer recent games are rather an experiment */
const MIN_RECENT = 3

/** With fewer games with known ratings nothing is said about an opening */
const MIN_OPENING_GAMES = 20
/** Smaller differences of the winning chances after the opening are of no use, in percentage points */
const MIN_CHANCES = 5

/** A difference of so many points per game is mentioned, even if it may be chance */
const NOTABLE = 0.1

/** good and bad are only used if it can hardly be chance, unclear stands for a large difference that may be */
export type OpeningVerdict = 'good' | 'even' | 'unclear' | 'bad' | 'unknown'

/** An opening the player currently chooses */
export interface OwnOpening {
  slot: Slot
  name: string
  /** in the last twelve months before the latest game */
  recent: number
  games: number
  /** share of the points won and the share expected from both ratings, null without ratings */
  score: number | null
  expected: number | null
  /** winning chances after ten moves compared with others in the same opening, in percentage points */
  chances: number | null
  verdict: OpeningVerdict
}

type OwnRows = OwnOpening & { rows: StyleRow[] }

/** Weighted mean and its standard error, if single values scatter by `sd` */
function meanOf(values: { weight: number; value: number }[], sd: number): { mean: number; error: number } | null {
  const total = values.reduce((s, v) => s + v.weight, 0)
  if (!total) return null
  return { mean: values.reduce((s, v) => s + v.weight * v.value, 0) / total, error: (sd * Math.sqrt(values.reduce((s, v) => s + v.weight ** 2, 0))) / total }
}

/** 1 if clearly better than expected, -1 if clearly worse, else 0 */
const signOf = (m: { mean: number; error: number } | null, least: number) => (m && Math.abs(m.mean) >= Math.max(least, MIN_SIGMA * m.error) ? Math.sign(m.mean) : 0)

function judge(own: Pick<OwnOpening, 'slot' | 'name' | 'recent'>, rows: StyleRow[], book: OpeningBook): OwnRows {
  const rated = rows.flatMap(({ game, weight }) => {
    const expected = expectedScore(game)
    return expected === null ? [] : [{ weight, score: game.score, expected }]
  })
  const points = meanOf(rated.map((r) => ({ weight: r.weight, value: r.score - r.expected })), SCORE_SD)
  const chances = meanOf(
    rows.flatMap(({ game, weight }) => {
      const reached = openingChances(game)
      return reached === null ? [] : [{ weight, value: reached - typicalChances(openingOf(game, book) ?? '', game.color) }]
    }),
    DEVIATION,
  )
  const sum = signOf(points, MIN_GAIN) + signOf(chances, MIN_CHANCES)
  return {
    ...own, rows, games: rows.length,
    score: meanOf(rated.map((r) => ({ weight: r.weight, value: r.score })), 0)?.mean ?? null,
    expected: meanOf(rated.map((r) => ({ weight: r.weight, value: r.expected })), 0)?.mean ?? null,
    chances: chances?.mean ?? null,
    verdict: rated.length < MIN_OPENING_GAMES ? 'unknown' : sum > 0 ? 'good' : sum < 0 ? 'bad' : Math.abs(points!.mean) >= NOTABLE ? 'unclear' : 'even',
  }
}

/** What the player chooses at the moment, the most frequent first */
function currentOpenings(rows: StyleRow[], book: OpeningBook): OwnRows[] {
  const latest = rows.reduce((max, { game }) => Math.max(max, game.playedAt ?? -Infinity), -Infinity)
  const found = new Map<string, { slot: Slot; name: string; recent: number; rows: StyleRow[] }>()
  for (const row of rows) {
    const { game } = row
    const slot = slotOf(game)
    const opening = openingOf(game, book)
    if (!slot || !opening) continue
    // Under the name of the list, if it is on it
    const listed = Object.entries(CHOICES[slot].openings).find(([, members]) => members.includes(opening))?.[0]
    // Other defences are the choice of Black
    if (!listed && game.color === 'white' && opening.includes('Defense')) continue
    const name = listed ?? opening
    const key = `${slot}|${name}`
    const own = found.get(key) ?? { slot, name, recent: 0, rows: [] }
    own.rows.push(row)
    if (game.playedAt !== null && game.playedAt > latest - YEAR_MS) own.recent++
    found.set(key, own)
  }
  return [...found.values()]
    .filter((o) => o.recent >= MIN_RECENT)
    .map(({ rows: own, ...o }) => judge(o, own, book))
    .sort((a, b) => b.recent - a.recent || b.games - a.games)
}

export const ownOpenings = (rows: StyleRow[], book: OpeningBook): OwnOpening[] => currentOpenings(rows, book).map(({ rows: _, ...own }) => own)

/** An own opening in which a weakness shows up especially often */
export interface Practice {
  slot: Slot
  name: string
  games: number
  cases: number
  /** ids of its games */
  ids: ReadonlySet<string>
}

/** Fewer cases are no reason to look at an opening */
const MIN_CASES = 5

/** Where to work on a weakness: the current opening with the most cases per game, null if there are too few */
export function practiceFor(rows: StyleRow[], book: OpeningBook, skill: Skill): Practice | null {
  const list = currentOpenings(rows, book)
    .map(({ slot, name, rows: own }) => ({ slot, name, games: own.length, cases: own.reduce((n, r) => n + (r.seen?.[skill].events.length ?? 0), 0), ids: new Set(own.map((r) => r.game.id)) }))
    .filter((o) => o.cases >= MIN_CASES)
  return list.length ? list.reduce((a, b) => (b.cases / b.games > a.cases / a.games ? b : a)) : null
}

/** Other openings for an own one that does badly */
export interface Change {
  slot: Slot
  name: string
  instead: { name: string; because: { trait: Trait; high: boolean }[] }[]
}

/** Mean of a trait has to be this far from zero to be named as a reason, in units of the scatter between games */
const REASON_FROM = 0.1
const INSTEAD = 3

/** Only the results decide, not what the player likes. Without clear results the most common openings come first. */
export function changesFor(own: OwnOpening[], traits: TraitResult[]): Change[] {
  const wishes = traits.flatMap(({ trait, better }) => (better ? [{ trait, wish: better === 'high' ? 1 : -1 }] : []))
  return own
    .filter((o) => o.verdict === 'bad')
    .map(({ slot, name }) => {
      const { color, openings } = CHOICES[slot]
      const bad = new Set(own.filter((o) => o.slot === slot && o.verdict === 'bad').map((o) => o.name))
      const instead = Object.keys(openings)
        .filter((n) => OPENINGS[color][n] && !bad.has(n))
        .map((n) => {
          const { games, traits: leadsTo } = OPENINGS[color][n]
          const fit = wishes.reduce((s, w) => s + w.wish * leadsTo[w.trait], 0)
          return { name: n, games, fit, because: wishes.filter((w) => w.wish * leadsTo[w.trait] >= REASON_FROM).map((w) => ({ trait: w.trait, high: w.wish > 0 })) }
        })
        .sort((a, b) => b.fit - a.fit || b.games - a.games)
        .slice(0, INSTEAD)
        .map((o) => ({ name: o.name, because: o.because }))
      return { slot, name, instead }
    })
}
