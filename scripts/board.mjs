// Checks whether players over the board make the same mistakes as players on Lichess, and computes `BOARD` of
// src/analysis/reference.ts, how often each case happens there, and src/analysis/style-board.json, how they play there.
// usage: node scripts/board.mjs <broadcasts.pgn>, unpacked from https://database.lichess.org/#broadcasts (CC BY-SA 4.0)

import { fork } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const load = async (path) => (await runnerImport(path, { configFile: false, logLevel: 'error' })).module
const { parsePgn, normaliseMoves, pgnDate } = await load('./src/import/pgn.ts')
const { Chess } = await load('./src/analysis/chess.ts')
const { observe, parentOf, SKILLS } = await load('./src/analysis/skills.ts')
const { TRAITS, traitsOf } = await load('./src/analysis/traits.ts')
const { deviation } = await load('./src/analysis/style.ts')
const { AREA_SIGMA, MIN_SIGMA, verdictOf } = await load('./src/analysis/profile.ts')
const { dispersionOf, expectedRate, oldRating, toLichess } = await load('./src/analysis/reference.ts')

const PARTS = 4
/** Shorter games are rapid */
const MIN_MINUTES = 45
const RATINGS = [1400, 2300]
/** for White */
const SCORES = { '1-0': [1, 0], '1/2-1/2': [0.5, 0.5], '0-1': [0, 1] }

/** Organisers write "90+30", "5400+30" or "90 minutes + 30 seconds per move" */
function controlOf(text = '') {
  const [, first, unit] = text.match(/^(\d+)\s*(moves)?/i) ?? []
  if (!first || unit) return null
  const base = Number(first) > 200 ? Number(first) : Number(first) * 60
  return { base, increment: Number(text.match(/\+\s*(\d+)/)?.[1] ?? 0) }
}

/** Evaluations and better moves are in the comments: { [%eval 0.18] } and { Mistake. Nf3 was best. } */
function analysisOf(text, moves) {
  const evals = []
  const best = {}
  const chess = new Chess()
  let ply = -1
  // One comment block or one move after the other
  for (const [part] of text.matchAll(/\{[^}]*\}|[^\s{}]+/g)) {
    if (part[0] !== '{') {
      if (/^(\d+\.+|1-0|0-1|1\/2-1\/2|\*|\$\d+)$/.test(part)) continue
      if (ply >= 0) chess.move(moves[ply])
      if (++ply >= moves.length) return null
      continue
    }
    const value = part.match(/\[%eval (#?)(-?[\d.]+)/)
    if (value) evals[ply] = value[1] ? { mate: Number(value[2]) } : { cp: Math.round(Number(value[2]) * 100) }
    const better = part.match(/(\S+) was best/)
    if (better) {
      const move = chess.move(better[1])
      best[ply] = move.from + move.to + (move.promotion ?? '')
      chess.undo()
    }
  }
  const last = moves.length - 1
  if (ply !== last) return null
  if (moves[last].endsWith('#')) evals[last] = { mate: last % 2 ? -1 : 1 }
  for (let i = 0; i <= last; i++) if (evals[i] === undefined) return null
  return { evals, best }
}

if (process.send) {
  const book = JSON.parse(readFileSync('src/analysis/openings.json', 'utf8'))
  const texts = readFileSync(process.argv[2], 'utf8').split(/\n\n(?=\[Event )/)
  const rows = []
  const lost = { control: 0, rating: 0, analysis: 0 }
  for (const text of texts.filter((_, i) => i % PARTS === Number(process.argv[3]))) {
    if (!text.includes('[%eval') || !/\[Variant "Standard"\]/.test(text) || text.includes('[FEN ')) continue
    const control = controlOf(text.match(/\[TimeControl "([^"]*)/)?.[1])
    if (!control || control.base < MIN_MINUTES * 60) { lost.control++; continue }
    const [raw] = parsePgn(text)
    const { tags } = raw
    const sides = ['White', 'Black'].filter((c) => tags[`${c}FideId`] && Number(tags[`${c}Elo`]) >= RATINGS[0] && Number(tags[`${c}Elo`]) < RATINGS[1])
    if (!sides.length || !SCORES[raw.result]) { lost.rating++; continue }
    const moves = normaliseMoves(raw.moves)
    let analysis = null
    try {
      analysis = moves && moves.length >= 8 && analysisOf(text.slice(text.lastIndexOf(']\n\n') + 3), moves)
    } catch {}
    if (!analysis) { lost.analysis++; continue }
    for (const side of sides) {
      const playedAt = pgnDate(tags.UTCDate ?? tags.Date)
      const game = { id: '', source: 'otb', color: side.toLowerCase(), score: SCORES[raw.result][+(side === 'Black')], moves, clocks: raw.clocks.every((c) => c !== null) ? raw.clocks : undefined, control, ...analysis }
      const seen = observe(game, book)
      rows.push({ who: tags[`${side}FideId`], elo: Number(tags[`${side}Elo`]), rating: toLichess(oldRating(Number(tags[`${side}Elo`]), playedAt), 'otb'), color: game.color, traits: traitsOf(game, book), seen: SKILLS.map((s) => [seen[s].exposure, seen[s].events.length]) })
    }
  }
  process.send({ rows, lost }, () => process.exit(0))
  await new Promise(() => {})
}

const parts = await Promise.all(
  Array.from({ length: PARTS }, (_, i) => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [process.argv[2], String(i)])
    child.once('message', resolve)
    child.once('exit', (code) => code && reject(new Error(`part ${i} failed`)))
  })),
)
const rows = parts.flatMap((p) => p.rows)
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0)
console.log(`${rows.length} sides, ${new Set(rows.map((r) => r.who)).size} players, left out:`, parts.map((p) => p.lost).reduce((a, b) => ({ control: a.control + b.control, rating: a.rating + b.rating, analysis: a.analysis + b.analysis })))

