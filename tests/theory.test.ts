import { expect, it } from 'vitest'
import { needsTheory, THEORY_FROM } from '../src/plan/theory'

it('recommends opening theory only from a certain level on', () => {
  expect(THEORY_FROM).toBe(1720)
  expect([1400, 1719, 1720, 2300].map((rating) => needsTheory({ rating }))).toEqual([false, false, true, true])
  expect(needsTheory(null)).toBe(false)
})
