import { describe, expect, it } from 'vitest'
import { compared, shownRate } from '../src/components/rates'

describe('compared', () => {
  it('says in words how a ratio compares', () => {
    expect([0, 0.7, 1.02, 1.2, 2.4, 3.1].map(compared)).toEqual([
      'bisher nie', '30 % seltener als andere', 'so oft wie andere', '20 % öfter als andere', 'mindestens doppelt so oft wie andere', 'mehr als dreimal so oft wie andere',
    ])
  })
})

describe('shownRate', () => {
  it('gives percentages, with one decimal for small numbers', () => {
    const plain = (...args: Parameters<typeof shownRate>) => Object.values(shownRate(...args)).map((v) => v.replace(/\s/g, ' '))
    expect(plain({ own: 0.18, typical: 0.1, per: 'game' }, 'hungPiece')).toEqual(['18 %', '10 %', 'der Partien'])
    expect(plain({ own: 0.019, typical: 0.034, per: 'game' }, 'midMate')).toEqual(['1,9 %', '3,4 %', 'der Partien'])
    expect(plain({ own: 0.1, typical: 0.06, per: 'chance' }, 'rookTrade')).toEqual(['10 %', '6 %', 'der Turmtausche'])
  })
})
