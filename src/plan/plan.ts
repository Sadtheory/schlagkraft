// Turns the available time and the tactical profile into a week of training. Fixed rules, no randomness.

import type { OpeningResult } from '../analysis/openings'
import type { Profile, SkillResult } from '../analysis/profile'
import { OPENING_AREAS, parentOf, PLANS, TRADE_CHOICES, type Skill } from '../analysis/skills'
import { ENDGAMES, TRADES } from '../analysis/subareas'
import { leversOf } from './level'
import { readingOf, type OwnBook } from './reading'
import { mostFrequent, topicOf } from '../training/topics'
import type { Topic } from './material'

/** Keys of Lichess puzzle themes, as in https://lichess.org/training/fork */
export type Theme = 'mateIn1' | 'mateIn2' | 'mateIn3' | 'hangingPiece' | 'fork' | 'defensiveMove' | 'kingsideAttack' | 'pin' | 'discoveredAttack' | 'capturingDefender' | 'sacrifice' | 'intermezzo' | 'mix'
export type EndgameTheme = 'pawnEndgame' | 'rookEndgame' | 'bishopEndgame' | 'knightEndgame' | 'queenEndgame' | 'queenRookEndgame' | 'endgame'
/** Lichess serves puzzles around the own puzzle rating, "easier" is 300 points below */
export type Difficulty = 'easier' | 'normal'

export interface Focus {
  theme: Theme
  difficulty: Difficulty
  /** weaknesses that led to this theme, empty for the mix */
  because: Skill[]
}

/** own: puzzles from the user's own mistakes, strategy: only with a book about it */
export type Activity = 'tactics' | 'own' | 'play' | 'review' | 'strategy' | 'endgame' | 'openings'

export interface Session {
  activity: Activity
  minutes: number
  /** only for tactics */
  focus?: Focus
  /** only for own mistakes */
  topic?: Skill
  /** only for games: base time in minutes and increment in seconds */
  clock?: string
  /** the own book to go on with. Endgames and openings have their other exercises besides. */
  book?: OwnBook
}

export interface Plan {
  days: Session[][]
  focuses: Focus[]
  endgame: EndgameTheme
  /** weak endgame or opening phase that only gets more time */
  phases: Skill[]
  /** weaknesses that call for a habit rather than for exercises, the largest first */
  habits: Skill[]
  /** the most frequent kind of mistake, whether or not others make it as often. Null without own mistakes. */
  frequent: Skill | null
  /** without a proven weakness the plan works on what separates the player from the next level */
  aim: 'weakness' | 'level' | null
  /** openings to repeat first */
  openings: OpeningResult[]
}

/** General split of training time. It is a rule of thumb, only the shifts by weaknesses are measured. */
const SHARES: Record<Activity, number> = { play: 0.35, tactics: 0.25, own: 0.1, review: 0.1, strategy: 0, endgame: 0.1, openings: 0.1 }
/** As long as no own mistakes are known */
const SHARES_WITHOUT_OWN: typeof SHARES = { ...SHARES, tactics: 0.3, own: 0, review: 0.15 }
/** Taken from games and from tactics as soon as there is a book about strategy */
const STRATEGY_SHIFT = 0.05
/** Each weakness moves this share from playing to its activity ... */
const WEAKNESS_SHIFT = 0.05
/** ... at most twice for one activity and three times in total */
const MAX_SHIFTS = 3
/** Longest possible games of 40 moves, both sides together, with a few minutes to settle */
const GAMES = [
  { clock: '30+20', minutes: 90 },
  { clock: '15+10', minutes: 45 },
  { clock: '10+5', minutes: 30 },
]
const STEP = 5
/** Shorter units are not worth the start */
const MIN_UNIT = 10
const MAX_UNIT = 30
/** From this ratio on, or without it, puzzles start below the own level */
const EASY_FROM = 1.3

const round = (minutes: number) => Math.round(minutes / STEP) * STEP

