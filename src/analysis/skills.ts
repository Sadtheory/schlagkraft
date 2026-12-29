// Everything that is measured in a single game and compared with other players. One rule per skill.

import type { Game } from '../model/game'
import { Chess } from './chess'
import { placementOf, type OpeningBook } from './openings'
import { ideaOf, isLever, opensKing, weakensPawns, type Idea } from './plans'
import { positionsOf } from './positions'
import { reviewGame } from './review'
import { endgameOf, ENDGAMES, kingInCentre, neglectsDevelopment, pawnMove, situationOf, tradeOf, TRADES } from './subareas'
import { MOTIFS, tacticsOf, type CaptureTheme, type MistakeKind, type TacticalError, type Theme } from './tactics'

export const OPENING_AREAS = ['development', 'kingInCentre', 'centrePawns', 'flankPawns', 'inBook', 'afterBook'] as const
export const SITUATIONS = ['attack', 'defence', 'quiet', 'transition'] as const
export const KINDS = ['tacticalMistake', 'positionalMistake', 'badTrade', 'badPawnMove'] as const
export const THEMES = ['midMate', 'midMaterial', 'midFork', 'midPin', 'midDiscovered', 'midRecapture', 'midCheck', 'midCapture'] as const
export const CAPTURES = ['midPawnLost', 'midPawnMissed', 'midDefender', 'midSacrifice', 'midCounter'] as const
/** Mistakes with trades besides a wrong trade of pieces, which is split into `TRADES` */
export const TRADE_CHOICES = ['midTradeAllowed', 'midTradeMissed', 'midPawnTrade'] as const
export const SIDES = ['midMissed', 'midAllowed'] as const
export const PLANS = ['missedPlan', 'missedLever', 'badLever', 'missedPawnPush', 'missedFile', 'missedOutpost', 'missedTrade', 'weakenedPawns', 'weakenedKing'] as const
export const PHASES = ['opening', ...OPENING_AREAS, 'middlegame', ...SITUATIONS, ...KINDS, ...THEMES, ...CAPTURES, ...SIDES, ...TRADE_CHOICES, ...TRADES, ...PLANS, 'endgame', ...ENDGAMES] as const
export const TIMES = ['timeTrouble', 'hasty', 'wastedWin', 'savedGame'] as const
export const SKILLS = [...MOTIFS, ...PHASES, ...TIMES] as const
export type Skill = (typeof SKILLS)[number]
export type Area = 'tactics' | 'phases' | 'time'

export function areaOf(skill: Skill): Area {
  if ((PHASES as readonly string[]).includes(skill)) return 'phases'
  return (TIMES as readonly string[]).includes(skill) ? 'time' : 'tactics'
}

/** The phase or area that a smaller one belongs to, null for everything else */
export function parentOf(skill: Skill): 'opening' | 'middlegame' | 'tacticalMistake' | 'midCapture' | 'badTrade' | 'endgame' | null {
  const within = (list: readonly string[]) => list.includes(skill)
  return within(OPENING_AREAS) ? 'opening' : within(SITUATIONS) || within(KINDS) || within(PLANS) ? 'middlegame' : within(THEMES) || within(SIDES) ? 'tacticalMistake' : within(CAPTURES) ? 'midCapture' : within(TRADES) || within(TRADE_CHOICES) ? 'badTrade' : within(ENDGAMES) ? 'endgame' : null
}

/** For most skills fewer cases are better. Saving a lost game is the exception. */
export const MORE_IS_BETTER: ReadonlySet<Skill> = new Set(['savedGame'])

export interface Observation {
  /** how often it could have happened: own moves, trades, mates on the board or games */
  exposure: number
  events: TacticalError[]
}

