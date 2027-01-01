import { describe, expect, it } from 'vitest'
import type { Game } from '../src/model/game'
import { newerProgress, readBackup, writeBackup } from '../src/state/backup'

const game: Game = {
  id: 'lichess:a', source: 'lichess', playedAt: 5, color: 'white', opponent: 'x', score: 1, speed: 'rapid', myRating: 1500, moves: ['e4', 'e5', 'Nf3'],
  clocks: [60, null, 50], control: { base: 60, increment: 0 }, evals: [{ cp: 20 }, null, { mate: 3 }], best: { 2: 'd2d4' }, depth: 3, url: 'https://lichess.org/a',
}
const progress = { id: 'e4 e5', box: 3, due: 100 }
const written = (over: object = {}, one: object = {}) => JSON.stringify({ ...JSON.parse(writeBackup({ games: [game], progress: [progress], settings: {} })), games: [{ ...game, ...one }], ...over })

describe('backup', () => {
  it('returns what was saved', () => {
    const backup = { games: [game], progress: [progress], settings: { 'plan-hours': 3, 'own-rating': null, 'pgn-names': ['Muster, Anna'] } }
    expect(readBackup(writeBackup(backup))).toEqual(backup)
  })

  it('refuses other files', () => {
    for (const text of ['', '[]', '{}', '1. e4 e5', written({ version: 2 }), written({ games: null })]) expect(readBackup(text)).toBeNull()
  })

  it.each([
    ['illegal moves', { moves: ['e4', 'e5', 'Ke3'] }],
    ['an unknown source', { source: 'other' }],
    ['a broken evaluation', { evals: [{ cp: 'x' }] }],
    ['an unknown precision', { depth: 7 }],
    ['a missing opponent', { opponent: undefined }],
  ])('leaves out a game with %s', (_, one) => {
    expect(readBackup(written({}, one))!.games).toEqual([])
  })

  it.each(['javascript:alert(1)', 'https://lichess.org.example.com/a', 5])('removes the link %s, but keeps the game', (url) => {
    const [only] = readBackup(written({}, { url }))!.games
    expect(only.moves).toEqual(game.moves)
    expect(only.url).toBeUndefined()
  })

  it('takes over known fields only', () => {
    const backup = readBackup(written({ progress: [{ ...progress, extra: 1 }] }, { extra: '<b>', control: { base: 60, increment: 0, extra: 1 }, evals: [{ cp: 20, extra: 1 }, null, { mate: 3 }] }))!
    expect(backup.games).toEqual([game])
    expect(backup.progress).toEqual([progress])
  })

  it('leaves out settings and progress that make no sense', () => {
    const backup = readBackup(written({ settings: { 'plan-days': 99, 'plan-hours': 2, other: 1 }, progress: [progress, { id: 'x', box: 77, due: 1 }] }))!
    expect(backup.settings).toEqual({ 'plan-hours': 2 })
    expect(backup.progress).toEqual([progress])
  })

  it('takes a list of books only if all of it makes sense', () => {
    const book = { title: 'A', topic: 'tactics', page: 3, pages: 10, planned: true }
    const books = (list: unknown) => readBackup(written({ settings: { books: list } }))!.settings.books
    expect(books([book])).toEqual([book])
    for (const wrong of [{ page: 11 }, { page: -1 }, { page: 1.5 }, { pages: 0 }, { topic: 'x' }, { title: ' ' }, { planned: 1 }]) expect(books([{ ...book, ...wrong }])).toBeUndefined()
    expect(books('x')).toBeUndefined()
  })

  it('checks practice and start date', () => {
    const read = (settings: object) => readBackup(written({ settings }))!.settings
    const good = { practice: { skills: { hungPiece: { since: 5, minutes: 30 } }, weeks: [{ started: 1, minutes: 2, planned: 3 }] }, 'games-from': { on: true, year: 2023, month: 4 } }
    expect(read(good)).toEqual(good)
    for (const practice of [{}, { skills: { other: { since: 5, minutes: 3 } }, weeks: [] }, { skills: {}, weeks: [{ started: 1 }] }]) expect(read({ practice })).toEqual({})
    for (const from of [{ on: true, year: 2023, month: 12 }, { on: 1, year: 2023, month: 1 }, 5]) expect(read({ 'games-from': from })).toEqual({})
  })

  it('keeps the later progress of each puzzle', () => {
    const known = new Map([['a', { id: 'a', box: 1, due: 50 }], ['b', { id: 'b', box: 1, due: 500 }], ['c', { id: 'c', box: 0, due: 0, dropped: true }]])
    const incoming = ['a', 'b', 'c', 'd'].map((id) => ({ id, box: 2, due: 100 }))
    expect(newerProgress(known, incoming).map((p) => p.id)).toEqual(['a', 'd'])
  })
})
