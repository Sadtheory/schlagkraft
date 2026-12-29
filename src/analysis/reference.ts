// How often each measured case happens to players of a certain rating. Computed by scripts/reference.mjs.

import type { Game, Source, Speed } from '../model/game'
import type { Skill } from './skills'

/** log(rate) = base + slope * (rating - 1500) / 100 + offset of the speed, on Lichess ratings. Rapid has no offset. */
interface Fit {
  base: number
  slope: number
  classical: number
  blitz: number
  bullet: number
  /** how much more the cases scatter than by pure chance */
  dispersion: number
}

const FITS: Record<Skill, Fit> = {
  missedMate: { base: -2.303, slope: -0.035, classical: -0.031, blitz: 0.248, bullet: 0.398, dispersion: 1.25 },
  missedCapture: { base: -5.29, slope: -0.088, classical: 0.029, blitz: 0.01, bullet: 0.616, dispersion: 1.30 },
  missedFork: { base: -6.275, slope: -0.075, classical: 0.06, blitz: 0.029, bullet: 0.379, dispersion: 1.34 },
  allowedMate: { base: -6.071, slope: -0.03, classical: -0.089, blitz: -0.228, bullet: 0.003, dispersion: 1.34 },
  hungPiece: { base: -4.464, slope: -0.102, classical: 0.012, blitz: -0.052, bullet: 0.443, dispersion: 1.14 },
  allowedFork: { base: -5.515, slope: -0.04, classical: 0.018, blitz: -0.095, bullet: -0.003, dispersion: 1.22 },
  opening: { base: -2.387, slope: -0.082, classical: 0.182, blitz: -0.008, bullet: 0.226, dispersion: 1.17 },
  development: { base: -3.714, slope: -0.105, classical: 0.303, blitz: -0.075, bullet: 0.15, dispersion: 1.22 },
  kingInCentre: { base: -1.808, slope: -0.055, classical: 0.121, blitz: 0.018, bullet: 0.134, dispersion: 0.88 },
  centrePawns: { base: -4.088, slope: -0.084, classical: 0.171, blitz: 0.02, bullet: 0.331, dispersion: 1.00 },
  flankPawns: { base: -4.469, slope: -0.071, classical: 0.135, blitz: 0.048, bullet: 0.041, dispersion: 1.06 },
  inBook: { base: -4.069, slope: -0.104, classical: 0.262, blitz: -0.064, bullet: 0.721, dispersion: 1.02 },
  afterBook: { base: -2.457, slope: -0.11, classical: 0.205, blitz: -0.203, bullet: 0.138, dispersion: 1.15 },
  middlegame: { base: -1.896, slope: -0.014, classical: -0.059, blitz: 0.083, bullet: 0.052, dispersion: 1.46 },
  attack: { base: -1.958, slope: -0.01, classical: 0.01, blitz: 0.177, bullet: 0.067, dispersion: 1.18 },
  defence: { base: -1.971, slope: 0.001, classical: -0.038, blitz: 0.069, bullet: -0.03, dispersion: 1.03 },
  quiet: { base: -1.741, slope: -0.021, classical: -0.063, blitz: 0.028, bullet: 0.038, dispersion: 1.14 },
  transition: { base: -2.094, slope: -0.018, classical: -0.107, blitz: 0.126, bullet: 0.085, dispersion: 1.20 },
  tacticalMistake: { base: -2.704, slope: -0.04, classical: -0.007, blitz: 0.096, bullet: 0.177, dispersion: 1.28 },
  positionalMistake: { base: -3.267, slope: 0.012, classical: -0.036, blitz: 0.022, bullet: -0.089, dispersion: 1.24 },
  badTrade: { base: -3.918, slope: 0.016, classical: -0.135, blitz: 0.104, bullet: -0.011, dispersion: 1.09 },
  badPawnMove: { base: -3.691, slope: -0.001, classical: -0.185, blitz: 0.106, bullet: -0.066, dispersion: 1.03 },
  midMate: { base: -5.54, slope: -0.064, classical: -0.073, blitz: -0.177, bullet: 0.102, dispersion: 1.36 },
  midMaterial: { base: -3.729, slope: -0.073, classical: 0.03, blitz: 0.054, bullet: 0.271, dispersion: 1.23 },
  midFork: { base: -4.712, slope: -0.044, classical: -0.049, blitz: -0.076, bullet: 0.184, dispersion: 1.15 },
  midPin: { base: -6.876, slope: -0.04, classical: -0.007, blitz: 0.096, bullet: 0.177, dispersion: 1.02 },
  midDiscovered: { base: -6.126, slope: -0.04, classical: -0.007, blitz: 0.096, bullet: 0.177, dispersion: 1.19 },
  midRecapture: { base: -6.755, slope: -0.04, classical: -0.007, blitz: 0.096, bullet: 0.177, dispersion: 1.20 },
  midCheck: { base: -4.677, slope: -0.02, classical: 0.339, blitz: 0.341, bullet: -0.147, dispersion: 1.17 },
  midCapture: { base: -4.089, slope: -0.001, classical: -0.253, blitz: 0.052, bullet: 0.077, dispersion: 1.14 },
  midPawnLost: { base: -5.003, slope: -0.023, classical: -0.17, blitz: 0.084, bullet: 0.127, dispersion: 1.05 },
  midPawnMissed: { base: -5.362, slope: -0.018, classical: -0.368, blitz: 0.098, bullet: 0.127, dispersion: 1.09 },
  midTradeAllowed: { base: -4.948, slope: 0.007, classical: -0.183, blitz: 0.038, bullet: -0.05, dispersion: 1.09 },
  midTradeMissed: { base: -5.569, slope: -0.01, classical: -0.184, blitz: -0.04, bullet: -0.076, dispersion: 1.16 },
  midPawnTrade: { base: -5.528, slope: 0.031, classical: 0.018, blitz: 0.152, bullet: -0.157, dispersion: 0.97 },
  midDefender: { base: -6.681, slope: -0.001, classical: -0.253, blitz: 0.052, bullet: 0.077, dispersion: 1.06 },
  midSacrifice: { base: -5.729, slope: 0.059, classical: -0.139, blitz: -0.142, bullet: -0.059, dispersion: 1.27 },
  midCounter: { base: -7.185, slope: -0.001, classical: -0.253, blitz: 0.052, bullet: 0.077, dispersion: 1.18 },
  midMissed: { base: -3.807, slope: -0.044, classical: 0.025, blitz: 0.166, bullet: 0.304, dispersion: 1.27 },
  midAllowed: { base: -3.105, slope: -0.038, classical: -0.025, blitz: 0.057, bullet: 0.101, dispersion: 1.18 },
  bishopForKnight: { base: -2.087, slope: 0.003, classical: -0.11, blitz: 0.163, bullet: 0.17, dispersion: 0.87 },
  knightForBishop: { base: -2.512, slope: 0.003, classical: -0.11, blitz: 0.163, bullet: 0.17, dispersion: 0.92 },
  minorTrade: { base: -2.672, slope: 0.003, classical: -0.11, blitz: 0.163, bullet: 0.17, dispersion: 0.92 },
  rookTrade: { base: -2.871, slope: 0.003, classical: -0.11, blitz: 0.163, bullet: 0.17, dispersion: 0.95 },
  queenTrade: { base: -2.565, slope: 0.003, classical: -0.11, blitz: 0.163, bullet: 0.17, dispersion: 0.91 },
  missedPlan: { base: -2.97, slope: 0.019, classical: -0.134, blitz: 0.025, bullet: -0.069, dispersion: 1.27 },
  missedLever: { base: -4.698, slope: 0.001, classical: 0.084, blitz: 0.251, bullet: -0.136, dispersion: 1.20 },
  badLever: { base: -4.435, slope: -0.018, classical: -0.316, blitz: 0.112, bullet: -0.131, dispersion: 1.03 },
  missedPawnPush: { base: -4.135, slope: 0.004, classical: -0.058, blitz: 0.111, bullet: 0.004, dispersion: 1.24 },
  missedFile: { base: -5.192, slope: -0.011, classical: -0.041, blitz: 0.093, bullet: -0.34, dispersion: 1.11 },
  missedOutpost: { base: -6.695, slope: -0.014, classical: -0.059, blitz: 0.083, bullet: 0.052, dispersion: 1.15 },
  missedTrade: { base: -4.962, slope: -0.004, classical: -0.104, blitz: 0.071, bullet: -0.009, dispersion: 1.22 },
  weakenedPawns: { base: -5.684, slope: 0.002, classical: -0.29, blitz: 0.04, bullet: -0.3, dispersion: 0.92 },
  weakenedKing: { base: -5.067, slope: 0.011, classical: -0.072, blitz: 0.009, bullet: -0.168, dispersion: 0.98 },
  endgame: { base: -2.443, slope: -0.003, classical: -0.25, blitz: 0.007, bullet: 0.148, dispersion: 1.86 },
  pawnEndgame: { base: -2.648, slope: -0.003, classical: -0.25, blitz: 0.007, bullet: 0.148, dispersion: 1.36 },
  rookEndgame: { base: -2.608, slope: 0, classical: 0.165, blitz: 0.219, bullet: 0.37, dispersion: 1.48 },
  rookMinorEndgame: { base: -2.485, slope: -0.022, classical: -0.162, blitz: 0.093, bullet: 0.318, dispersion: 1.63 },
  bishopEndgame: { base: -3.134, slope: -0.003, classical: -0.25, blitz: 0.007, bullet: 0.148, dispersion: 1.39 },
  knightEndgame: { base: -2.881, slope: -0.003, classical: -0.25, blitz: 0.007, bullet: 0.148, dispersion: 1.65 },
  bishopKnightEndgame: { base: -2.452, slope: -0.003, classical: -0.25, blitz: 0.007, bullet: 0.148, dispersion: 2.00 },
  queenEndgame: { base: -3.067, slope: -0.003, classical: -0.25, blitz: 0.007, bullet: 0.148, dispersion: 1.91 },
  queenRookEndgame: { base: -2.36, slope: -0.042, classical: -0.157, blitz: 0.176, bullet: -0.246, dispersion: 1.31 },
  queenMinorEndgame: { base: -2.147, slope: 0.035, classical: -0.576, blitz: -0.315, bullet: -0.255, dispersion: 1.39 },
  timeTrouble: { base: -6.023, slope: 0.08, classical: -1.118, blitz: 0.686, bullet: 0.51, dispersion: 2.02 },
  hasty: { base: -3.584, slope: -0.025, classical: 0.08, blitz: -0.458, bullet: -0.767, dispersion: 1.60 },
  wastedWin: { base: -1.196, slope: 0.015, classical: -0.365, blitz: -0.028, bullet: 0.052, dispersion: 0.72 },
  savedGame: { base: -1.556, slope: -0.075, classical: -0.262, blitz: 0.169, bullet: 0.205, dispersion: 0.76 },
}

