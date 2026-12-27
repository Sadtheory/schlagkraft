// Compares the user's games with those of players of the same rating.

import type { Game } from '../model/game'
import { baseWeight, weighGames } from '../model/weights'
import { afterRaise, beforeRaise, chanceOfAny, dispersionOf, expectedRate, likelyFor, median, oldRating, ownOffsets, toBoard, toLichess, type Setting } from './reference'
import { openingResults, type OpeningBook, type OpeningResult } from './openings'
import { areaOf, MORE_IS_BETTER, observe, parentOf, SKILLS, type Area, type Skill } from './skills'
import { practiceFor, styleOf, type Practice, type StyleResult } from './style'
import { AREAS, typeOf, TYPES, weakSpotOf, type AreaResult, type PlayerType } from './types'
import { TRADES } from './subareas'
import { reviewGame } from './review'
import { tacticsOf, type MistakeKind, type TacticalError } from './tactics'

/** unclear: far from typical, but still possibly by chance */
export type Verdict = 'strength' | 'weakness' | 'typical' | 'unclear' | 'unknown'
export type Trend = 'better' | 'worse' | 'same' | 'unknown'

export interface Comparison {
  /** cases compared with what is typical, 1 is typical, 2 is twice as many. Null without exposure. */
  ratio: number | null
  /** relative standard error of `ratio` */
  error: number
}

export interface MonthPoint extends Comparison {
  /** first day of the month, ms since 1970 */
  month: number
  games: number
}

export interface Example extends TacticalError {
  game: Game
}

/**
 * How often something happens to the player and to others of the same rating, from 0 to 1 and weighted like
 * the ratio: the share of the games with at least one case, or the share of the chances.
 */
export interface Rate {
  own: number
  typical: number
  per: 'game' | 'chance'
}

export interface SkillResult extends Comparison {
  /** the ratio to expect in later games, closer to 1 than `ratio` because a part of that is chance */
  likely: number | null
  /** null without any chance for it */
  rate: Rate | null
  skill: Skill
  area: Area
  /** number of cases, unweighted */
  count: number
  /** the same by the weight of the games, so mostly over the board if there are enough */
  weighted: number
  /** as many cases others would have in these games, unweighted */
  usual: number
  /** how often it could have happened, unweighted */
  chances: number
  verdict: Verdict
  /** roughly this many more games are needed for a verdict, 0 if there are enough */
  missingGames: number
  trend: Trend
  recent: Comparison
  earlier: Comparison
  months: MonthPoint[]
  /** the latest first */
  examples: Example[]
}

/** All mistakes of the player, unweighted, split in two ways */
export interface Totals {
  kinds: Record<MistakeKind, number>
  phases: Record<'opening' | 'middlegame' | 'endgame', number>
}

/** What the player is good at, and what to work on */
export interface Player {
  type: PlayerType
  second: PlayerType | null
  areas: AreaResult[]
  /** the most important proven weakness, with the own opening in which it shows up most often */
  weakSpot: { skill: Skill; practice: Practice | null } | null
}

export interface Profile {
  /** analysed games that could be compared */
  games: number
  /** analysed games without a rating */
  unrated: number
  /** all mistakes and how many of them no rule could name */
  mistakes: number
  unnamed: number
  totals: Totals
  /** current rating on the scale of Lichess, null if unknown */
  rating: number | null
  /** over-the-board rating of today for choosing books: typed in, from the latest rated games over the board, or estimated from online games */
  board: { rating: number; from: 'own' | 'games' | 'online' } | null
  /** what Chess.com ratings are raised by, and from how many own games on both sites, 0 for the average */
  chesscom: { offset: number; common: number }
  skills: SkillResult[]
  openings: OpeningResult[]
  /** null with too few games */
  style: StyleResult | null
  player: Player | null
}

/** With a larger relative error than this the number says nothing. It equals about six typical mistakes. */
export const MAX_ERROR = 0.45
/** A difference has to be this large ... */
const MIN_FACTOR = 1.25
/** ... and this many standard errors away from chance. More than the usual two, because many skills are tested at once. */
export const MIN_SIGMA = 2.5
/** Strengths hold more often than weaknesses, and a wrong one costs nobody training time. See scripts/forecast.mjs. */
const STRENGTH_EASE = 0.25
/** The many small areas of a phase need even more certainty */
export const AREA_SIGMA = 3
/** Points of the monthly curve may be less certain, they are only shown and not judged */
const MAX_MONTH_ERROR = 0.7
const RECENT_MONTHS = 3
/** The current over-the-board rating is the median of this many games */
const BOARD_GAMES = 10
const EXAMPLES = 5

