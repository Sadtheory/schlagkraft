import { afterEach, describe, expect, it, vi } from 'vitest'
import { assumeDates, gamesFromPgn, parsePgn, withoutCopies } from '../src/import/pgn'
import { fetchStudy, isAnswers, mergeAnswers, questionsOf, studyIds, withAnswers, type Answers } from '../src/import/study'

afterEach(() => vi.unstubAllGlobals())

/** As Lichess writes it. Without a date of its own a chapter has the day on which it was made. */
const chapter = (n: number, { date, made = '2026.11.20', result = '1-0', site }: { date?: string; made?: string; result?: string; site?: string } = {}) =>
  [
    `[Event "Club: Round ${n}"]`, `[Date "${date ?? made}"]`, '[White "Anna Muster"]', `[Black "Ben ${n}"]`, `[Result "${result}"]`, ...(site ? [`[Site "${site}"]`] : []),
    '[Variant "Standard"]', '[ECO "C70"]', '[Opening "Ruy Lopez"]', '[StudyName "Club"]', `[ChapterName "Round ${n}"]`, `[ChapterURL "https://lichess.org/study/AbCd1234/chapter${n}"]`,
    '[Annotator "https://lichess.org/@/tester"]', ...(date ? [] : [`[UTCDate "${made}"]`, '[UTCTime "10:00:00"]']), '', `1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 ${result}`, '', '',
  ].join('\n')
const read = (...chapters: string[]) => gamesFromPgn(assumeDates(parsePgn(chapters.join('\n'))), new Set(['Anna Muster']))
const days = (...chapters: string[]) => read(...chapters).games.map((g) => new Date(g.playedAt!).toISOString().slice(0, 10))

describe('studyIds', () => {
  it('takes the whole study from links to a chapter, several links and a bare id', () => {
    expect(studyIds('https://lichess.org/study/AbCd1234')).toEqual(['AbCd1234'])
    expect(studyIds('lichess.org/study/AbCd1234/EfGh5678#12 https://lichess.org/study/embed/ZzCd1234/EfGh5678 https://lichess.org/study/AbCd1234')).toEqual(['AbCd1234', 'ZzCd1234'])
    expect(studyIds(' AbCd1234 ')).toEqual(['AbCd1234'])
  })
  it('refuses other links', () => {
    for (const text of ['', 'https://lichess.org/abcdefgh', 'https://lichess.org/study/by/tester', 'https://lichess.org/study/AbCd12345', 'https://example.org/study/AbCd1234', 'hello']) expect(studyIds(text)).toEqual([])
  })
})

describe('games from a study', () => {
  it('counts them as games over the board and links to the chapter', () => {
    expect(read(chapter(1, { date: '2026.05.01' })).games[0]).toMatchObject({ source: 'otb', color: 'white', score: 1, opponent: 'Ben 1', url: 'https://lichess.org/study/AbCd1234/chapter1' })
  })
  it('keeps an online game online', () => {
    expect(read(chapter(1, { site: 'https://lichess.org/abcdefgh' })).games[0]).toMatchObject({ source: 'lichess', id: 'lichess:abcdefgh' })
  })
  it('does not take the day a chapter was made for the date of the game', () => {
    expect(days(chapter(1, { date: '2025.05.01' }), chapter(2), chapter(3, { date: '2025.05.03' }))).toEqual(['2025-05-01', '2025-05-02', '2025-05-03'])
  })
  it('uses that day if nothing else is known, and as the latest day', () => {
    expect(days(chapter(1), chapter(2, { made: '2026.11.22' }))).toEqual(['2026-11-20', '2026-11-22'])
    expect(days(chapter(1, { date: '2026.12.01' }), chapter(2), chapter(3, { date: '2026.12.05' }))[1]).toBe('2026-11-20')
  })
  it('says which chapters have no result', () => {
    expect(read(chapter(1), chapter(2, { result: '*' }))).toMatchObject({ skipped: { noResult: 1 }, games: [{ opponent: 'Ben 1' }] })
  })
  it('leaves out long games that are known from a file, whatever their date and names', () => {
    const [game] = read(chapter(1)).games
    const long = { ...game, moves: Array.from({ length: 40 }, (_, i) => `m${i}`) }
    expect(withoutCopies([long], [{ ...long, id: 'pgn:other', opponent: '1, Ben', playedAt: null }])).toEqual([])
    expect(withoutCopies([long], [{ ...long, id: 'pgn:other', color: 'black' }])).toEqual([long])
    // The same game again is updated, and short games repeat
    expect(withoutCopies([long], [long])).toEqual([long])
    expect(withoutCopies([game], [{ ...game, id: 'pgn:other' }])).toEqual([game])
  })
})