/** Skills trained with puzzles. The rest is trained in other ways. */
function themeOf(skill: Skill, rating: number): Theme | null {
  switch (skill) {
    case 'midMate':
    case 'missedMate':
    case 'allowedMate':
      return rating < 1300 ? 'mateIn1' : rating < 1800 ? 'mateIn2' : 'mateIn3'
    case 'midMaterial':
    case 'midPawnLost':
    case 'midPawnMissed':
    case 'missedCapture':
    case 'hungPiece':
      return 'hangingPiece'
    case 'midFork':
    case 'missedFork':
    case 'allowedFork':
      return 'fork'
    case 'savedGame':
    case 'defence':
      return 'defensiveMove'
    case 'attack':
      return 'kingsideAttack'
    case 'midPin':
      return 'pin'
    case 'midDiscovered':
      return 'discoveredAttack'
    case 'midDefender':
      return 'capturingDefender'
    case 'midSacrifice':
      return 'sacrifice'
    case 'midCounter':
      return 'intermezzo'
    case 'midRecapture':
    case 'midCheck':
    case 'midCapture':
    case 'midMissed':
    case 'midAllowed':
    case 'tacticalMistake':
      return 'mix'
    default:
      return null
  }
}

/** At any depth: a pawn hung is part of the other captures and of the tactical mistakes */
function isPartOf(skill: Skill, group: Skill): boolean {
  const parent = parentOf(skill)
  return parent !== null && (parent === group || isPartOf(parent, group))
}

/** How much a skill is off, 2 is twice as bad as typical */
const badness = (s: SkillResult) => (s.skill === 'savedGame' ? 1 / Math.max(0.1, s.likely!) : s.likely!)

/** One theme per kind of weakness, the largest first. Missing and allowing the same pattern need the same practice. */
export function focusesOf(skills: SkillResult[], rating: number): Focus[] {
  const focuses: Focus[] = []
  const weak = skills.filter((s) => s.verdict === 'weakness')
  for (const s of [...weak].sort((a, b) => badness(b) - badness(a))) {
    // A weak motif says more than the group it belongs to
    const theme = !weak.some((other) => isPartOf(other.skill, s.skill)) ? themeOf(s.skill, rating) : null
    if (!theme) continue
    const known = focuses.find((f) => f.theme === theme)
    if (known) known.because.push(s.skill)
    else focuses.push({ theme, difficulty: badness(s) >= EASY_FROM ? 'easier' : 'normal', because: [s.skill] })
  }
  return focuses
}

/** Own books that are read in the time for strategy */
const STRATEGY_TOPICS: Topic[] = ['strategy', 'trades', 'practice']

const HABITS: Skill[] = ['timeTrouble', 'hasty', 'wastedWin', 'middlegame', 'quiet', 'transition', 'positionalMistake', 'badTrade', ...TRADE_CHOICES, ...TRADES, 'badPawnMove', ...PLANS, ...OPENING_AREAS]
/** More habits at once are not realistic */
const MAX_HABITS = 3
/** Weaknesses practised with own mistakes in one week */
const MAX_TOPICS = 2

/** Lichess has no puzzles for mixed material, those come from all endgames */
const ENDGAME_THEMES: Partial<Record<Skill, EndgameTheme>> = {
  pawnEndgame: 'pawnEndgame', rookEndgame: 'rookEndgame', bishopEndgame: 'bishopEndgame', knightEndgame: 'knightEndgame', queenEndgame: 'queenEndgame', queenRookEndgame: 'queenRookEndgame',
}

const MIX: Focus = { theme: 'mix', difficulty: 'normal', because: [] }

/** Two units on weaknesses, then one mix, because in a game nobody says which pattern to look for */
function focusAt(focuses: Focus[], unit: number): Focus {
  if (!focuses.length || unit % 3 === 2) return MIX
  return focuses[(Math.floor(unit / 3) * 2 + (unit % 3)) % focuses.length]
}