/**
 * The same over the board, where players of the same strength make about half as many mistakes. log(rate) = base +
 * slope * (rating - 1500) / 100, also on the scale of Lichess. Computed by scripts/board.mjs from the broadcasts of
 * Lichess in November 2026 (https://database.lichess.org/#broadcasts, CC BY-SA 4.0).
 */
const BOARD: Record<Skill, readonly [base: number, slope: number]> = {
  missedMate: [-3.476, -0.061], missedCapture: [-6.372, -0.059], missedFork: [-7.839, -0.061], allowedMate: [-8.566, -0.061], hungPiece: [-6.104, -0.059],
  allowedFork: [-6.789, -0.109], opening: [-3.328, -0.158], development: [-4.625, -0.152], kingInCentre: [-2.432, -0.135], centrePawns: [-5.139, -0.147],
  flankPawns: [-5.318, -0.165], inBook: [-6.719, -0.158], afterBook: [-3.456, -0.192], middlegame: [-2.219, -0.059], attack: [-2.069, -0.043],
  defence: [-2.329, -0.021], quiet: [-2.177, -0.073], transition: [-2.294, -0.057], tacticalMistake: [-3.483, -0.061], positionalMistake: [-3.242, -0.048],
  badTrade: [-3.881, -0.072], badPawnMove: [-3.997, -0.07], midMate: [-8.041, -0.061], midMaterial: [-4.897, -0.06], midFork: [-5.914, -0.115],
  midPin: [-7.611, -0.061], midDiscovered: [-6.805, -0.061], midRecapture: [-6.674, -0.061], midCheck: [-5.156, -0.054], midCapture: [-4.513, -0.044],
  midPawnLost: [-5.512, -0.059], midPawnMissed: [-6.134, -0.025], midDefender: [-7.69, -0.044], midSacrifice: [-5.557, -0.037], midCounter: [-7.902, -0.044],
  midMissed: [-4.597, -0.046], midAllowed: [-3.88, -0.069], midTradeAllowed: [-4.869, -0.088], midTradeMissed: [-5.695, -0.053], midPawnTrade: [-5.273, -0.062],
  bishopForKnight: [-2.222, -0.072], knightForBishop: [-2.485, -0.072], minorTrade: [-2.964, -0.072], rookTrade: [-3.047, -0.072], queenTrade: [-2.955, -0.072],
  missedPlan: [-3.126, -0.056], missedLever: [-4.395, -0.064], badLever: [-4.894, -0.039], missedPawnPush: [-4.282, -0.066], missedFile: [-5.112, -0.058],
  missedOutpost: [-6.716, -0.02], missedTrade: [-4.991, -0.069], weakenedPawns: [-6.254, -0.022], weakenedKing: [-5.258, -0.053], endgame: [-2.904, -0.018],
  pawnEndgame: [-4.026, -0.018], rookEndgame: [-2.998, -0.047], rookMinorEndgame: [-2.809, -0.029], bishopEndgame: [-3.213, -0.012], knightEndgame: [-3.288, -0.018],
  bishopKnightEndgame: [-2.58, -0.095], queenEndgame: [-3.475, 0.058], queenRookEndgame: [-2.693, -0.021], queenMinorEndgame: [-2.722, -0.005], timeTrouble: [-4.607, 0.042],
  hasty: [-6.826, -0.015], wastedWin: [-1.341, -0.066], savedGame: [-2.239, 0.021],
}

