// Books and courses, kept by hand. Every title was checked with a publisher, shop or library before it was added.
// Levels and order follow reviews and lists of coaches, read in December 2026. Where they disagree the middle was taken.

import { OPENING_AREAS, PLANS, type Skill } from '../analysis/skills'
import { topicOf } from '../training/topics'
import { beforeRaise } from '../analysis/reference'
import type { Language } from '../state/i18n.svelte'

/** openings: how to approach them in general, no single opening */
export type Topic = 'tactics' | 'endgame' | 'trades' | 'strategy' | 'openings'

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
  /** over-the-board rating before the raises of 2024 and 2026. Convert the level of a newer book with `beforeRaise`. */
  from: number
  to: number
  url?: string
  /** reviews and lists of coaches that the level is based on, missing if it is only our estimate */
  reviews?: Review[]
}

export interface Review {
  by: string
  url: string
}

const DOJO: Review = { by: 'ChessDojo', url: 'https://www.chessdojo.club/learn/books' }
const DOJO_LISTS: Review = { by: 'ChessDojo', url: 'https://www.chessdojo.shop/recommendations' }
const DIXIT_TACTICS: Review = { by: 'IM Nikhil Dixit', url: 'https://nikhilchess.substack.com/p/no-nonsense-guide-to-chess-calculation' }
const DIXIT_ENDGAMES: Review = { by: 'IM Nikhil Dixit', url: 'https://nikhilchess.substack.com/p/endgame-book-suggestions-a-no-nonsense' }
const COPELAND: Review = { by: 'NM Sam Copeland', url: 'https://www.chess.com/blog/SamCopeland/25-books-guaranteed-to-improve-your-chess' }
const STEPS: Review[] = [{ by: 'Chess Tigers', url: 'https://chess-tigers.de/en/blogs/news/stappenmethode' }, { by: 'spielezar.ch', url: 'https://www.spielezar.ch/schach/stappenmethode' }]
const ULLRICH = 'https://www.schachversand-ullrich.de/Literatur/Strategie-und-Taktik/'

/**
 * Inside a topic the most recommended first, whatever the language. The comments say what the reviews state;
 * "today" marks ratings after the raise of 2024, they are converted in `from` and `to`.
 */