export interface Row {
  game: Game
  weight: number
  /** rating on the scale of Lichess */
  rating: number
  seen: ReturnType<typeof observe>
  speed: Setting
}

/** Weighted sum of cases against the weighted sum of typical cases, for one skill or several together */
export function compare(rows: Row[], skill: Skill | Skill[], today: number | null = null): Comparison {
  let observed = 0
  let expected = 0
  let variance = 0
  for (const one of Array.isArray(skill) ? skill : [skill]) {
    const dispersion = dispersionOf(one)
    for (const row of rows) {
      const { exposure, events } = row.seen[one]
      if (!exposure && !events.length) continue
      const typical = exposure * expectedRate(one, row.speed, today ?? row.rating)
      observed += row.weight * events.length
      expected += row.weight * typical
      // Counts of rare events scatter roughly like a Poisson distribution
      variance += dispersion * row.weight ** 2 * typical
    }
  }
  return expected > 0 ? { ratio: observed / expected, error: Math.sqrt(variance) / expected } : { ratio: null, error: Infinity }
}

/** Measured by the occasions, not by the games */
const PER_CHANCE: ReadonlySet<Skill> = new Set<Skill>(['missedMate', 'wastedWin', 'savedGame', ...TRADES])

/**
 * The share of the games of others is moved to the games of the player: how many of them would have a case,
 * if the player had as many as others? Mistakes gather in few games with some players and spread over many
 * with others, so shares of different players would not fit to the ratio.
 */
function rateOf(rows: Row[], skill: Skill, ratio: number | null): Rate | null {
  if (ratio === null) return null
  const per = PER_CHANCE.has(skill) ? 'chance' : 'game'
  let own = 0
  let asOthers = 0
  let asPlayer = 0
  let total = 0
  for (const row of rows) {
    const { exposure, events } = row.seen[skill]
    if (!exposure && !events.length) {
      if (per === 'game') total += row.weight
      continue
    }
    const typical = exposure * expectedRate(skill, row.speed, row.rating)
    own += row.weight * (per === 'chance' ? events.length : +(events.length > 0))
    asOthers += row.weight * (per === 'chance' ? typical : chanceOfAny(skill, typical))
    asPlayer += row.weight * (per === 'chance' ? ratio * typical : chanceOfAny(skill, ratio * typical))
    total += row.weight * (per === 'chance' ? exposure : 1)
  }
  const correction = asPlayer > 0 ? own / asPlayer : 1
  return { own: own / total, typical: Math.min(1, (correction * asOthers) / total), per }
}

function speedOf(game: Game): Setting {
  return game.source === 'otb' ? 'board' : game.speed
}

export function verdictOf({ ratio, error }: Comparison, moreIsBetter = false, sigma = MIN_SIGMA): Verdict {
  if (ratio === null || error > MAX_ERROR) return 'unknown'
  const more = moreIsBetter ? 'strength' : 'weakness'
  const less = moreIsBetter ? 'weakness' : 'strength'
  const needed = (verdict: Verdict) => (sigma - (verdict === 'strength' ? STRENGTH_EASE : 0)) * error
  if (ratio >= MIN_FACTOR && ratio - 1 >= needed(more)) return more
  if (ratio <= 1 / MIN_FACTOR && 1 - ratio >= needed(less)) return less
  return ratio >= MIN_FACTOR || ratio <= 1 / MIN_FACTOR ? 'unclear' : 'typical'
}

export function trendOf(recent: Comparison, earlier: Comparison, moreIsBetter = false): Trend {
  if (recent.ratio === null || earlier.ratio === null || recent.error > MAX_ERROR || earlier.error > MAX_ERROR) return 'unknown'
  const change = recent.ratio - earlier.ratio
  // The scatter grows with the number of mistakes
  const sigma = Math.sqrt(recent.error ** 2 * Math.max(recent.ratio, 0.5) + earlier.error ** 2 * Math.max(earlier.ratio, 0.5))
  if (Math.abs(change) < MIN_SIGMA * sigma || Math.abs(change) < (MIN_FACTOR - 1) * earlier.ratio) return 'same'
  return change < 0 !== moreIsBetter ? 'better' : 'worse'
}