/** By how much players of the same rating differ in each skill, computed by scripts/forecast.mjs */
const SPREADS: Record<Skill | 'tactician' | 'strategist' | 'clock', number> = {
  missedMate: 0.19, missedCapture: 0.25, missedFork: 0.23, allowedMate: 0.15, hungPiece: 0.30, allowedFork: 0.16, opening: 0.25, development: 0.49,
  kingInCentre: 0.18, centrePawns: 0.26, flankPawns: 0.40, inBook: 0.62, afterBook: 0.33, middlegame: 0.10, attack: 0.10, defence: 0.14,
  quiet: 0.10, transition: 0.15, tacticalMistake: 0.10, positionalMistake: 0.13, badTrade: 0.16, badPawnMove: 0.19, midMate: 0.10, midMaterial: 0.18,
  midFork: 0.21, midPin: 0.21, midDiscovered: 0.21, midRecapture: 0.22, midCheck: 0.14, midCapture: 0.10, midPawnLost: 0.12, midPawnMissed: 0.18,
  midDefender: 0.20, midSacrifice: 0.21, midCounter: 0.16, midMissed: 0.18, midAllowed: 0.10, midTradeAllowed: 0.25, midTradeMissed: 0.20, midPawnTrade: 0.19,
  bishopForKnight: 0.16, knightForBishop: 0.16, minorTrade: 0.10, rookTrade: 0.18, queenTrade: 0.17, missedPlan: 0.11, missedLever: 0.27, badLever: 0.16,
  missedPawnPush: 0.16, missedFile: 0.11, missedOutpost: 0.17, missedTrade: 0.25, weakenedPawns: 0.21, weakenedKing: 0.32, endgame: 0.16, pawnEndgame: 0.14,
  rookEndgame: 0.10, rookMinorEndgame: 0.15, bishopEndgame: 0.19, knightEndgame: 0.17, bishopKnightEndgame: 0.17, queenEndgame: 0.16, queenRookEndgame: 0.16, queenMinorEndgame: 0.16,
  timeTrouble: 0.62, hasty: 0.47, wastedWin: 0.23, savedGame: 0.22, tactician: 0.19, strategist: 0.12, clock: 0.35,
}