/** Poisson regression like in scripts/reference.mjs: log(rate) = base + slope * (rating - 1500) / 100 */
const RARE = 250
function fit(list, k, parent) {
  const data = list.filter((r) => r.seen[k][0] > 0)
  const exposure = sum(data, (r) => r.seen[k][0])
  const cases = sum(data, (r) => r.seen[k][1])
  const x = (r) => (r.rating - 1500) / 100
  // Too few cases for an own slope
  if (cases < RARE && parent) return [Math.log(Math.max(cases, 0.5) / sum(data, (r) => r.seen[k][0] * Math.exp(parent[1] * x(r)))), parent[1]]
  let [base, slope] = [Math.log(cases / exposure), 0]
  for (let step = 0; step < 30; step++) {
    const m = [0, 0, 0]
    const g = [0, 0]
    for (const r of data) {
      const mu = r.seen[k][0] * Math.exp(base + slope * x(r))
      g[0] += r.seen[k][1] - mu
      g[1] += (r.seen[k][1] - mu) * x(r)
      m[0] += mu
      m[1] += mu * x(r)
      m[2] += mu * x(r) ** 2
    }
    const det = m[0] * m[2] - m[1] ** 2
    base += (g[0] * m[2] - g[1] * m[1]) / det
    slope += (g[1] * m[0] - g[0] * m[1]) / det
  }
  return [base, slope]
}
const fitAll = (list) => {
  const fits = []
  // Parents come before their parts
  const all = SKILLS.indexOf('tacticalMistake')
  SKILLS.forEach((skill, k) => (fits[k] = fit(list, k, fits[SKILLS.indexOf(parentOf(skill))] ?? fits[all] ?? fit(list, all))))
  return fits
}
const online = (r, k) => r.seen[k][0] * expectedRate(SKILLS[k], 'classical', r.rating)
const board = (fits) => (r, k) => r.seen[k][0] * Math.exp(fits[k][0] + (fits[k][1] * (r.rating - 1500)) / 100)