/** Puts the own books where their topic fits. Several about the same topic take turns. */
function addBooks(sessions: Session[], books: OwnBook[], focuses: Focus[]): void {
  const tactics = readingOf(books, ['tactics'])
  const units = sessions.filter((s) => s.activity === 'tactics')
  if (tactics.length) {
    let turn = 0
    for (const [i, s] of units.entries()) {
      // Books are mixed enough, so in turn with them only the weaknesses are left for Lichess
      const reading = !focuses.length || i % 2 === 0
      if (reading) s.book = tactics[turn++ % tactics.length]
      if (!focuses.length || (reading && units.length > 1)) delete s.focus
      else s.focus = focuses[Math.floor(i / 2) % focuses.length]
    }
  }
  for (const [activity, list] of [['strategy', readingOf(books, STRATEGY_TOPICS)], ['endgame', readingOf(books, ['endgame'])], ['openings', readingOf(books, ['openings'])]] as const) {
    if (list.length) for (const [i, s] of sessions.filter((s) => s.activity === activity).entries()) s.book = list[i % list.length]
  }
}

/** The fewest hours from which on the plan has a long game on the same number of days, null if even `max` are not enough */
export function hoursForGame(from: number, max: number, dayCount: number, profile: Profile | null, books: OwnBook[] = []): number | null {
  for (let hours = Math.ceil(from * 2) / 2; hours <= max; hours += 0.5) {
    if (buildPlan(hours, dayCount, profile, books).days.flat().some((s) => s.activity === 'play')) return hours
  }
  return null
}