const monthStart = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

/**
 * All analysed games with their weight, rating and what was seen in them.
 * `ownRating` is used for games without a rating, a current over-the-board rating.
 * Without it the typical rating of the other games is taken.
 */
export function rowsOf(all: Game[], now: number, ownRating: number | null, book: OpeningBook | null = null, only: (game: Game) => boolean = () => true) {
  const analysed = all.filter((g) => g.evals && only(g))
  const { offsets, common } = ownOffsets(all)
  const known = all.filter((g) => g.evals && g.myRating)
  const lichess = (g: Game) => toLichess(g.source === 'otb' ? oldRating(g.myRating!, g.playedAt) : g.myRating!, g.source, offsets)
  const fallback = ownRating ? toLichess(beforeRaise(ownRating), 'otb') : known.length ? median(known.map(lichess)) : null
  // Weights come from all games, so that the picture does not shift while the analysis is running
  const weights = weighGames(all, now)
  const rows: Row[] = analysed.flatMap((game) => {
    const rating = game.myRating ? lichess(game) : fallback
    return rating === null ? [] : [{ game, weight: weights.get(game.id)!, rating, seen: observe(game, book), speed: speedOf(game) }]
  })
  return { rows, analysed, offsets, common }
}

const sigmaOf = (skill: Skill) => (parentOf(skill) ? AREA_SIGMA : MIN_SIGMA)

/** Evaluates each skill in these games, the latest first */
function skillsOf(rows: Row[], now: number): { of: (skill: Skill) => SkillResult; today: number; current: Row[] } {
  // Progress is measured against one fixed rating. Otherwise a rising rating would hide it.
  const dated = rows.filter((r) => r.game.playedAt !== null).map((r) => ({ ...r, weight: baseWeight(r.game) }))
  dated.sort((a, b) => a.game.playedAt! - b.game.playedAt!)
  const border = new Date(now).setMonth(new Date(now).getMonth() - RECENT_MONTHS)
  const recent = dated.filter((r) => r.game.playedAt! >= border)
  const earlier = dated.filter((r) => r.game.playedAt! < border)
  const current = recent.length ? recent : dated.length ? dated : rows
  const today = current.length ? median(current.map((r) => r.rating)) : 0
  const byMonth = new Map<number, Row[]>()
  for (const r of dated) {
    const month = monthStart(r.game.playedAt!)
    const games = byMonth.get(month)
    if (games) games.push(r)
    else byMonth.set(month, [r])
  }

  const of = (skill: Skill): SkillResult => {
    const more = MORE_IS_BETTER.has(skill)
    const overall = compare(rows, skill)
    const now3 = compare(recent, skill, today)
    const before = compare(earlier, skill, today)
    const cases = rows.flatMap(({ game, seen }) => seen[skill].events.map((e) => ({ e, game })))
    return {
      skill,
      area: areaOf(skill),
      ...overall,
      likely: likelyFor(skill, overall),
      rate: rateOf(rows, skill, overall.ratio),
      count: cases.length,
      weighted: rows.reduce((n, { seen, weight }) => n + weight * seen[skill].events.length, 0),
      usual: rows.reduce((n, { seen, speed, rating }) => n + seen[skill].exposure * expectedRate(skill, speed, rating), 0),
      chances: rows.reduce((n, { seen }) => n + seen[skill].exposure, 0),
      verdict: verdictOf(overall, more, sigmaOf(skill)),
      missingGames: overall.error > MAX_ERROR && overall.ratio !== null ? Math.ceil(rows.length * ((overall.error / MAX_ERROR) ** 2 - 1)) : 0,
      recent: now3,
      earlier: before,
      trend: trendOf(now3, before, more),
      months: [...byMonth]
        .map(([month, games]) => ({ month, games: games.length, ...compare(games, skill, today) }))
        .filter((m) => m.error <= MAX_MONTH_ERROR),
      examples: cases.slice(0, EXAMPLES).map(({ e, game }): Example => ({ ...e, game })),
    }
  }
  return { of, today, current }
}

/** What only one side proves has to be this large in all games together */
const MIN_DIFFERENCE = 0.15
const proven = (v: Verdict) => v === 'strength' || v === 'weakness'