/**
 * The most likely ratio, given how much players differ. An uncertain one is pulled towards 1, because
 * a part of every measured difference is chance and does not come back in later games.
 */
export function likelyRatio(ratio: number, error: number, spread: number): number {
  return 1 + (ratio - 1) * (spread ** 2 / (spread ** 2 + error ** 2))
}

export function likelyFor(skill: keyof typeof SPREADS, { ratio, error }: { ratio: number | null; error: number }): number | null {
  return ratio === null ? null : likelyRatio(ratio, error, SPREADS[skill])
}

/** The same with the uncertainty that is left */
export function forecastFor(skill: Skill, { ratio, error }: { ratio: number | null; error: number }): { ratio: number; error: number } | null {
  if (ratio === null) return null
  const spread = SPREADS[skill]
  return { ratio: likelyRatio(ratio, error, spread), error: (spread * error) / Math.hypot(spread, error) }
}

/** Variance of a count compared with its expected value */
export function dispersionOf(skill: Skill): number {
  return Math.max(1, FITS[skill].dispersion)
}

/** Probability of at least one case, if they scatter like a negative binomial distribution */
export function chanceOfAny(skill: Skill, expected: number): number {
  const { dispersion } = FITS[skill]
  return 1 - (dispersion > 1.001 ? dispersion ** (-expected / (dispersion - 1)) : Math.exp(-expected))
}