export function buildPlan(hours: number, dayCount: number, profile: Profile | null, books: OwnBook[] = []): Plan {
  const rating = profile?.rating ?? 1500
  const proven = (profile?.skills ?? []).some((s) => s.verdict === 'weakness')
  const levers = proven ? [] : leversOf(profile).map((l) => l.skill)
  const skills = (profile?.skills ?? []).map((s): SkillResult => (levers.includes(s.skill) ? { ...s, verdict: 'weakness' } : s))
  const focuses = focusesOf(skills, rating)
  const total = Math.max(dayCount * MIN_UNIT, round(hours * 60))
  const weaknesses = skills.filter((s) => s.verdict === 'weakness').sort((a, b) => badness(b) - badness(a)).map((s) => s.skill)
  // A weak area says more than the phase it belongs to
  const precise = weaknesses.filter((s) => !weaknesses.some((other) => isPartOf(other, s)))
  // Two skills count missed trades by different rules, one habit is enough for both
  const habits = precise.filter((s) => HABITS.includes(s) && !(s === 'missedTrade' && precise.includes('midTradeMissed')))
  const openings = (profile?.openings ?? []).filter((o) => o.verdict === 'weakness').sort((a, b) => a.difference - b.difference)
  const endgames = precise.filter((s) => s === 'endgame' || (ENDGAMES as readonly Skill[]).includes(s))

  // Weaknesses without puzzles on Lichess are practised with the own mistakes, besides the most frequent mistake
  const frequent = mostFrequent(profile?.skills ?? [])
  const weakTopics = [...new Set(habits.map(topicOf))].slice(0, MAX_TOPICS)
  const topics = [...new Set([...weakTopics, ...(frequent ? [frequent] : [])])]

  const target: Record<Activity, number> = { ...(topics.length ? SHARES : SHARES_WITHOUT_OWN) }
  if (readingOf(books, STRATEGY_TOPICS).length) {
    target.strategy = 2 * STRATEGY_SHIFT
    target.play -= STRATEGY_SHIFT
    target.tactics -= STRATEGY_SHIFT
  }
  const wishes: Record<'tactics' | 'endgame' | 'openings' | 'own', number> = {
    tactics: focuses.length,
    endgame: endgames.length,
    openings: openings.length + precise.filter((s) => s === 'opening' || parentOf(s) === 'opening').length,
    own: weakTopics.length,
  }
  let shifts = 0
  // First every activity with a weakness once, then those with several again
  for (const round of [1, 2]) {
    for (const activity of ['own', 'tactics', 'endgame', 'openings'] as const) {
      if (wishes[activity] < round || shifts === MAX_SHIFTS) continue
      target[activity] += WEAKNESS_SHIFT
      target.play -= WEAKNESS_SHIFT
      shifts++
    }
  }

  const free = Array.from({ length: dayCount }, (_, i) => STEP * (Math.floor(total / STEP / dayCount) + (i < (total / STEP) % dayCount ? 1 : 0)))
  const days: Session[][] = free.map(() => [])

  // Games need the longest stretch, so they are placed first. The longest that fits is the best practice.
  const playing = target.play * total
  const shortest = Math.min(...free)
  const game = GAMES.find((g) => g.minutes <= shortest && g.minutes <= playing * 1.3)
  if (game) {
    const count = Math.min(dayCount, Math.max(1, Math.round(playing / game.minutes)))
    for (let i = 0; i < count; i++) {
      const day = Math.floor((i * dayCount) / count)
      // A few minutes that are left over go to the game
      const minutes = free[day] - game.minutes < MIN_UNIT ? free[day] : game.minutes
      days[day].push({ activity: 'play', minutes, clock: game.clock })
      free[day] -= minutes
    }
  }

  // The rest of the time is shared out in the same proportions
  const others = (['tactics', 'own', 'review', 'strategy', 'endgame', 'openings'] as const).filter((a) => target[a] > 0)
  const sum = others.reduce((s, a) => s + target[a], 0)
  const rest = free.reduce((s, m) => s + m, 0)
  const left = Object.fromEntries(others.map((a) => [a, (target[a] / sum) * rest])) as Record<(typeof others)[number], number>
  let unit = 0
  for (const [i, sessions] of days.entries()) {
    const daysLeft = free.slice(i).filter((m) => m > 0).length
    const add = (activity: (typeof others)[number], wanted: number) => {
      let minutes = Math.min(free[i], Math.max(MIN_UNIT, round(wanted)))
      if (free[i] - minutes < MIN_UNIT) minutes = free[i]
      sessions.push({ activity, minutes, ...(activity === 'tactics' ? { focus: focusAt(focuses, unit++) } : {}) })
      free[i] -= minutes
      left[activity] -= minutes
    }
    // A little tactics on every day works better than a lot on one
    if (free[i] > 0) add('tactics', left.tactics / daysLeft)
    while (free[i] > 0) {
      const unused = others.filter((a) => !sessions.some((s) => s.activity === a))
      if (unused.length) {
        const next = unused.reduce((a, b) => (left[b] > left[a] ? b : a))
        add(next, unused.length === 1 ? free[i] : Math.min(MAX_UNIT, left[next]))
      } else {
        const longest = sessions.filter((s) => s.activity !== 'play').reduce((a, b) => (left[b.activity as 'tactics'] > left[a.activity as 'tactics'] ? b : a))
        longest.minutes += free[i]
        left[longest.activity as 'tactics'] -= free[i]
        free[i] = 0
      }
    }
    // Warm up with tactics, then play, then look at the game
    const order: Activity[] = ['tactics', 'own', 'play', 'review', 'strategy', 'endgame', 'openings']
    sessions.sort((a, b) => order.indexOf(a.activity) - order.indexOf(b.activity))
  }
  // The longest units go to the weaknesses, which come first in the list
  const own = days.flat().filter((s) => s.activity === 'own')
  for (const [i, s] of own.sort((a, b) => b.minutes - a.minutes).entries()) s.topic = topics[i % topics.length]
  addBooks(days.flat(), books, focuses)
  const usual = rating < 1500 ? 'pawnEndgame' : 'rookEndgame'
  const endgame = !endgames.length || endgames[0] === 'endgame' ? usual : (ENDGAME_THEMES[endgames[0]] ?? 'endgame')
  const phases = [...endgames.slice(0, 1), ...precise.filter((s) => s === 'opening')]
  return { days, focuses, endgame, phases, habits: habits.slice(0, MAX_HABITS), frequent, aim: proven ? 'weakness' : levers.length ? 'level' : null, openings }
}
