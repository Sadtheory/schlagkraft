// Books and courses, kept by hand. Every title was checked with a publisher, shop or library before it was added.
// Levels and order follow reviews and lists of coaches, read in December 2026. Where they disagree the middle was taken.

import { areaOf, parentOf, type Skill } from '../analysis/skills'
import { topicOf } from '../training/topics'
import { beforeRaise } from '../analysis/reference'
import type { Language } from '../state/i18n.svelte'

/** openings: how to approach them in general, no single opening. practice: time and decisions */
export type Topic = 'tactics' | 'endgame' | 'trades' | 'strategy' | 'openings' | 'practice'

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
  // Dojo from 2200 today, Copeland from 2000
  { title: 'Perfect Your Chess', author: 'Andrei Volokitin, Vladimir Grabinsky', published: 'Gambit 2007', kind: 'book', topics: ['tactics'], language: 'en', from: 2100, to: 4000, reviews: [DOJO, COPELAND] },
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
  // Smith from 1300, Copeland from 1400, Dojo lists 1200-2200, Jocev: get it at once. How to play endgames, not theory
  { title: 'Endgame Strategy', author: 'Mikhail Shereshevsky', published: 'New in Chess 2022', kind: 'book', topics: ['endgame'], language: 'en', from: 1300, to: 2300, reviews: [{ by: 'Milan Jocev', url: 'https://chessreads.com/review/endgame-strategy/' }, { by: 'GM Bryan Smith', url: 'https://www.chess.com/article/quotendgame-strategyquot-by-mikhail-shereshevsky' }, COPELAND, DOJO_LISTS] },
  // Dojo from 2200 today, Copeland from 1800, Tomić from 2000
  { title: 'Dvoretsky’s Endgame Manual', author: 'Mark Dvoretsky', kind: 'book', topics: ['endgame'], language: 'en', from: 2000, to: 4000, reviews: [DOJO, COPELAND, { by: 'Stjepan Tomić', url: 'https://chessreads.com/review/dvoretskys-endgame-manual/' }] },
  { title: 'Lichess Practice', author: 'Lichess', kind: 'course', topics: ['endgame'], language: 'both', from: 0, to: 1450, url: 'https://lichess.org/practice' },

  // The book itself 1400-2100, Dojo 1500-1700 today, Copeland 1200-1800
  { title: 'How to Reassess Your Chess', author: 'Jeremy Silman', published: 'Siles Press 2010', kind: 'book', topics: ['strategy', 'trades'], language: 'en', from: 1300, to: 2100, reviews: [DOJO, COPELAND, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2020/08/reasess-your-chess.html' }] },
  // Dojo main recommendation 1300-1400 today, its lists 1200-1600, Patzer: highly recommended, below 1600
  { title: 'Winning Chess Strategies', author: 'Yasser Seirawan, Jeremy Silman', published: 'Everyman Chess', kind: 'book', topics: ['strategy'], language: 'en', from: 900, to: 1350, reviews: [DOJO, DOJO_LISTS, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2021/02/winning-chess-strategies.html' }] },
  // Dojo main recommendation 1400-1600 today, Patzer: highly recommended, best for 1000-1500
  { title: 'Simple Chess', author: 'Michael Stean', published: 'Dover', kind: 'book', topics: ['strategy'], language: 'en', from: 1000, to: 1500, reviews: [DOJO, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2021/06/keep-it-simple.html' }] },
  // Chessmo: below 1800 USCF more useful than How to Reassess, fine from 1200. Patzer: as good as Simple Chess
  { title: 'The Amateur’s Mind', author: 'Jeremy Silman', published: 'Siles Press', kind: 'book', topics: ['strategy', 'trades'], language: 'en', from: 1100, to: 1500, reviews: [{ by: 'Chessmo', url: 'https://www.chess.com/blog/Chessmo/review-the-amateurs-mind' }, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2021/06/keep-it-simple.html' }] },
  // Dojo main recommendation 900-1100 today, Copeland 0-1400, 12 readers 4.4 of 5
  { title: 'Logical Chess: Move by Move', author: 'Irving Chernev', published: 'Batsford 2003', kind: 'book', topics: ['strategy'], language: 'en', from: 0, to: 1200, reviews: [DOJO, COPELAND, { by: 'ChessReads', url: 'https://chessreads.com/review/logical-chess-move-by-move/' }] },
  // Copeland 1200-1800, Visel from 1500-1600
  { title: 'Chess Strategy for Club Players', author: 'Herman Grooten', published: 'New in Chess 2017', kind: 'book', topics: ['strategy'], language: 'en', translation: 'Schachstrategie für Vereinsspieler', from: 1400, to: 2000, reviews: [{ by: 'Nick Visel', url: 'https://www.nickplayschess.com/p/book-review-chess-strategy-for-club' }, COPELAND] },
  // Tomić from 1800 FIDE, Attacking Chess intermediate to advanced, Dojo 2100-2200 today
  { title: 'Chess Structures: A Grandmaster Guide', author: 'Mauricio Flores Rios', published: 'Quality Chess 2015', kind: 'book', topics: ['strategy'], language: 'en', from: 1650, to: 2300, reviews: [{ by: 'Stjepan Tomić', url: 'https://chessreads.com/review/chess-structures-a-grandmaster-guide/' }, DOJO, { by: 'Attacking Chess', url: 'https://www.attackingchess.com/chess-structures-a-grandmaster-guide-book-review/' }] },
  // Copeland 1700-2400, Donaldson 1800-2400, Dojo main recommendation 1700-2000 today
  { title: 'Techniques of Positional Play', author: 'Valeri Bronznik, Anatoli Terekhin', published: 'New in Chess 2013', kind: 'book', topics: ['strategy'], language: 'en', translation: 'Techniken des Positionsspiels im Schach', from: 1650, to: 2400, reviews: [{ by: 'NM Sam Copeland', url: 'https://www.chess.com/blog/SamCopeland/book-review-techniques-of-positional-play-by-bronznik-and-terekhin-ebook' }, { by: 'IM John Donaldson', url: 'https://www.jeremysilman.com/book-review/techniques-of-positional-play/' }, DOJO] },
  // Dojo main recommendation from 2300 today, its lists from 2000, Jocev from 2000
  { title: 'Positional Decision Making in Chess', author: 'Boris Gelfand', published: 'Quality Chess', kind: 'book', topics: ['strategy'], language: 'en', from: 2050, to: 4000, reviews: [{ by: 'Milan Jocev', url: 'https://chessreads.com/review/positional-decision-making-in-chess/' }, DOJO] },
  // Dojo main recommendation 2000-2300 today, its lists 1400-2200, Patzer: a must for intermediate and advanced players
  { title: 'Mastering Chess Strategy', author: 'Johan Hellsten', published: 'Everyman Chess 2010', kind: 'book', topics: ['strategy'], language: 'en', from: 1750, to: 2400, reviews: [DOJO, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2023/02/master-of-strategy.html' }] },
  // Subtitle 1500-1800, but the volume before it already fits 1500-1800 (Selkirk) or 1700 and more (Gollum)
  { title: 'Build Up Your Chess 2: Beyond the Basics', author: 'Artur Yusupov', published: 'Quality Chess', kind: 'book', topics: ['strategy', 'tactics', 'endgame'], language: 'en', translation: 'Tigersprung auf DWZ 1800, Band 1', from: 1550, to: 2000, reviews: [{ by: 'Dr. Erik Rausch', url: 'https://www.schachversand.de/tigersprung-auf-dwz-1800-band-i.html' }, { by: 'WCM Rebecca Selkirk', url: 'https://www.chess.com/blog/beccrajoy/book-review-yusupovs-build-up-your-chess-the-fundamentals' }, DOJO_LISTS] },
  // Shop: for ambitious club players, demanding. A customer: rather around 2000
  { title: 'Mittelspiel verstehen – mit Köpfchen', author: 'Atila Gajo Figura', published: 'Joachim Beyer Verlag 2022', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1650, to: 2200 },
  // Three reviews: only for advanced players
  { title: 'Schachstrategie', author: 'Karsten Müller, Alexander Markgraf', published: 'Joachim Beyer Verlag', kind: 'book', topics: ['strategy', 'trades'], language: 'de', from: 1700, to: 2400, reviews: [{ by: 'Däubler, Palitzsch, Raschka', url: ULLRICH }] },

  // Tomić from 1700 FIDE today, Forward Chess: intermediate, demanding in places
  { title: 'Chess Imbalances: A Grandmaster Guide', author: 'Mauricio Flores Rios', published: 'Quality Chess 2025', kind: 'book', topics: ['trades', 'strategy'], language: 'en', from: 1500, to: 2300, reviews: [{ by: 'Stjepan Tomić', url: 'https://chessreads.com/review/chess-imbalances/' }, { by: 'Forward Chess', url: 'https://forwardchess.com/blog/book-review-chess-imbalances-a-gm-guide/' }] },
  // First part: when to trade and when not. Watson: for the average player, Sadler: superb for club players, Marsh: very good, all quoted by the publisher. ChessReads 1200-1400
  { title: 'The Chess Toolbox', author: 'Thomas Willemze', published: 'New in Chess 2018', kind: 'book', topics: ['trades'], language: 'en', from: 900, to: 1700, reviews: [{ by: 'Watson, Sadler, Marsh', url: 'https://www.newinchess.com/the-chess-toolbox' }] },
  // Exercises. Dixit 1500-2300, Zagema: excellent for strong players, Sadler: very good
  { title: 'Mastering Chess Exchanges', author: 'Jacob Aagaard, Renier Castellanos', published: 'Quality Chess 2025', kind: 'book', topics: ['trades'], language: 'en', from: 1700, to: 4000, reviews: [{ by: 'Sadler, Zagema', url: 'https://www.newinchess.com/mastering-chess-exchanges' }] },
  // Hoetmer: if one book this year, then this one, for ambitious club players. Only one review that can be linked
  { title: 'Understanding Chess Exchanges', author: 'Amir Bagheri, Mohammad Reza Salehzadeh', published: 'Quality Chess 2024', kind: 'book', topics: ['trades'], language: 'en', from: 1600, to: 2500, reviews: [{ by: 'Michel Hoetmer', url: 'https://schaaksite.nl/2024/03/01/recensie-understanding-chess-exchanges/' }] },
  // Not recommended, because nobody independent does. Golden Chess: for intermediate and advanced players. No rating stated
  { title: 'Your Kingdom for My Horse: When to Exchange in Chess', author: 'Andrew Soltis', published: 'Batsford 2015', kind: 'book', topics: ['trades'], language: 'en', from: 1200, to: 2200 },

  // Principles, not single openings, so only for beginners. Chessbook 900-1500, for 1500 a refresher. Marsh: juniors and club players, not for the experienced
  { title: 'Discovering Chess Openings', author: 'John Emms', published: 'Everyman Chess', kind: 'book', topics: ['openings'], language: 'en', from: 800, to: 1400, reviews: [{ by: 'Chessbook', url: 'https://chessbook.wordpress.com/2007/09/17/discivering-chess-openings/' }, { by: 'Sean Marsh', url: 'https://marshtowers.blogspot.com/2006/09/discovering-chess-openings-by-gm-john.html' }] },
  // Principles with exercises. Donaldson 1600-2200 and highly recommended, Patzer from 1500 and highly recommended
  { title: 'Mastering Opening Strategy', author: 'Johan Hellsten', published: 'Everyman Chess 2012', kind: 'book', topics: ['openings'], language: 'en', from: 1450, to: 2400, reviews: [{ by: 'IM John Donaldson', url: 'https://www.jeremysilman.com/?p=2492' }, { by: 'Patzer’s Review', url: 'https://patzersreview.blogspot.com/2023/02/master-of-strategy.html' }] },
  // The ideas behind all openings in one volume. Donaldson 1400-1800, Copeland 1200-1600
  { title: 'FCO: Fundamental Chess Openings', author: 'Paul van der Sterren', published: 'Gambit 2009', kind: 'book', topics: ['openings'], language: 'en', from: 1200, to: 1800, reviews: [{ by: 'IM John Donaldson', url: 'https://www.jeremysilman.com/book-review/fco-fundamental-chess-openings/' }, COPELAND, { by: 'Chess.com', url: 'https://www.chess.com/news/view/review-fundamental-chess-openings' }] },

  // How players of each level think and use their time. ChessCafe: great, below expert. 32 readers 4.0 of 5. Patzer’s Review does not recommend it
  { title: 'The Improving Chess Thinker', author: 'Dan Heisman', published: 'Mongoose Press', kind: 'book', topics: ['practice'], language: 'en', from: 0, to: 1500, reviews: [{ by: 'ChessCafe', url: 'https://chesscafe.com/book-reviews/the-improving-chess-thinker/' }, { by: 'Goodreads', url: 'https://www.goodreads.com/book/show/7303022' }] },
  // Decisions, pressure and time trouble. Watson 1500-2200 and highly recommended, Chess.com from 1800. Patzer’s Review does not recommend it
  { title: 'Secrets of Practical Chess', author: 'John Nunn', published: 'Gambit', kind: 'book', topics: ['practice'], language: 'en', from: 1500, to: 2200, reviews: [{ by: 'IM John Watson', url: 'https://theweekinchess.com/john-watson-reviews/three-improvement-books' }, { by: 'Chess.com', url: 'https://www.chess.com/news/view/review-secrets-of-practical-chess-new-edition' }] },
  // Time and preparation of top players. James: highly recommended, examples from 2200, Hopwood: for strong and ambitious players
  { title: 'The Secret Ingredient: To Winning at Chess', author: 'Jan Markoš, David Navara', published: 'Quality Chess', kind: 'book', topics: ['practice'], language: 'en', from: 2000, to: 4000, reviews: [{ by: 'British Chess News', url: 'https://britishchessnews.com/2021/10/04/the-secret-ingredient-to-winning-at-chess/' }, { by: 'GM Matthew Sadler', url: 'https://www.newinchess.com/the-secret-ingredient' }] },
]

/** What to read about a weakness. Every weakness has a topic, and every topic a title for every level. */
export function topicFor(skill: Skill): Topic {
  const area = areaOf(skill)
  if (area === 'time') return 'practice'
  if (area === 'tactics') return 'tactics'
  const own = topicOf(skill)
  if (own === 'badTrade' || skill === 'missedTrade') return 'trades'
  const phase = [skill, parentOf(skill)]
  if (phase.includes('opening')) return 'openings'
  if (phase.includes('endgame')) return 'endgame'
  return phase.includes('tacticalMistake') || phase.includes('midCapture') ? 'tactics' : 'strategy'
}

export const isIn = (m: Material, language: Language) => m.language === 'both' || m.language === language || m.translation !== undefined

/** Only what at least two reviewers or coaches recommend is suggested. The other titles are for those who own them. */
const MIN_VOICES = 2
const isRecommended = (m: Material) => m.kind === 'course' || new Set(m.reviews?.flatMap((r) => r.by.split(', '))).size >= MIN_VOICES
/** One best title and two alternatives are enough. Tactics books differ in difficulty and method, so all are named. */
const MAX_OTHERS = 2

export interface Suggestion {
  topic: Topic
  /** the most suitable one, in whatever language */
  best: Material
  /** first one in the chosen language if the best is not */
  others: Material[]
  /** set if no title fits the level exactly: this one is a little too hard or too easy */
  near: 'hard' | 'easy' | null
}

/**
 * Material for this current over-the-board rating, topic by topic: first the given ones, then the rest.
 * Only recommended titles. One that is the best of another topic is still named as an alternative for the given
 * topics, because one book for both is better than a weaker one. If nothing fits the level the nearest title is named.
 */
export function materialFor(rating: number, language: Language, first: Topic[] = []): Suggestion[] {
  const level = beforeRaise(rating)
  const recommended = MATERIAL.filter(isRecommended)
  const fitting = recommended.filter((m) => level >= m.from && level < m.to)
  const topics = [...new Set<Topic>([...first, 'tactics', 'strategy', 'endgame', 'openings'])]
  // Every topic gets its best title before the others become alternatives somewhere
  const used = new Set<Material>()
  const best = new Map<Topic, Material>()
  const distance = (m: Material) => Math.max(m.from - level, level - m.to)
  for (const topic of topics) {
    const open = fitting.filter((m) => m.topics.includes(topic) && !used.has(m))
    const found = open.find((m) => m.topics[0] === topic) ?? open[0] ?? recommended.filter((m) => m.topics[0] === topic).reduce((a, b) => (distance(b) < distance(a) ? b : a))
    best.set(topic, found)
    used.add(found)
  }
  const bests = new Set(best.values())
  return [...best].map(([topic, found]) => {
    const others = fitting
      .filter((m) => m.topics.includes(topic) && m !== found && (!used.has(m) || (first.includes(topic) && bests.has(m))))
      .sort((a, b) => (isIn(found, language) ? 0 : Number(isIn(b, language)) - Number(isIn(a, language))))
      .slice(0, topic === 'tactics' ? undefined : MAX_OTHERS)
    for (const m of others) used.add(m)
    return { topic, best: found, others, near: level < found.from ? 'hard' : level >= found.to ? 'easy' : null }
  })
}