/** Less than this share of the starting time is time trouble */
const TROUBLE = 0.1
/** A move is hasty with at least this share of the time left ... */
const PLENTY = 0.3
/** ... after the first moves ... */
const HASTY_FROM_PLY = 20
/** ... in at most a hundredth of the starting time, but between one and ten seconds */
const hastySeconds = (base: number) => Math.max(1, Math.min(10, base / 100))
/** The first own moves after the opening list ends */
const AFTER_BOOK_MOVES = 5
const KIND_SKILLS: Record<MistakeKind, (typeof KINDS)[number]> = { tactical: 'tacticalMistake', trade: 'badTrade', pawn: 'badPawnMove', positional: 'positionalMistake' }
type EvenTrade = 'pieceTrade' | 'pawnTrade'
const THEME_SKILLS: Record<Exclude<Theme, CaptureTheme>, (typeof THEMES)[number]> = { mate: 'midMate', material: 'midMaterial', fork: 'midFork', pin: 'midPin', discovered: 'midDiscovered', recapture: 'midRecapture', check: 'midCheck' }
type CaptureSkill = (typeof CAPTURES)[number]
/** The frequent theme is split by who had the chance */
const CAPTURE_SKILLS: Record<Exclude<CaptureTheme, EvenTrade>, Record<'missed' | 'allowed', CaptureSkill>> = {
  pawnWin: { missed: 'midPawnMissed', allowed: 'midPawnLost' },
  defender: { missed: 'midDefender', allowed: 'midDefender' },
  sacrifice: { missed: 'midSacrifice', allowed: 'midSacrifice' },
  counter: { missed: 'midCounter', allowed: 'midCounter' },
}

/** The kind of capture behind a mistake, null if it is another motif */
function captureOf(mistake: TacticalError | undefined): CaptureSkill | null {
  if (!mistake?.theme || !mistake.side || !(mistake.theme in CAPTURE_SKILLS)) return null
  return CAPTURE_SKILLS[mistake.theme as keyof typeof CAPTURE_SKILLS][mistake.side]
}

/** What went wrong with a trade, null for a wrong trade of pieces and for everything else */
function tradeChoiceOf(mistake: TacticalError | undefined): (typeof TRADE_CHOICES)[number] | null {
  if (mistake?.theme === 'pawnTrade') return 'midPawnTrade'
  if (mistake?.theme !== 'pieceTrade') return null
  return mistake.side === 'missed' ? 'midTradeMissed' : 'midTradeAllowed'
}
/** What was missed, by the idea of the better move */
const MISSED: Record<Idea, (typeof PLANS)[number]> = { regroup: 'missedPlan', lever: 'missedLever', pawnPush: 'missedPawnPush', openFile: 'missedFile', outpost: 'missedOutpost', trade: 'missedTrade' }
const KIND_LIST = Object.entries(KIND_SKILLS)
const THEME_LIST = Object.entries(THEME_SKILLS)
const MISSED_LIST = Object.entries(MISSED)
/** Winning chances at which a game counts as won, for the other side as lost */
const WON = 85

export const observationCache = new WeakMap<Game, Record<Skill, Observation>>()
/** Without the opening list the result is incomplete, so it is kept apart */
const withoutBook = new WeakMap<Game, Record<Skill, Observation>>()

