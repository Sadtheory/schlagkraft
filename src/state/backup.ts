// A file with everything the user cannot simply load again: games with their analysis, training progress and settings.

import { isAnswers } from '../import/study'
import { Chess } from '../analysis/chess'
import { isGameLink, type Eval, type Game } from '../model/game'
import { isOwnBook } from '../plan/reading'
import { isPractice } from '../plan/week'
import { isStartDate } from './start-date'
import { INTERVALS, type Progress } from '../training/puzzles'

const APP = 'schlagkraft'
const VERSION = 1
/** The rest is about this device, or is asked again anyway */
export const SETTINGS = ['user-lichess', 'user-chesscom', 'pgn-names', 'plan-hours', 'plan-days', 'own-rating', 'books', 'practice', 'games-from', 'studies', 'study-answers'] as const

export interface Backup {
  games: Game[]
  progress: Progress[]
  settings: Partial<Record<(typeof SETTINGS)[number], unknown>>
}

export function writeBackup(backup: Backup): string {
  return JSON.stringify({ app: APP, version: VERSION, ...backup })
}

type Fields = Record<string, unknown>
const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const optional = (v: unknown, test: (v: unknown) => boolean) => v === undefined || test(v)
const isEval = (v: unknown): v is Eval => v === null || (isObject(v) && isNumber(v.cp ?? v.mate))

function isPlayable(moves: string[]): boolean {
  const chess = new Chess()
  try {
    for (const san of moves) chess.replay(san)
    return true
  } catch {
    return false
  }
}

/** A file can come from anywhere, so nothing in it is trusted */
function isGame(g: unknown): g is Game {
  return (
    isObject(g) &&
    isText(g.id) && isText(g.opponent) &&
    ['lichess', 'chesscom', 'otb'].includes(g.source as string) &&
    ['classical', 'rapid', 'blitz', 'bullet', 'correspondence', 'unknown'].includes(g.speed as string) &&
    (g.color === 'white' || g.color === 'black') &&
    [0, 0.5, 1].includes(g.score as number) &&
    (g.playedAt === null || isNumber(g.playedAt)) &&
    optional(g.myRating, isNumber) && optional(g.opponentRating, isNumber) && optional(g.opening, isText) &&
    optional(g.control, (v) => isObject(v) && isNumber(v.base) && isNumber(v.increment)) &&
    optional(g.clocks, (v) => Array.isArray(v) && v.every((c) => c === null || isNumber(c))) &&
    optional(g.evals, (v) => Array.isArray(v) && v.every(isEval)) &&
    optional(g.best, (v) => isObject(v) && Object.values(v).every((m) => isText(m) && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(m))) &&
    optional(g.depth, (v) => [1, 2, 3].includes(v as number)) &&
    Array.isArray(g.moves) && g.moves.every(isText) && isPlayable(g.moves)
  )
}

/** Only known fields, whatever else the file has */
function cleanGame(g: Game): Game {
  const { id, source, playedAt, color, opponent, score, speed, myRating, opponentRating, opening, moves, clocks, control, evals, best, depth, url } = g
  return {
    id, source, playedAt, color, opponent, score, speed, myRating, opponentRating, opening, moves, clocks, depth,
    control: control && { base: control.base, increment: control.increment },
    evals: evals?.map((e) => e && ('mate' in e ? { mate: e.mate } : { cp: e.cp })),
    best,
    // A link to another site is not worth losing the game
    url: isGameLink(url) ? url : undefined,
  }
}

function isProgress(p: unknown): p is Progress {
  return isObject(p) && isText(p.id) && isNumber(p.due) && Number.isInteger(p.box) && (p.box as number) >= 0 && (p.box as number) < INTERVALS.length && optional(p.dropped, (v) => typeof v === 'boolean')
}

const isCount = (v: unknown, max: number) => isNumber(v) && v > 0 && v <= max
const VALID: Record<(typeof SETTINGS)[number], (v: unknown) => boolean> = {
  'user-lichess': isText,
  'user-chesscom': isText,
  'pgn-names': (v) => Array.isArray(v) && v.every(isText),
  'plan-hours': (v) => isCount(v, 40),
  'plan-days': (v) => isCount(v, 7) && Number.isInteger(v),
  'own-rating': (v) => v === null || isCount(v, 3500),
  books: (v) => Array.isArray(v) && v.every(isOwnBook),
  practice: isPractice,
  'games-from': isStartDate,
  studies: isText,
  'study-answers': isAnswers,
}

/** Null if this is no backup. Entries that make no sense are left out. */
export function readBackup(text: string): Backup | null {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(file) || file.app !== APP || file.version !== VERSION || !Array.isArray(file.games) || !Array.isArray(file.progress)) return null
  const settings = isObject(file.settings) ? file.settings : {}
  return {
    games: file.games.filter(isGame).map(cleanGame),
    progress: file.progress.filter(isProgress).map(({ id, box, due, dropped }) => ({ id, box, due, dropped })),
    settings: Object.fromEntries(SETTINGS.filter((k) => settings[k] !== undefined && VALID[k](settings[k])).map((k) => [k, settings[k]])),
  }
}

/** Of two states of a puzzle the one that was practised later counts */
export function newerProgress(known: ReadonlyMap<string, Progress>, incoming: Progress[]): Progress[] {
  return incoming.filter((p) => {
    const own = known.get(p.id)
    return !own || (!own.dropped && (p.dropped || p.due > own.due))
  })
}
