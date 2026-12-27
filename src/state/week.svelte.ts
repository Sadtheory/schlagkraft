import type { Plan, Session } from '../plan/plan'
import { finish, isPractice, mergePractice, NOTHING, toggle, VERSION, type Practice, type Week } from '../plan/week'
import { readStored, writeStored } from './stored'

class WeekState {
  /** null before the first tick */
  current = $state.raw<Week | null>(null)
  practice = $state.raw<Practice>(NOTHING)

  constructor() {
    const week = readStored<Week | null>('week', null)
    if (week?.version === VERSION) this.current = week
    const practice = readStored<unknown>('practice', NOTHING)
    if (isPractice(practice)) this.practice = practice
  }

  #set(week: Week | null, practice: Practice): void {
    this.current = week
    this.practice = practice
    writeStored('week', week)
    writeStored('practice', practice)
  }

  toggle(plan: Plan, day: number, session: Session): void {
    const next = toggle(this.current, this.practice, plan, day, session, Date.now())
    this.#set(next.week, next.practice)
  }

  finish(): void {
    if (this.current) this.#set(null, finish(this.current, this.practice))
  }

  restore(practice: Practice): void {
    this.#set(this.current, mergePractice(this.practice, practice))
  }
}

export const week = new WeekState()
