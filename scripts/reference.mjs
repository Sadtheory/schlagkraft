// Computes the typical rates for src/analysis/reference.ts from analysed Lichess games and writes
// src/analysis/opening-values.json, the typical position after ten moves for each opening.
// usage: node scripts/reference.mjs <games.ndjson>, as returned by the Lichess API with evals=true&clocks=true

import { fork } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const load = async (path) => (await runnerImport(path, { configFile: false, logLevel: 'error' })).module
const { fromLichess } = await load('./src/import/lichess.ts')
const { observe, SKILLS, parentOf } = await load('./src/analysis/skills.ts')
const { TRADES } = await load('./src/analysis/subareas.ts')
const { openingChances, openingOf } = await load('./src/analysis/openings.ts')

const book = JSON.parse(readFileSync('src/analysis/openings.json', 'utf8'))

const SPEEDS = ['classical', 'rapid', 'blitz', 'bullet']
const rows = []
const started = performance.now()
let games = 0
/** Replaying the games takes longest, so several processes share it. Only those have a part. */
const PARTS = 4
const part = process.send ? Number(process.argv[3]) : -1
if (!process.send) {
  const results = await Promise.all(
    Array.from({ length: PARTS }, (_, i) => new Promise((resolve, reject) => {
      const child = fork(fileURLToPath(import.meta.url), [process.argv[2], String(i)])
      child.once('message', resolve)
      child.once('exit', (code) => code && reject(new Error(`part ${i} failed`)))
    })),
  )
  for (const result of results) {
    games += result.games
    rows.push(...result.rows)
  }
}
const compact = (seen) => Object.fromEntries(Object.entries(seen).map(([skill, { exposure, events }]) => [skill, { exposure, count: events.length }]))
let index = 0
for (const line of readFileSync(process.argv[2], 'utf8').split('\n')) {
  if (!line.trim() || index++ % PARTS !== part) continue
  const raw = JSON.parse(line)
  let used = false
  let moves
  for (const color of ['white', 'black']) {
    const player = raw.players[color]
    const game = player.user && fromLichess(raw, player.user.id)
    if (!game?.evals || !SPEEDS.includes(game.speed) || player.rating < 700 || player.rating > 2300) continue
    used = true
    // The same list for both sides, so that the game is only replayed once
    game.moves = moves ??= game.moves
    rows.push({ rating: player.rating, speed: game.speed, color, chances: openingChances(game), opening: openingOf(game, book), seen: compact(observe(game, book)) })
  }
  if (used) games++
}
if (process.send) {
  process.send({ games, rows }, () => process.exit(0))
  await new Promise(() => {})
}
const seconds = (performance.now() - started) / 1000
const sum = (list, f) => list.reduce((s, r) => s + f(r), 0)
console.log(`${games} games, ${rows.length} sides, ${sum(rows, (r) => r.seen.hungPiece.exposure)} moves, ${((seconds / rows.length) * 1000).toFixed(1)} ms per side`)
console.log(Object.fromEntries(SPEEDS.map((s) => [s, rows.filter((r) => r.speed === s).length])))
const PRIOR = 30
const typical = {}
for (const color of ['white', 'black']) {
  const values = rows.filter((r) => r.color === color && r.chances !== null)
  const mean = sum(values, (r) => r.chances) / values.length
  console.log(`after ten moves, ${color}: ${mean.toFixed(1)}, deviation ${Math.sqrt(sum(values, (r) => (r.chances - mean) ** 2) / values.length).toFixed(1)}`)
  // Rare openings are pulled towards the mean of the colour
  const names = [...new Set(values.map((r) => r.opening).filter(Boolean))].sort()
  typical[color] = { '': Number(mean.toFixed(1)) }
  for (const name of names) {
    const own = values.filter((r) => r.opening === name)
    if (own.length >= 10) typical[color][name] = Number(((sum(own, (r) => r.chances) + PRIOR * mean) / (own.length + PRIOR)).toFixed(1))
  }
}
writeFileSync('src/analysis/opening-values.json', JSON.stringify(typical, null, 1) + '\n')

