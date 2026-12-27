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
  /** the same book in the other language */
  translation?: string
  /** over-the-board rating */
  from: number
  to: number
  url?: string
}

/** Inside a topic the most recommended first, whatever the language */
export const MATERIAL: Material[] = [
  { title: 'Everyone’s First Chess Workbook', author: 'Peter Giannatos', published: 'New in Chess 2021', kind: 'book', topics: ['tactics'], language: 'en', from: 0, to: 1000 },
  { title: '1001 Chess Exercises for Beginners', author: 'Franco Masetti, Roberto Messa', published: 'New in Chess 2012', kind: 'book', topics: ['tactics'], language: 'en', from: 1000, to: 1450 },
  { title: '1001 Chess Exercises for Club Players', author: 'Frank Erwich', published: 'New in Chess 2024', kind: 'book', topics: ['tactics'], language: 'en', from: 1450, to: 2000 },
  { title: 'The Woodpecker Method', author: 'Axel Smith, Hans Tikkanen', published: 'Quality Chess', kind: 'book', topics: ['tactics'], language: 'en', from: 1700, to: 2400 },
  { title: 'Schach lernen, Stufe 2', author: 'Rob Brunia, Cor van Wijgerden', kind: 'book', topics: ['tactics'], language: 'de', from: 0, to: 1100 },
  { title: 'Schach lernen, Stufe 3 Vorausdenken', author: 'Cor van Wijgerden, Boris Friesen', published: '2019', kind: 'book', topics: ['tactics'], language: 'de', from: 1050, to: 1350 },
  { title: 'Schach lernen, Stufe 4', author: 'Rob Brunia, Cor van Wijgerden', kind: 'book', topics: ['tactics'], language: 'de', from: 1350, to: 1650 },
  { title: 'Schachtaktik', author: 'Karsten Müller', published: 'Joachim Beyer Verlag', kind: 'book', topics: ['tactics'], language: 'de', from: 1500, to: 2300 },

  { title: '100 Endgames You Must Know', author: 'Jesús de la Villa', published: 'New in Chess', kind: 'book', topics: ['endgame'], language: 'en', translation: '100 Endspiele, die Sie kennen müssen', from: 1400, to: 2300 },
  { title: 'Silman’s Complete Endgame Course', author: 'Jeremy Silman', published: 'Siles Press', kind: 'book', topics: ['endgame'], language: 'en', from: 0, to: 2000 },
  { title: 'Lichess Practice', author: 'Lichess', kind: 'course', topics: ['endgame'], language: 'both', from: 0, to: 1400, url: 'https://lichess.org/practice' },

  { title: 'How to Reassess Your Chess', author: 'Jeremy Silman', published: 'Siles Press 2010', kind: 'book', topics: ['strategy', 'trades'], language: 'en', from: 1400, to: 2100 },
  { title: 'Chess Strategy for Club Players', author: 'Herman Grooten', published: 'New in Chess 2017', kind: 'book', topics: ['strategy'], language: 'en', translation: 'Schachstrategie für Vereinsspieler', from: 1400, to: 2100 },
  { title: 'Build Up Your Chess 2: Beyond the Basics', author: 'Artur Yusupov', published: 'Quality Chess', kind: 'book', topics: ['strategy', 'tactics', 'endgame'], language: 'en', translation: 'Tigersprung auf DWZ 1800, Band 1', from: 1500, to: 1850 },
  { title: 'Mittelspiel verstehen – mit Köpfchen', author: 'Atila Gajo Figura', published: 'Joachim Beyer Verlag 2022', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1300, to: 2000 },
  { title: 'Schachstrategie', author: 'Karsten Müller, Alexander Markgraf', published: 'Joachim Beyer Verlag', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1700, to: 2400 },

  { title: 'Understanding Chess Exchanges', author: 'Amir Bagheri, Mohammad Reza Salehzadeh', published: 'Quality Chess 2024', kind: 'book', topics: ['trades'], language: 'en', from: 1700, to: 2500 },
  { title: 'Your Kingdom for My Horse: When to Exchange in Chess', author: 'Andrew Soltis', published: 'Batsford 2015', kind: 'book', topics: ['trades'], language: 'en', from: 1200, to: 2200 },
]

const STRATEGY: ReadonlySet<Skill> = new Set<Skill>(['middlegame', 'quiet', 'transition', 'positionalMistake', 'badPawnMove', ...PLANS])

/** What to read about a weakness, null if practice helps more than a book */
export function topicFor(skill: Skill): Topic | null {
  return topicOf(skill) === 'badTrade' ? 'trades' : STRATEGY.has(skill) ? 'strategy' : null
}

export const isIn = (m: Material, language: Language) => m.language === 'both' || m.language === language || m.translation !== undefined

export interface Suggestion {
  topic: Topic
  /** the most suitable one, in whatever language */
  best: Material
  /** those in the chosen language first */
  others: Material[]
}

/** Material for this level, topic by topic: first the given ones, then the rest. No title comes twice. */
export function materialFor(rating: number, language: Language, first: Topic[] = []): Suggestion[] {
  const fitting = MATERIAL.filter((m) => rating >= m.from && rating < m.to)
  const topics = [...new Set<Topic>([...first, 'tactics', 'strategy', 'endgame'])]
  // Every topic gets its best title before the others become alternatives somewhere
  const used = new Set<Material>()
  const best = new Map<Topic, Material>()
  for (const topic of topics) {
    const open = fitting.filter((m) => m.topics.includes(topic) && !used.has(m))
    const found = open.find((m) => m.topics[0] === topic) ?? open[0]
    if (!found) continue
    best.set(topic, found)
    used.add(found)
  }
  return [...best].map(([topic, found]) => {
    const others = fitting
      .filter((m) => m.topics.includes(topic) && !used.has(m))
      .sort((a, b) => Number(isIn(b, language)) - Number(isIn(a, language)) || Number(b.topics[0] === topic) - Number(a.topics[0] === topic))
    for (const m of others) used.add(m)
    return { topic, best: found, others }
  })
}