const fits = fitAll(rows)
const BANDS = [1400, 1600, 1800, 2000, 2150, 2300]
SKILLS.forEach((skill, k) => {
  const seen = (list) => sum(list, (r) => r.seen[k][1])
  const mu = rows.map((r) => board(fits)(r, k))
  const dispersion = rows.reduce((d, r, i) => d + (mu[i] ? (r.seen[k][1] - mu[i]) ** 2 / mu[i] : 0), 0) / mu.filter(Boolean).length
  const bands = BANDS.slice(1).map((to, i) => rows.filter((r) => r.elo >= BANDS[i] && r.elo < to)).map((list) => (seen(list) / sum(list, (r) => board(fits)(r, k))).toFixed(2))
  console.log(`${skill.padEnd(20)} ${String(seen(rows)).padStart(6)} cases, ${(seen(rows) / sum(rows, (r) => online(r, k))).toFixed(2)} times online, scatter ${dispersion.toFixed(2)} (${dispersionOf(skill).toFixed(2)} online), fit by Elo ${bands.join(' ')}`)
})

// Do the rates predict other players? Half of the players gives them, the other half checks them.
const deviance = (n, expected) => 2 * ((n ? n * Math.log(n / expected) : 0) - (n - expected))
const [one, two] = [0, 1].map((half) => rows.filter((r) => Number(r.who) % 2 === half))
const people = [...Map.groupBy(two, (r) => r.who).values()].filter((list) => list.length >= 5)
const loss = (rate) => sum(people, (list) => sum(SKILLS, (s) => {
  const k = SKILLS.indexOf(s)
  const expected = sum(list, (r) => rate(r, k))
  return expected > 0.05 ? deviance(sum(list, (r) => r.seen[k][1]), expected) / dispersionOf(s) : 0
}))
console.log(`${people.length} other players, error with the rates from online games: 100%, with own rates: ${((100 * loss(board(fitAll(one)))) / loss(online)).toFixed(1)}%`)
// Verdicts for these players, as if each had only these games
const verdicts = (rate) => {
  const found = { weakness: 0, strength: 0 }
  for (const list of people) SKILLS.forEach((skill, k) => {
    const expected = sum(list, (r) => rate(r, k))
    if (!expected) return
    const verdict = verdictOf({ ratio: sum(list, (r) => r.seen[k][1]) / expected, error: Math.sqrt(dispersionOf(skill) / expected) }, skill === 'savedGame', parentOf(skill) ? AREA_SIGMA : MIN_SIGMA)
    if (verdict in found) found[verdict]++
  })
  return `${found.weakness} weaknesses, ${found.strength} strengths`
}
console.log(`found with the rates from online games: ${verdicts(online)}, with own rates: ${verdicts(board(fitAll(one)))}`)
console.log(`const BOARD: Record<Skill, readonly [base: number, slope: number]> = {`)
for (let i = 0; i < SKILLS.length; i += 5) console.log(`  ${SKILLS.slice(i, i + 5).map((s, j) => `${s}: [${fits[i + j].map((v) => Number(v.toFixed(3))).join(', ')}]`).join(', ')},`)
console.log('}')

// How a typical game over the board is played, for the scales of the type of player: base, slope per 100 points, White
function solve(A, b) {
  const M = A.map((row, i) => [...row, b[i]])
  for (let i = 0; i < M.length; i++) for (let k = 0; k < M.length; k++) if (k !== i) M[k] = M[k].map((v, j) => v - (M[k][i] / M[i][i]) * M[i][j])
  return M.map((row, i) => row.at(-1) / row[i])
}
const styles = {}
for (const trait of TRAITS) {
  const data = rows.filter((r) => r.traits[trait] !== null)
  const X = data.map((r) => [1, (r.rating - 1500) / 100, +(r.color === 'white')])
  const [base, slope, white] = solve([0, 1, 2].map((i) => [0, 1, 2].map((j) => sum(X, (x) => x[i] * x[j]))), [0, 1, 2].map((i) => X.reduce((n, x, k) => n + x[i] * data[k].traits[trait], 0))).map((v) => Number(v.toFixed(4)))
  styles[trait] = { base, slope, white }
  const off = (list) => (sum(list, (r) => deviation(trait, r.traits[trait], r.rating, 'classical', r.color)) / list.length).toFixed(2)
  console.log(`${trait}: compared with long games online ${off(data)} units of the scatter between games, by Elo ${BANDS.slice(1).map((to, i) => off(data.filter((r) => r.elo >= BANDS[i] && r.elo < to))).join(' ')}`)
}
writeFileSync('src/analysis/style-board.json', JSON.stringify(styles, null, 1) + '\n')