export const MATERIAL: Material[] = [
  // Dojo up to 600, British Chess News: for adult beginners and those who return
  { title: 'Everyone’s First Chess Workbook', author: 'Peter Giannatos', published: 'New in Chess 2021', kind: 'book', topics: ['tactics'], language: 'en', from: 0, to: 950, reviews: [DOJO, { by: 'British Chess News', url: 'https://britishchessnews.com/2021/12/31/everyones-first-chess-workbook-fundamental-tactics-and-checkmates-for-improvers/' }] },
  // Dojo 1400-1500 today, Dixit 1400-1600 today
  { title: '1001 Chess Exercises for Beginners', author: 'Franco Masetti, Roberto Messa', published: 'New in Chess 2012', kind: 'book', topics: ['tactics'], language: 'en', from: 950, to: 1400, reviews: [DOJO, DIXIT_TACTICS] },
  // Publisher 1500-2000, Dixit 1500-1800 today and his first choice, Dojo 1800-1900 today, Tomić below 1600, Chess Life column over 1700 USCF
  { title: '1001 Chess Exercises for Club Players', author: 'Frank Erwich', published: 'New in Chess 2024', kind: 'book', topics: ['tactics'], language: 'en', from: 1400, to: 1850, reviews: [DIXIT_TACTICS, DOJO, { by: 'Chess Book Reviews', url: 'https://chessbookreviews.wordpress.com/tag/1001-chess-exercises-for-club-players/' }, { by: 'Stjepan Tomić', url: 'https://chessreads.com/review/1001-chess-exercises-for-club-players-2/' }] },
  // Dixit 1600-2100 today, Dojo 1600-1700 and 1900-2000 today, its lists 1600-2400
  { title: 'The Woodpecker Method', author: 'Axel Smith, Hans Tikkanen', published: 'Quality Chess', kind: 'book', topics: ['tactics'], language: 'en', from: 1500, to: 2400, reviews: [DIXIT_TACTICS, DOJO] },
  // Three reviews, one of them: for strong and ambitious club players
  { title: 'Schachtaktik', author: 'Karsten Müller', published: 'Joachim Beyer Verlag', kind: 'book', topics: ['tactics'], language: 'de', from: 1550, to: 2300, reviews: [{ by: 'Däubler, Bekemann, Raschka', url: ULLRICH }] },
  // The shops disagree: step 3 DWZ 1100-1200 or Elo 1300-1500, step 4 1200-1300 or 1500-1700, step 5 1300-1400 or 1700-1900
  { title: 'Schach lernen, Stufe 2', author: 'Rob Brunia, Cor van Wijgerden', kind: 'book', topics: ['tactics'], language: 'de', from: 0, to: 1050, reviews: STEPS },
  { title: 'Schach lernen, Stufe 3 Vorausdenken', author: 'Cor van Wijgerden, Boris Friesen', published: '2019', kind: 'book', topics: ['tactics'], language: 'de', from: 1050, to: 1300, reviews: STEPS },
  { title: 'Schach lernen, Stufe 4', author: 'Rob Brunia, Cor van Wijgerden', kind: 'book', topics: ['tactics'], language: 'de', from: 1250, to: 1550, reviews: STEPS },

  // Dixit 1700-2000 today and his clear winner there, Dojo 2000-2200 today, its lists 1200-2400, Copeland 1000-1600
  { title: '100 Endgames You Must Know', author: 'Jesús de la Villa', published: 'New in Chess', kind: 'book', topics: ['endgame'], language: 'en', translation: '100 Endspiele, die Sie kennen müssen', from: 1450, to: 2300, reviews: [DIXIT_ENDGAMES, DOJO, COPELAND] },
  // One chapter for each level. Dojo in every group from 1000 to 2200, Dixit up to 1800 today
  { title: 'Silman’s Complete Endgame Course', author: 'Jeremy Silman', published: 'Siles Press', kind: 'book', topics: ['endgame'], language: 'en', from: 0, to: 2000, reviews: [DOJO, DIXIT_ENDGAMES, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2023/10/the-only-endgame-book-you-need.html' }] },
  { title: 'Lichess Practice', author: 'Lichess', kind: 'course', topics: ['endgame'], language: 'both', from: 0, to: 1450, url: 'https://lichess.org/practice' },

  // The book itself 1400-2100, Dojo 1500-1700 today, Copeland 1200-1800
  { title: 'How to Reassess Your Chess', author: 'Jeremy Silman', published: 'Siles Press 2010', kind: 'book', topics: ['strategy', 'trades'], language: 'en', from: 1300, to: 2100, reviews: [DOJO, COPELAND, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2020/08/reasess-your-chess.html' }] },
  // Copeland 1200-1800, Visel from 1500-1600
  { title: 'Chess Strategy for Club Players', author: 'Herman Grooten', published: 'New in Chess 2017', kind: 'book', topics: ['strategy'], language: 'en', translation: 'Schachstrategie für Vereinsspieler', from: 1400, to: 2000, reviews: [{ by: 'Nick Visel', url: 'https://www.nickplayschess.com/p/book-review-chess-strategy-for-club' }, COPELAND] },
  // Tomić from 1800 FIDE, Attacking Chess intermediate to advanced, Dojo 2100-2200 today
  { title: 'Chess Structures: A Grandmaster Guide', author: 'Mauricio Flores Rios', published: 'Quality Chess 2015', kind: 'book', topics: ['strategy'], language: 'en', from: 1650, to: 2300, reviews: [{ by: 'Stjepan Tomić', url: 'https://chessreads.com/review/chess-structures-a-grandmaster-guide/' }, DOJO, { by: 'Attacking Chess', url: 'https://www.attackingchess.com/chess-structures-a-grandmaster-guide-book-review/' }] },
  // Subtitle 1500-1800, but the volume before it already fits 1500-1800 (Selkirk) or 1700 and more (Gollum)
  { title: 'Build Up Your Chess 2: Beyond the Basics', author: 'Artur Yusupov', published: 'Quality Chess', kind: 'book', topics: ['strategy', 'tactics', 'endgame'], language: 'en', translation: 'Tigersprung auf DWZ 1800, Band 1', from: 1550, to: 2000, reviews: [{ by: 'Dr. Erik Rausch', url: 'https://www.schachversand.de/tigersprung-auf-dwz-1800-band-i.html' }, { by: 'WCM Rebecca Selkirk', url: 'https://www.chess.com/blog/beccrajoy/book-review-yusupovs-build-up-your-chess-the-fundamentals' }, DOJO_LISTS] },
  // Shop: for ambitious club players, demanding. A customer: rather around 2000
  { title: 'Mittelspiel verstehen – mit Köpfchen', author: 'Atila Gajo Figura', published: 'Joachim Beyer Verlag 2022', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1650, to: 2200 },
  // Three reviews: only for advanced players
  { title: 'Schachstrategie', author: 'Karsten Müller, Alexander Markgraf', published: 'Joachim Beyer Verlag', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1700, to: 2400, reviews: [{ by: 'Däubler, Palitzsch, Raschka', url: ULLRICH }] },

  // Tomić from 1700 FIDE today, Forward Chess: intermediate, demanding in places
  { title: 'Chess Imbalances: A Grandmaster Guide', author: 'Mauricio Flores Rios', published: 'Quality Chess 2025', kind: 'book', topics: ['trades', 'strategy'], language: 'en', from: 1500, to: 2300, reviews: [{ by: 'Stjepan Tomić', url: 'https://chessreads.com/review/chess-imbalances/' }, { by: 'Forward Chess', url: 'https://forwardchess.com/blog/book-review-chess-imbalances-a-gm-guide/' }] },
  // Marsh (CHESS): ambitious club players should study it thoroughly, Hoetmer: a must, both quoted by shops. No rating stated
  { title: 'Understanding Chess Exchanges', author: 'Amir Bagheri, Mohammad Reza Salehzadeh', published: 'Quality Chess 2024', kind: 'book', topics: ['trades'], language: 'en', from: 1600, to: 2500 },
  // Golden Chess: for intermediate and advanced players. No rating stated
  { title: 'Your Kingdom for My Horse: When to Exchange in Chess', author: 'Andrew Soltis', published: 'Batsford 2015', kind: 'book', topics: ['trades'], language: 'en', from: 1200, to: 2200 },

  // Principles, not single openings, so only for beginners. Chessbook 900-1500, for 1500 a refresher. Marsh: juniors and club players, not for the experienced
  { title: 'Discovering Chess Openings', author: 'John Emms', published: 'Everyman Chess', kind: 'book', topics: ['openings'], language: 'en', from: 800, to: 1400, reviews: [{ by: 'Chessbook', url: 'https://chessbook.wordpress.com/2007/09/17/discivering-chess-openings/' }, { by: 'Sean Marsh', url: 'https://marshtowers.blogspot.com/2006/09/discovering-chess-openings-by-gm-john.html' }] },
]

const STRATEGY: ReadonlySet<Skill> = new Set<Skill>(['middlegame', 'quiet', 'transition', 'positionalMistake', 'badPawnMove', ...PLANS])
const OPENINGS: ReadonlySet<Skill> = new Set<Skill>(['opening', ...OPENING_AREAS])

/** What to read about a weakness, null if practice helps more than a book */
export function topicFor(skill: Skill): Topic | null {
  return topicOf(skill) === 'badTrade' ? 'trades' : STRATEGY.has(skill) ? 'strategy' : OPENINGS.has(skill) ? 'openings' : null
}

export const isIn = (m: Material, language: Language) => m.language === 'both' || m.language === language || m.translation !== undefined

export interface Suggestion {
  topic: Topic
  /** the most suitable one, in whatever language */
  best: Material
  /** those in the chosen language first */
  others: Material[]
}

/** Material for this current over-the-board rating, topic by topic: first the given ones, then the rest. No title comes twice. */
export function materialFor(rating: number, language: Language, first: Topic[] = []): Suggestion[] {
  const level = beforeRaise(rating)
  const fitting = MATERIAL.filter((m) => level >= m.from && level < m.to)
  const topics = [...new Set<Topic>([...first, 'tactics', 'strategy', 'endgame', 'openings'])]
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