/** The fit is only known in this range */
const RANGE = [800, 2200] as const
/** Elo 1400 to 2300 of today */
const BOARD_RANGE = [1300, 2600] as const

/** Where and how fast a game was played */
export type Setting = Speed | 'board'

const within = (rating: number, [low, high]: readonly [number, number]) => Math.max(low, Math.min(high, rating))

/** Typical cases per exposure, see `Observation` */
export function expectedRate(skill: Skill, speed: Setting, rating: number): number {
  if (speed === 'board') {
    const [base, slope] = BOARD[skill]
    return Math.exp(base + (slope * (within(rating, BOARD_RANGE) - 1500)) / 100)
  }
  const fit = FITS[skill]
  const offset = speed === 'correspondence' ? fit.classical : speed === 'rapid' || speed === 'unknown' ? 0 : fit[speed]
  return Math.exp(fit.base + (fit.slope * (within(rating, RANGE) - 1500)) / 100 + offset)
}

/** By what factor the rate changes for players who are this many points stronger */
export function changeOver(skill: Skill, rating: number, points: number): number {
  return expectedRate(skill, 'rapid', rating + points) / expectedRate(skill, 'rapid', rating)
}

/**
 * Lichess ratings are higher than others. These are rough averages reported by players, the real
 * difference varies with rating and speed. That matters little, because 100 points change
 * the rates by about a tenth at most.
 */
