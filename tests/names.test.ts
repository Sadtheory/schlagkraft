import { describe, expect, it } from 'vitest'
import { SKILLS } from '../src/analysis/skills'
import { nameAs, openingName } from '../src/components/names'
import { GERMAN } from '../src/components/opening-names'
import openings from '../src/analysis/openings.json'
import { CHOICES } from '../src/analysis/style'
import { language } from '../src/state/i18n.svelte'

describe('nameAs', () => {
  it('never lists a bare mistake as a strength', () => {
    for (const s of SKILLS) {
      // Names with a mistake in them need a word that turns them round
      const name = nameAs(s, 'strength')
      if (/Fehler|falsch|übersehen|verpasst|zugelassen|eingestellt|geschwächt|vernachlässigt/i.test(name)) expect(name).toMatch(/wenig|selten/i)
    }
  })

  it('turns saved games round for weaknesses', () => {
    expect(nameAs('savedGame', 'weakness')).toBe('Verlorene Partien selten gerettet')
    expect(nameAs('badTrade', 'weakness')).toBe('Falscher Abtausch')
    expect(nameAs('bishopForKnight', 'weakness')).toBe('Falscher Abtausch (Läufer gegen Springer)')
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
