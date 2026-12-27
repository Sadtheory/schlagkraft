// Books and courses, kept by hand. Every title was checked with a publisher, shop or library before it was added.
// The levels are our own rough estimate, not a statement of the publishers.

import { PLANS, type Skill } from '../analysis/skills'
import { topicOf } from '../training/topics'
import type { Language } from '../state/i18n.svelte'

export type Topic = 'tactics' | 'endgame' | 'trades' | 'strategy'

export interface Material {
  title: string
  author: string
  /** publisher and year */
  published?: string
  kind: 'book' | 'course'
  /** the main topic first */
  topics: Topic[]
  language: Language | 'both'
  /** over-the-board rating */
  from: number
  to: number
  url?: string
}

export const MATERIAL: Material[] = [
  { title: 'Lichess Practice', author: 'Lichess', kind: 'course', topics: ['endgame'], language: 'both', from: 0, to: 1700, url: 'https://lichess.org/practice' },
  { title: 'Schach lernen, Stufe 2', author: 'Rob Brunia, Cor van Wijgerden', kind: 'book', topics: ['tactics'], language: 'de', from: 0, to: 1200 },
  { title: 'Schach lernen, Stufe 3 Vorausdenken', author: 'Cor van Wijgerden, Boris Friesen', published: '2019', kind: 'book', topics: ['tactics'], language: 'de', from: 1100, to: 1500 },
  { title: 'Schach lernen, Stufe 4', author: 'Rob Brunia, Cor van Wijgerden', kind: 'book', topics: ['tactics'], language: 'de', from: 1400, to: 1900 },
  { title: '100 Endspiele, die Sie kennen müssen', author: 'Jesús de la Villa', published: 'New in Chess 2017', kind: 'book', topics: ['endgame'], language: 'de', from: 1400, to: 2300 },
  { title: 'Everyone’s First Chess Workbook', author: 'Peter Giannatos', published: 'New in Chess 2021', kind: 'book', topics: ['tactics'], language: 'en', from: 0, to: 1100 },
  { title: '1001 Chess Exercises for Beginners', author: 'Franco Masetti, Roberto Messa', published: 'New in Chess 2012', kind: 'book', topics: ['tactics'], language: 'en', from: 1000, to: 1600 },
  { title: 'The Woodpecker Method', author: 'Axel Smith, Hans Tikkanen', published: 'Quality Chess', kind: 'book', topics: ['tactics'], language: 'en', from: 1600, to: 2400 },
  { title: 'Silman’s Complete Endgame Course', author: 'Jeremy Silman', published: 'Siles Press', kind: 'book', topics: ['endgame'], language: 'en', from: 0, to: 2000 },
  { title: '100 Endgames You Must Know', author: 'Jesús de la Villa', published: 'New in Chess', kind: 'book', topics: ['endgame'], language: 'en', from: 1400, to: 2300 },
  { title: 'Mittelspiel verstehen – mit Köpfchen', author: 'Atila Gajo Figura', published: 'Joachim Beyer Verlag 2022', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1300, to: 2000 },
  { title: 'Schachstrategie für Vereinsspieler', author: 'Herman Grooten', published: 'New in Chess 2014', kind: 'book', topics: ['strategy'], language: 'de', from: 1400, to: 2100 },
  { title: 'Schachstrategie', author: 'Karsten Müller, Alexander Markgraf', published: 'Joachim Beyer Verlag', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1700, to: 2400 },
  { title: 'Your Kingdom for My Horse: When to Exchange in Chess', author: 'Andrew Soltis', published: 'Batsford 2015', kind: 'book', topics: ['trades'], language: 'en', from: 1200, to: 2200 },
  { title: 'How to Reassess Your Chess', author: 'Jeremy Silman', published: 'Siles Press 2010', kind: 'book', topics: ['strategy', 'trades'], language: 'en', from: 1400, to: 2100 },
  { title: 'Chess Strategy for Club Players', author: 'Herman Grooten', published: 'New in Chess 2017', kind: 'book', topics: ['strategy'], language: 'en', from: 1400, to: 2100 },
  { title: 'Understanding Chess Exchanges', author: 'Amir Bagheri, Mohammad Reza Salehzadeh', published: 'Quality Chess 2024', kind: 'book', topics: ['trades'], language: 'en', from: 1700, to: 2500 },
]

const STRATEGY: ReadonlySet<Skill> = new Set<Skill>(['middlegame', 'quiet', 'transition', 'positionalMistake', 'badPawnMove', ...PLANS])

/** What to read about a weakness, null if practice helps more than a book */
export function topicFor(skill: Skill): Topic | null {
  return topicOf(skill) === 'badTrade' ? 'trades' : STRATEGY.has(skill) ? 'strategy' : null
}

/** Suitable material: first for the weaknesses, then for tactics and endgames, each in the chosen language first */
export function materialFor(rating: number, language: Language, weak: Topic[] = []): Material[] {
  const wanted: Topic[] = [...new Set<Topic>([...weak, 'tactics', 'endgame'])]
  const place = (m: Material) => wanted.findIndex((topic) => m.topics.includes(topic))
  const own = (m: Material) => m.language === 'both' || m.language === language
  // A book only about the topic comes before one that also covers it
  const main = (m: Material) => m.topics[0] === wanted[place(m)]
  return MATERIAL.filter((m) => rating >= m.from && rating < m.to && place(m) >= 0).sort(
    (a, b) => Number(place(a) >= weak.length) - Number(place(b) >= weak.length) || Number(own(b)) - Number(own(a)) || place(a) - place(b) || Number(main(b)) - Number(main(a)),
  )
}