const OFFSET: Record<Source, number> = { lichess: 0, chesscom: 200, otb: 300 }

/** An over-the-board rating is expected on the scale before the raises, see `beforeRaise` */
export function toLichess(rating: number, source: Source, offsets: Record<Source, number> = OFFSET): number {
  return rating + offsets[source]
}

/** The other way round, as a rating of today */
export function toBoard(lichess: number): number {
  return afterRaise(lichess - OFFSET.otb)
}

/**
 * Lower ratings over the board were raised once, although nobody became stronger: by FIDE on 1 March 2024
 * (+40% of the distance to 2000) and by the German federation on 8 June 2026 (0.64 * old + 760 from 1000 to 2110,
 * +400 below). Both give almost the same, so the German formula stands for both.
 */
const FIDE_RAISE = new Date(2024, 2, 1).getTime()
const DWZ_RAISE = new Date(2026, 5, 8).getTime()
const UNCHANGED_FROM = 2110
/** FIDE has no lower ratings since its raise */
const FIDE_FLOOR = 1400

export function afterRaise(old: number): number {
  return old < 1000 ? old + 400 : Math.max(old, 0.64 * old + 760)
}

export function beforeRaise(today: number): number {
  return today < 1400 ? today - 400 : today >= UNCHANGED_FROM ? today : (today - 760) / 0.64
}

/** The rating of a game over the board on the old scale, whenever it was played */
export function oldRating(rating: number, playedAt: number | null): number {
  if (playedAt === null || playedAt < FIDE_RAISE) return rating
  if (playedAt >= DWZ_RAISE) return beforeRaise(rating)
  // In between only FIDE had raised, and a file does not say whose rating it is. The middle is never far off.
  return rating < FIDE_FLOOR ? rating : (rating + beforeRaise(rating)) / 2
}

/** New accounts start with a rating that says little */
const PROVISIONAL = 10
/** Games on each site with the same time control in the same half year */
const MIN_COMMON = 10
/** The rough average counts like this many common games */
const PRIOR = 20
/** A larger difference to the average has other reasons, for example a second account */
const MAX_CHANGE = 200

/**
 * The offset of Chess.com from the player's own ratings on both sites. It differs from player to player.
 * Over the board the average stays: that rating already contains nerves or more care, and so the
 * comparison is with players who are as strong there.
 */
export function ownOffsets(games: Game[]): { offsets: Record<Source, number>; common: number } {
  const seen = new Map<string, number>()
  const groups = new Map<string, Record<'lichess' | 'chesscom', number[]>>()
  const dated = games.filter((g) => g.playedAt !== null && g.myRating && g.speed !== 'unknown').sort((a, b) => a.playedAt! - b.playedAt!)
  for (const { source, speed, playedAt, myRating } of dated) {
    if (source === 'otb') continue
    const account = `${source} ${speed}`
    const before = seen.get(account) ?? 0
    seen.set(account, before + 1)
    if (before < PROVISIONAL) continue
    const date = new Date(playedAt!)
    const key = `${speed} ${date.getFullYear()} ${date.getMonth() < 6}`
    const group = groups.get(key) ?? { lichess: [], chesscom: [] }
    group[source].push(myRating!)
    groups.set(key, group)
  }
  let sum = PRIOR * OFFSET.chesscom
  let weight = PRIOR
  for (const { lichess, chesscom } of groups.values()) {
    const common = Math.min(lichess.length, chesscom.length)
    if (common < MIN_COMMON) continue
    sum += common * (median(lichess) - median(chesscom))
    weight += common
  }
  const chesscom = Math.max(OFFSET.chesscom - MAX_CHANGE, Math.min(OFFSET.chesscom + MAX_CHANGE, sum / weight))
  return { offsets: { ...OFFSET, chesscom: Math.round(chesscom) }, common: weight - PRIOR }
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}
