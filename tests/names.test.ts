import { describe, expect, it } from 'vitest'
import { SKILLS } from '../src/analysis/skills'
import { abilityInList, abilityName, mistakeName, openingName } from '../src/components/names'
import { counted } from '../src/components/rates'
import { GERMAN } from '../src/components/opening-names'
import openings from '../src/analysis/openings.json'
import { CHOICES } from '../src/analysis/style'
import { language } from '../src/state/i18n.svelte'

describe('names of skills', () => {
  const MISTAKE = /fehler|falsch|übersehen|verpasst|zugelassen|eingestellt|geschwächt|vernachlässigt|vergeben|nicht|mistake|missed|wrong|bad |hung|allowed|wasted|weakened|neglected/i

  it('names an ability wherever a strength can stand next to it, in both languages', () => {
    const before = language.current
    for (const chosen of ['de', 'en'] as const) {
      language.current = chosen
      for (const s of SKILLS) for (const name of [abilityName(s), abilityInList(s)]) expect(name, s).not.toMatch(MISTAKE)
      // The same name twice would leave it open which one is meant
      const names = SKILLS.map(abilityInList)
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([])
    }
    language.current = before
  })

  it('names the mistake where mistakes are counted', () => {
    expect(mistakeName('savedGame')).toBe('Verlorene Partien selten gerettet')
    expect(mistakeName('wastedWin')).toBe('Gewinnstellung vergeben')
    expect(mistakeName('bishopForKnight')).toBe('Falscher Abtausch (Läufer gegen Springer)')
    expect(mistakeName('midPawnTrade')).toBe('Fehler beim Bauerntausch')
    expect([counted('hasty', 9), counted('wastedWin', 1), counted('savedGame', 2)]).toEqual(['9 Fehler', '1 vergebener Gewinn', '2 gerettete Partien'])
  })
})

describe('opening names', () => {
  const all = [...new Set([...openings.names, ...Object.values(CHOICES).flatMap((c) => Object.keys(c.openings))])]

  it('has a German name for every opening of the list, and no two alike', () => {
    expect(all.filter((name) => !GERMAN[name])).toEqual([])
    expect(new Set(Object.values(GERMAN)).size).toBe(Object.keys(GERMAN).length)
    // Nothing that is no longer on the list
    expect(Object.keys(GERMAN).filter((name) => !all.includes(name))).toEqual([])
    for (const name of Object.values(GERMAN)) expect(name).not.toMatch(/Defense|Opening|Game|Attack|Accepted|Declined|Pawn/)
  })

  it('follows the language of the page', () => {
    const before = language.current
    language.current = 'de'
    expect(openingName({ name: 'Ruy Lopez', color: 'white' })).toBe('Spanische Partie mit Weiß')
    language.current = 'en'
    expect(openingName({ name: 'Ruy Lopez', color: 'white' })).toBe('Ruy Lopez as White')
    language.current = before
  })
})
