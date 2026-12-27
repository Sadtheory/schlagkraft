// The type of player: how somebody plays compared with others, where it works, and which openings fit.

import type { Color, Game, Speed } from '../model/game'
import { openingOf, type OpeningBook } from './openings'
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
}

interface OpeningStyle {
  games: number
  /** mean of each trait compared with other games, in units of `sd`, pulled towards zero for few games */
  traits: Record<Trait, number>
}

const FITS = values.traits as Record<Trait, TraitFit>
const OPENINGS = values.openings as Record<Color, Record<string, OpeningStyle>>

/** Difference of one game to a typical one, in units of the scatter between games */
export function deviation(trait: Trait, value: number, rating: number, speed: Speed, color: Color, fit: TraitFit = FITS[trait]): number {
  const offset = speed === 'classical' || speed === 'correspondence' ? fit.classical : speed === 'blitz' ? fit.blitz : speed === 'bullet' ? fit.bullet : 0
  const r = Math.max(800, Math.min(2200, rating))
  return (value - fit.base - (fit.slope * (r - 1500)) / 100 - offset - (color === 'white' ? fit.white : 0)) / fit.sd
}

export const TYPES = ['attacker', 'gambler', 'strategist', 'technician', 'counter', 'original'] as const
export type PlayerType = (typeof TYPES)[number] | 'allrounder'

/** What makes a type. Only the direction counts, the length is normalised. */
const PROTOTYPES: Record<(typeof TYPES)[number], Partial<Record<Trait, number>>> = {
  attacker: { attack: 1, advance: 0.7 },
  gambler: { risk: 1, closed: -0.6, advance: 0.3 },
  strategist: { closed: 1, keep: 0.7 },
  technician: { keep: -1, closed: -0.4, attack: -0.3 },
  counter: { advance: -1, attack: -0.5 },
  original: { imbalance: 1 },
}

/** With fewer games almost everybody would look like an all-rounder */
export const MIN_GAMES = 100
/** In standard deviations between players. Two thirds of all players are within one. */
const MARKED = 0.5
const MIN_SIGMA = 2.5
/** Below this no type stands out */
const TYPE_FROM = 0.8
/** A second type is named if it is nearly as strong */
const SECOND_FROM = 0.8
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
  type: PlayerType
  second: PlayerType | null
  traits: TraitResult[]
  openings: OpeningAdvice[]
  /** the openings the player currently chooses */
  own: OwnOpening[]
}

export interface StyleRow {
  game: Game
  weight: number
  /** on the scale of Lichess */
  rating: number
  speed: Speed
}

/** Points expected from the ratings of both players */
const expectedScore = (game: Game) => (game.myRating && game.opponentRating ? 1 / (1 + 10 ** ((game.opponentRating - game.myRating) / 400)) : null)

export function typeOf(positions: Record<Trait, number>): Pick<StyleResult, 'type' | 'second'> {
  const scores = TYPES.map((type) => {
    const parts = Object.entries(PROTOTYPES[type]) as [Trait, number][]
    return { type, score: parts.reduce((s, [trait, v]) => s + v * positions[trait], 0) / Math.hypot(...parts.map(([, v]) => v)) }
  }).sort((a, b) => b.score - a.score)
  if (scores[0].score < TYPE_FROM) return { type: 'allrounder', second: null }
  return { type: scores[0].type, second: scores[1].score >= Math.max(TYPE_FROM, SECOND_FROM * scores[0].score) ? scores[1].type : null }
}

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
  const positions = Object.fromEntries(traits.map((r) => [r.trait, r.marked ? r.position : 0])) as Record<Trait, number>
  const openings = book ? adviceFor(traits, rows, book) : []
  return { games: rows.length, ...typeOf(positions), traits, openings, own: book ? ownOpenings(rows, book, openings) : [] }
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

/** An opening the player currently chooses */
export interface OwnOpening {
  slot: Slot
  name: string
  /** in the last twelve months before the latest game */
  recent: number
  games: number
  /** share of the points won in all games with it */
  score: number
  /** like `OpeningAdvice.fit`, null if it cannot be compared */
  fit: number | null
}

/** What the player plays at the moment, the best fit first, then those that cannot be compared */
export function ownOpenings(rows: StyleRow[], book: OpeningBook, advice: OpeningAdvice[]): OwnOpening[] {
  const latest = rows.reduce((max, { game }) => Math.max(max, game.playedAt ?? -Infinity), -Infinity)
  const found = new Map<string, OwnOpening>()
  for (const { game } of rows) {
    const slot = slotOf(game)
    const opening = openingOf(game, book)
    if (!slot || !opening) continue
    // Under the name of the list, if it is on it
    const listed = Object.entries(CHOICES[slot].openings).find(([, members]) => members.includes(opening))?.[0]
    // Other defences are the choice of Black
    if (!listed && game.color === 'white' && opening.includes('Defense')) continue
    const name = listed ?? opening
    const key = `${slot}|${name}`
    const own = found.get(key) ?? { slot, name, recent: 0, games: 0, score: 0, fit: advice.find((a) => a.slot === slot && a.name === name)?.fit ?? null }
    own.games++
    own.score += game.score
    if (game.playedAt !== null && game.playedAt > latest - YEAR_MS) own.recent++
    found.set(key, own)
  }
  return [...found.values()]
    .filter((o) => o.recent >= MIN_RECENT)
    .map((o) => ({ ...o, score: o.score / o.games }))
    .sort((a, b) => (b.fit ?? -Infinity) - (a.fit ?? -Infinity) || b.recent - a.recent)
}

export interface OpeningAdvice {
  slot: Slot
  name: string
  /** above 0 it leads to games the player likes, below 0 to others */
  fit: number
  /** games of the player with it */
  played: number
  /** traits of the opening that suit the player, the strongest first, with the direction */
  because: { trait: Trait; high: boolean }[]
}

/** Mean of a trait has to be this far from zero to be named as a reason, in units of the scatter between games */
const REASON_FROM = 0.1

/** The style decides, but where the results clearly say something else, they do */
function wishOf({ position, marked, better }: TraitResult): number {
  if (better) return (better === 'high' ? 1 : -1) * Math.max(1, Math.abs(position))
  return marked ? position : 0
}

export function adviceFor(traits: TraitResult[], rows: StyleRow[], book: OpeningBook): OpeningAdvice[] {
  const wishes = traits.map((r) => ({ trait: r.trait, wish: wishOf(r) })).filter((w) => w.wish)
  if (!wishes.length) return []
  const length = Math.hypot(...wishes.map((w) => w.wish))
  return SLOTS.flatMap((slot) => {
    const { color, openings } = CHOICES[slot]
    return Object.keys(openings)
      .filter((name) => OPENINGS[color][name])
      .map((name): OpeningAdvice => {
        const own = OPENINGS[color][name].traits
        return {
          slot, name,
          fit: wishes.reduce((s, w) => s + w.wish * own[w.trait], 0) / length,
          played: rows.filter(({ game }) => slotOf(game) === slot && openings[name].includes(openingOf(game, book) ?? '')).length,
          because: wishes
            .filter((w) => w.wish * own[w.trait] > 0 && Math.abs(own[w.trait]) >= REASON_FROM)
            .sort((a, b) => b.wish * own[b.trait] - a.wish * own[a.trait])
            .map((w) => ({ trait: w.trait, high: w.wish > 0 })),
        }
      })
      .sort((a, b) => b.fit - a.fit)
  })
}