/** Counts all skills in an analysed game. Without the opening list everything about theory stays empty. */
export function observe(game: Game, book: OpeningBook | null = null): Record<Skill, Observation> {
  const cache = book ? observationCache : withoutBook
  // With the list there is more, never less
  const known = cache.get(game) ?? observationCache.get(game)
  if (known) return known
  const all = Object.fromEntries(SKILLS.map((s) => [s, { exposure: 0, events: [] }])) as unknown as Record<Skill, Observation>
  const tactics = tacticsOf(game)
  for (const m of MOTIFS) all[m] = { exposure: m === 'missedMate' ? tactics.mateChances : tactics.moves, events: tactics.errors.filter((e) => e.motif === m) }

  const moves = reviewGame(game)
  // A slower win is a missed mate, but no mistake in the other senses
  const mistakes = new Map(tactics.errors.map((e) => [e.ply, e]))
  const white = game.color === 'white'
  const base = game.control?.base ?? game.clocks?.[white ? 0 : 1] ?? null
  const fens = moves.length ? positionsOf(game) : []
  const inBook = (ply: number) => ply < 2 || book?.positions[placementOf(fens[ply])] !== undefined
  const lastBook = moves.reduce((last, m) => (inBook(m.ply) ? m.ply : last), -1)
  for (const move of moves) {
    const mistake = move.kind === 'mistake' || move.kind === 'blunder' ? mistakes.get(move.ply) : undefined
    const count = (skill: Skill, applies = true) => {
      all[skill].exposure++
      if (applies && mistake) all[skill].events.push(mistake)
    }
    count(move.phase)
    const fen = fens[move.ply]
    if (move.phase === 'opening') {
      const played = mistake ? new Chess(fen).move(mistake.played) : null
      count('development', played !== null && neglectsDevelopment(fen, played))
      count('centrePawns', played !== null && pawnMove(played) === 'centre')
      count('flankPawns', played !== null && pawnMove(played) === 'flank')
      if (kingInCentre(fen, move.ply, white)) count('kingInCentre')
      if (book && move.ply <= lastBook) count('inBook')
    } else if (move.phase === 'middlegame') {
      count(situationOf(fen, white))
      for (const [kind, skill] of KIND_LIST) count(skill, mistake?.kind === kind)
      for (const [theme, skill] of THEME_LIST) count(skill, mistake?.theme === theme)
      const capture = captureOf(mistake)
      count('midCapture', capture !== null)
      for (const skill of CAPTURES) count(skill, capture === skill)
      const tactical = mistake?.kind === 'tactical'
      count('midMissed', tactical && mistake.side === 'missed')
      count('midAllowed', tactical && mistake.side === 'allowed')
      const choice = tradeChoiceOf(mistake)
      for (const skill of TRADE_CHOICES) count(skill, choice === skill)
      // Measured by the trades of the same kind, because looking for them is no mistake
      const badTrade = mistake?.kind === 'trade' && !mistake.theme
      const trade = tradeOf(fen, game.moves[move.ply], badTrade ? undefined : (game.moves[move.ply + 1] ?? ''))
      if (trade) count(trade, badTrade)
      // With a tactical motif the plan was not the problem
      const planning = mistake && !mistake.motif ? mistake : undefined
      const played = planning ? new Chess(fen).move(planning.played) : null
      const idea = planning?.better ? ideaOf(new Chess(fen).move(planning.better)) : null
      for (const [name, skill] of MISSED_LIST) count(skill, idea === name)
      count('badLever', played !== null && isLever(played))
      count('weakenedPawns', played !== null && weakensPawns(played))
      count('weakenedKing', played !== null && opensKing(played))
    } else count(endgameOf(fen))
    if (book && move.ply > lastBook && move.ply <= lastBook + 2 * AFTER_BOOK_MOVES) count('afterBook')

    const before = move.ply < 2 ? base : game.clocks?.[move.ply - 2]
    if (!base || before == null || move.clock === undefined) continue
    count('timeTrouble', before <= TROUBLE * base)
    // Without the increment the time spent on a move is unknown
    if (game.control) count('hasty', move.ply >= HASTY_FROM_PLY && before >= PLENTY * base && before - move.clock + game.control.increment <= hastySeconds(base))
  }

  const event = (ply: number): TacticalError => mistakes.get(ply) ?? { ply, motif: null, kind: 'positional', played: game.moves[ply] }
  const won = moves.findIndex((m) => m.chances >= WON)
  if (won >= 0) {
    const worst = moves.slice(won).reduce((a, b) => (b.loss > a.loss ? b : a))
    all.wastedWin = { exposure: 1, events: game.score < 1 ? [event(worst.ply)] : [] }
  }
  const lost = moves.find((m) => m.chances <= 100 - WON)
  if (lost) all.savedGame = { exposure: 1, events: game.score > 0 ? [event(lost.ply)] : [] }

  cache.set(game, all)
  return all
}