/** Solves A x = b */
function solve(A, b) {
  const M = A.map((row, i) => [...row, b[i]])
  for (let i = 0; i < M.length; i++) {
    const p = M.slice(i).reduce((best, _, k) => (Math.abs(M[i + k][i]) > Math.abs(M[best][i]) ? i + k : best), i)
    ;[M[i], M[p]] = [M[p], M[i]]
    for (let k = 0; k < M.length; k++) if (k !== i) M[k] = M[k].map((v, j) => v - (M[k][i] / M[i][i]) * M[i][j])
  }
  return M.map((row, i) => row.at(-1) / row[i])
}

// Poisson regression: log(rate) = base + slope * (rating - 1500) / 100 + offset of the speed, rapid is 0
const features = (r) => [1, (r.rating - 1500) / 100, +(r.speed === 'classical'), +(r.speed === 'blitz'), +(r.speed === 'bullet')]
/** Too few cases for an own slope and own speeds */
const RARE = 250
const fits = {}
// The kinds of trades are measured per trade, so they share a fit over all trades
const ALL_TRADES = 'allTrades'
for (const r of rows) r.seen[ALL_TRADES] = { exposure: sum(TRADES, (t) => r.seen[t].exposure), count: sum(TRADES, (t) => r.seen[t].count) }
const parent = (skill) => (TRADES.includes(skill) ? ALL_TRADES : parentOf(skill))
for (const skill of SKILLS.flatMap((s) => (s === TRADES[0] ? [ALL_TRADES, s] : [s]))) {
  const exposure = (r) => r.seen[skill].exposure
  const cases = (r) => r.seen[skill].count
  const data = rows.filter((r) => exposure(r) > 0)
  const total = sum(data, (r) => cases(r))
  let w = [Math.log(total / sum(data, exposure)), 0, 0, 0, 0]
  for (let step = 0; step < 30; step++) {
    // A weak pull to zero keeps speeds with few games from running away
    const ridge = [0, 0, 5, 5, 5]
    const gradient = w.map((v, i) => -ridge[i] * v)
    const hessian = w.map((_, i) => w.map((_, j) => (i === j ? ridge[i] : 0)))
    for (const r of data) {
      const x = features(r)
      const mu = exposure(r) * Math.exp(x.reduce((s, v, i) => s + v * w[i], 0))
      x.forEach((v, i) => {
        gradient[i] += v * (cases(r) - mu)
        x.forEach((u, j) => (hessian[i][j] += v * u * mu))
      })
    }
    const change = solve(hessian, gradient)
    w = w.map((v, i) => v + change[i])
  }
  // Rare areas only get their own level, the rest comes from their phase, which is printed before them
  const phase = fits[parent(skill)]
  if (total < RARE && phase) {
    const usual = sum(data, (r) => exposure(r) * Math.exp(features(r).reduce((s, v, k) => (k ? s + v * phase[k] : s), 0)))
    w = [Math.log(total / usual), ...phase.slice(1)]
  }
  fits[skill] = w
  // Observed against fitted per rating band shows whether the straight line is good enough
  const bands = [700, 1000, 1200, 1400, 1600, 1800, 2000].map((from, i, all) => {
    const band = data.filter((r) => r.rating >= from && r.rating < (all[i + 1] ?? 2300))
    const fitted = sum(band, (r) => exposure(r) * Math.exp(features(r).reduce((s, v, k) => s + v * w[k], 0)))
    return `${from}: ${sum(band, (r) => cases(r))}/${fitted.toFixed(0)}`
  })
  const mu = data.map((r) => exposure(r) * Math.exp(features(r).reduce((s, v, k) => s + v * w[k], 0)))
  const dispersion = data.reduce((s, r, i) => s + (cases(r) - mu[i]) ** 2 / mu[i], 0) / data.length
  const [base, slope, classical, blitz, bullet] = w.map((v) => Number(v.toFixed(3)))
  // Only a step on the way
  if (skill === ALL_TRADES) continue
  console.log(`  ${skill}: { base: ${base}, slope: ${slope}, classical: ${classical}, blitz: ${blitz}, bullet: ${bullet}, dispersion: ${dispersion.toFixed(2)} }, // ${total} cases`)
  console.log(`     ${bands.join('  ')}`)
}