describe('questions about chapters', () => {
  const nameless = (n: number, over = {}) => chapter(n, { result: '*', ...over }).replace('[White "Anna Muster"]\n', '').replace(`[Black "Ben ${n}"]`, '[Black "?"]')
  const url = (n: number) => `https://lichess.org/study/AbCd1234/chapter${n}`
  const load = (...chapters: string[]) => assumeDates(parsePgn(chapters.join('\n')))
  const me = new Set(['Anna Muster'])
  const asked = (raw: ReturnType<typeof load>, answers: Answers = {}, names = me) => questionsOf(raw, names, answers).map(({ key, color, result, date }) => ({ n: key.slice(-1), color, result, date }))

  it('asks for the colour first, then for the rest', () => {
    const raw = load(nameless(1))
    expect(asked(raw)).toEqual([{ n: '1', color: true, result: false, date: false }])
    expect(asked(raw, { [url(1)]: { me: 'black' } })).toEqual([{ n: '1', color: true, result: true, date: true }])
  })
  it('leaves out a chapter that is skipped and asks nothing more about it', () => {
    const raw = load(nameless(1))
    const answers: Answers = { [url(1)]: { me: 'skip', result: '1-0' } }
    expect(asked(raw, answers)).toEqual([{ n: '1', color: true, result: false, date: false }])
    expect(gamesFromPgn(withAnswers(raw, me, answers), me)).toEqual({ games: [], skipped: { notPlayer: 1 } })
  })
  it('asks nothing about complete chapters, games of others and positions', () => {
    expect(asked(load(chapter(1, { date: '2026.05.01' })))).toEqual([])
    expect(asked(load(chapter(1)), {}, new Set(['Carlo']))).toEqual([])
    expect(asked(load(nameless(1).replace('[ECO', '[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n[ECO')))).toEqual([])
  })
  it('asks for a date only if the chapters around do not tell', () => {
    expect(asked(load(chapter(1)))).toEqual([{ n: '1', color: false, result: false, date: true }])
    expect(asked(load(chapter(1, { date: '2025.05.01' }), chapter(2), chapter(3, { date: '2025.05.03' })))).toEqual([])
  })
  it('uses the answers, but no date after the chapter was made', () => {
    const raw = load(nameless(1), nameless(2), nameless(3))
    const answers: Answers = { [url(1)]: { me: 'black', result: '0-1', month: 3, year: 2025 }, [url(2)]: { me: 'white', result: '1/2-1/2' } }
    const { games, skipped } = gamesFromPgn(withAnswers(raw, me, answers, { year: 2024 }), me)
    expect(games.map((g) => [g.color, g.score, g.opponent, new Date(g.playedAt!).toISOString().slice(0, 10)])).toEqual([['black', 1, '?', '2025-03-15'], ['white', 0.5, '?', '2024-07-01']])
    expect(skipped).toEqual({ notPlayer: 1 })
    const late = withAnswers(raw, me, { [url(1)]: { me: 'white', result: '1-0', month: 12, year: 2026 } })
    expect(new Date(gamesFromPgn(late, me).games[0].playedAt!).toISOString().slice(0, 10)).toBe('2026-11-20')
  })
})

it('keeps a month when only the year comes from the date for all', () => {
  const raw = assumeDates(parsePgn(chapter(1)))
  const me = new Set(['Anna Muster'])
  const date = (answer: object, all: object) => new Date(gamesFromPgn(withAnswers(raw, me, { 'https://lichess.org/study/AbCd1234/chapter1': answer }, all), me).games[0].playedAt!).toISOString().slice(0, 7)
  expect(date({ month: 3 }, { month: 9, year: 2024 })).toBe('2024-03')
  expect(date({}, { month: 9, year: 2024 })).toBe('2024-09')
  // A year of its own without a month is the middle of that year
  expect(date({ year: 2023 }, { month: 9, year: 2024 })).toBe('2023-07')
})

it('adds the answers of a backup to those given here', () => {
  const own: Answers = { a: { me: 'white' }, b: { me: 'black', year: 2025 }, c: { me: 'skip' } }
  const merged = mergeAnswers(own, { a: { me: 'black', result: '1-0', month: 2, year: 2020 }, b: { month: 4, year: 2024 }, d: { me: 'white' } })
  expect(JSON.parse(JSON.stringify(merged))).toEqual({ a: { me: 'white', result: '1-0', month: 2, year: 2020 }, b: { me: 'black', year: 2025 }, c: { me: 'skip' }, d: { me: 'white' } })
})

it('takes only sound answers from a backup', () => {
  expect(isAnswers({ a: { me: 'white', result: '1-0', month: 3, year: 2025 }, b: {}, c: { me: 'skip' } })).toBe(true)
  for (const bad of [null, [], 'x', { a: null }, { a: { me: 'red' } }, { a: { month: 13 } }, { a: { year: '2025' } }]) expect(isAnswers(bad)).toBe(false)
})

describe('fetchStudy', () => {
  const answer = (status: number, body = '') => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })))
  it('reads all chapters of a study', async () => {
    answer(200, chapter(1) + chapter(2))
    expect(await fetchStudy('AbCd1234')).toHaveLength(2)
    expect(fetch).toHaveBeenCalledWith('https://lichess.org/api/study/AbCd1234.pgn?comments=false&variations=false&clocks=true', expect.anything())
  })
  it('tells a private study from one that does not exist', async () => {
    answer(403)
    await expect(fetchStudy('AbCd1234')).rejects.toMatchObject({ kind: 'forbidden' })
    answer(404)
    await expect(fetchStudy('AbCd1234')).rejects.toMatchObject({ kind: 'notFound' })
  })
})
