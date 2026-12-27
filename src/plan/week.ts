// The week somebody is working on, and what was practised since when.

import { SKILLS, type Skill } from '../analysis/skills'
import type { Plan, Session } from './plan'

/** The plan stays as it was at the first tick, although new games would change it */
export interface Week {
  version: typeof VERSION
  started: number
  plan: Plan
  /** keys of finished sessions */
  done: string[]
}

export interface Practice {
  skills: Partial<Record<Skill, { since: number; minutes: number }>>
  /** finished weeks, the latest last */
  weeks: { started: number; minutes: number; planned: number }[]
}

/** Raise it when `Plan` changes, then a stored week starts again */
export const VERSION = 1
const MAX_WEEKS = 104
export const NOTHING: Practice = { skills: {}, weeks: [] }

/** Every activity comes once a day at most */
export const keyOf = (day: number, { activity }: Session) => `${day} ${activity}`

/** Which measured skills a session is about. Long games and their review are about everything. */
export function skillsOf(session: Session, plan: Plan): Skill[] {
  switch (session.activity) {
    case 'tactics':
      return session.focus?.because.length ? session.focus.because : ['tacticalMistake']
    case 'own':
      return session.topic ? [session.topic] : []
    case 'strategy':
      return ['positionalMistake']
    case 'endgame':
      return [plan.phases.find((p) => p !== 'opening') ?? 'endgame']
    case 'openings':
      return ['opening']
    default:
      return []
  }
}

const minutesOf = (week: Week, only: (key: string) => boolean = () => true) =>
  week.plan.days.flatMap((day, i) => day.filter((s) => only(keyOf(i, s)))).reduce((sum, s) => sum + s.minutes, 0)
export const doneMinutes = (week: Week) => minutesOf(week, (key) => week.done.includes(key))

/** Ticks a session or takes the tick back. The first tick starts the week, without any tick there is none. */
export function toggle(week: Week | null, practice: Practice, plan: Plan, day: number, session: Session, now: number): { week: Week | null; practice: Practice } {
  const key = keyOf(day, session)
  const old = week ?? { version: VERSION, started: now, plan, done: [] }
  const undo = old.done.includes(key)
  const done = undo ? old.done.filter((k) => k !== key) : [...old.done, key]
  const skills = { ...practice.skills }
  for (const skill of skillsOf(session, old.plan)) {
    const minutes = (skills[skill]?.minutes ?? 0) + (undo ? -session.minutes : session.minutes)
    if (minutes > 0) skills[skill] = { since: skills[skill]?.since ?? now, minutes }
    else delete skills[skill]
  }
  return { week: done.length ? { ...old, done } : null, practice: { ...practice, skills } }
}

export function finish(week: Week, practice: Practice): Practice {
  return { ...practice, weeks: [...practice.weeks, { started: week.started, minutes: doneMinutes(week), planned: minutesOf(week) }].slice(-MAX_WEEKS) }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Backups can come from anywhere */
export function isPractice(v: unknown): v is Practice {
  return (
    isObject(v) && isObject(v.skills) && Array.isArray(v.weeks) && v.weeks.length <= MAX_WEEKS &&
    Object.entries(v.skills).every(([skill, p]) => (SKILLS as readonly string[]).includes(skill) && isObject(p) && isAmount(p.since) && isAmount(p.minutes)) &&
    v.weeks.every((w) => isObject(w) && isAmount(w.started) && isAmount(w.minutes) && isAmount(w.planned))
  )
}

/** Joins the practice of two devices. Loading the same file twice changes nothing. */
export function mergePractice(known: Practice, incoming: Practice): Practice {
  const skills = { ...known.skills }
  for (const [skill, p] of Object.entries(incoming.skills) as [Skill, { since: number; minutes: number }][]) {
    const own = skills[skill]
    skills[skill] = own ? { since: Math.min(own.since, p.since), minutes: Math.max(own.minutes, p.minutes) } : p
  }
  const weeks = [...known.weeks, ...incoming.weeks.filter((w) => !known.weeks.some((k) => k.started === w.started))]
  return { skills, weeks: weeks.sort((a, b) => a.started - b.started).slice(-MAX_WEEKS) }
}