/**
 * A few games over the board weigh as much as hundreds online. All together may then prove less than the games
 * online alone. So the proof of one side is enough, if the sum still differs noticeably and the other side does not
 * point the other way.
 */
function provenBy(sides: Comparison[], together: Comparison, moreIsBetter: boolean, sigma: number): Verdict | null {
  for (const side of sides) {
    const verdict = verdictOf(side, moreIsBetter, sigma)
    if (!proven(verdict)) continue
    /** the difference in the direction of this side */
    const along = (c: Comparison) => (c.ratio === null ? 0 : (c.ratio - 1) * Math.sign(side.ratio! - 1))
    if (along(together) >= MIN_DIFFERENCE && sides.every((other) => along(other) > -other.error)) return verdict
  }
  return null
}

/** With `only` a part of the games is evaluated. The scales still come from all of them. */
export function buildProfile(all: Game[], now: number, ownRating: number | null, book: OpeningBook | null = null, only: (game: Game) => boolean = () => true): Profile {
  const { rows, analysed, offsets, common } = rowsOf(all, now, ownRating, book, only)
  const rated = analysed.filter((g) => g.myRating)
  const style = styleOf(rows, book)

  const newest = [...rows].sort((a, b) => (b.game.playedAt ?? -Infinity) - (a.game.playedAt ?? -Infinity) || 0)
  const errors = newest.flatMap(({ game }) => tacticsOf(game).errors)
  const whole = skillsOf(newest, now)
  const { today, current } = whole

  const totals: Totals = { kinds: { tactical: 0, positional: 0, pawn: 0, trade: 0 }, phases: { opening: 0, middlegame: 0, endgame: 0 } }
  for (const { game } of rows) {
    const phases = new Map(reviewGame(game).map((m) => [m.ply, m.phase]))
    for (const e of tacticsOf(game).errors) {
      totals.kinds[e.kind]++
      totals.phases[phases.get(e.ply)!]++
    }
  }

  const halves = [newest.filter((r) => r.speed !== 'board'), newest.filter((r) => r.speed === 'board')]
  const settled = (skill: Skill | Skill[], together: Comparison, more = false, sigma = MIN_SIGMA) => {
    const verdict = verdictOf(together, more, sigma)
    return proven(verdict) || !halves.every((h) => h.length) ? verdict : (provenBy(halves.map((h) => compare(h, skill)), together, more, sigma) ?? verdict)
  }
  const skills = SKILLS.map((skill): SkillResult => {
    const result = whole.of(skill)
    return { ...result, verdict: settled(skill, result, MORE_IS_BETTER.has(skill), sigmaOf(skill)) }
  })
  const latest = all.filter((g) => g.source === 'otb' && g.myRating && g.playedAt !== null).sort((a, b) => b.playedAt! - a.playedAt!).slice(0, BOARD_GAMES)
  const board: Profile['board'] = ownRating ? { rating: ownRating, from: 'own' } : latest.length ? { rating: afterRaise(median(latest.map((g) => oldRating(g.myRating!, g.playedAt)))), from: 'games' } : current.length ? { rating: toBoard(today), from: 'online' } : null
  let player: Player | null = null
  if (style) {
    const areas = TYPES.map((type): AreaResult => {
      const result = compare(rows, AREAS[type])
      const key = AREAS[type].length > 1 ? (type as 'tactician' | 'strategist' | 'clock') : AREAS[type][0]
      return { type, ...result, likely: likelyFor(key, result), verdict: settled(AREAS[type], result) }
    })
    const weak = weakSpotOf(skills)
    // An endgame or the clock has little to do with the opening
    const early = weak && weak.area !== 'time' && weak.skill !== 'endgame' && parentOf(weak.skill) !== 'endgame'
    player = { ...typeOf(areas), areas, weakSpot: weak && { skill: weak.skill, practice: early && book ? practiceFor(rows, book, weak.skill) : null } }
  }
  return { rating: current.length ? today : null, board, games: rows.length, unrated: analysed.length - rated.length, chesscom: { offset: offsets.chesscom, common }, mistakes: errors.length, unnamed: errors.filter((e) => !e.motif).length, totals, skills, openings: book ? openingResults(analysed, book, now) : [], style, player }
}
