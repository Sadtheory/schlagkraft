// Computes src/analysis/style-values.json: how players usually play, how much they differ, and what
// kind of games each opening leads to.
// usage: node scripts/style.mjs <games.ndjson>, as returned by the Lichess API with evals=true

import { fork } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const OUT = 'src/analysis/style-values.json'
const PARTS = 4
const part = process.send ? Number(process.argv[3]) : -1
const load = async (path) => (await runnerImport(path, { configFile: false, logLevel: 'error' })).module
if (part < 0 && !existsSync(OUT)) writeFileSync(OUT, '{"traits":{},"openings":{"white":{},"black":{}}}\n')
const { TRAITS, traitsOf } = await load('./src/analysis/traits.ts')

if (part >= 0) {
  const { fromLichess } = await load('./src/import/lichess.ts')
  const { openingOf } = await load('./src/analysis/openings.ts')
  const book = JSON.parse(readFileSync('src/analysis/openings.json', 'utf8'))
  const rows = []
  let index = 0
  for (const line of readFileSync(process.argv[2], 'utf8').split('\n')) {
    if (!line.trim() || index++ % PARTS !== part) continue
    const raw = JSON.parse(line)
    let moves
    for (const color of ['white', 'black']) {
      const player = raw.players[color]
      const game = player.user && fromLichess(raw, player.user.id)
      if (!game?.evals || !['classical', 'rapid', 'blitz', 'bullet'].includes(game.speed) || player.rating < 700 || player.rating > 2300) continue
      // The same list for both sides, so that the game is only replayed once
      game.moves = moves ??= game.moves
      const expected = 1 / (1 + 10 ** ((game.opponentRating - game.myRating) / 400))
      rows.push({ player: player.user.id, rating: player.rating, speed: game.speed, color, surprise: game.score - expected, opening: openingOf(game, book), traits: traitsOf(game, book) })
    }
  }
  process.send(rows, () => process.exit(0))
  await new Promise(() => {})
}

const rows = (await Promise.all(
  Array.from({ length: PARTS }, (_, i) => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [process.argv[2], String(i)])
    child.once('message', resolve)
    child.once('exit', (code) => code && reject(new Error(`part ${i} failed`)))
  })),
)).flat()

const sum = (list, f = (v) => v) => list.reduce((s, v) => s + f(v), 0)
const mean = (list) => sum(list) / list.length
const round = (n, digits = 3) => Number(n.toFixed(digits))

function solve(A, b) {
  const M = A.map((row, i) => [...row, b[i]])
  for (let i = 0; i < M.length; i++) {
    const p = M.slice(i).reduce((best, _, k) => (Math.abs(M[i + k][i]) > Math.abs(M[best][i]) ? i + k : best), i)
    ;[M[i], M[p]] = [M[p], M[i]]
    for (let k = 0; k < M.length; k++) if (k !== i) M[k] = M[k].map((v, j) => v - (M[k][i] / M[i][i]) * M[i][j])
  }
  return M.map((row, i) => row.at(-1) / row[i])
}

const features = (r) => [1, (r.rating - 1500) / 100, +(r.speed === 'classical'), +(r.speed === 'blitz'), +(r.speed === 'bullet'), +(r.color === 'white')]
/** Players with this many games show how much players differ */
const MANY = 8
const traits = {}
for (const r of rows) r.z = {}
for (const trait of TRAITS) {
  const data = rows.filter((r) => r.traits[trait] !== null)
  const X = data.map(features)
  const w = solve(X[0].map((_, i) => X[0].map((_, j) => sum(X, (x) => x[i] * x[j]))), X[0].map((_, i) => sum(X.map((x, k) => x[i] * data[k].traits[trait]))))
  const rest = data.map((r, k) => r.traits[trait] - sum(X[k].map((v, i) => v * w[i])))
  const sd = Math.sqrt(mean(rest.map((v) => v * v)))
  data.forEach((r, k) => (r.z[trait] = rest[k] / sd))
  // Variance between players is what remains of the variance of their means without the scatter of the games
  const players = Object.values(Object.groupBy(data, (r) => r.player)).filter((list) => list.length >= MANY).map((list) => list.map((r) => r.z[trait]))
  const within = sum(players, (list) => sum(list, (v) => (v - mean(list)) ** 2)) / sum(players, (list) => list.length - 1)
  const means = players.map(mean)
  const between = Math.sqrt(Math.max(0, sum(means, (m) => (m - mean(means)) ** 2) / (means.length - 1) - within * mean(players.map((list) => 1 / list.length))))
  const gap = mean(data.filter((r) => r.z[trait] > 0).map((r) => r.surprise)) - mean(data.filter((r) => r.z[trait] <= 0).map((r) => r.surprise))
  const [base, slope, classical, blitz, bullet, white] = w.map((v) => round(v, 4))
  traits[trait] = { base, slope, classical, blitz, bullet, white, sd: round(sd, 4), between: round(between), gap: round(gap) }
  console.log(trait, traits[trait], `${players.length} players`)
}

/** Openings with few games are pulled towards the average game */
const PRIOR = 40
const MIN_GAMES = 30
const openings = { white: {}, black: {} }
writeFileSync(OUT, JSON.stringify({ traits, openings }, null, 1) + '\n')
const { CHOICES } = await load('./src/analysis/style.ts')
for (const { color, openings: names } of Object.values(CHOICES)) {
  for (const [name, members] of Object.entries(names)) {
    const own = rows.filter((r) => r.color === color && members.includes(r.opening))
    console.log(`${color} ${name}: ${own.length}`, own.length < MIN_GAMES ? 'too few' : '')
    if (own.length < MIN_GAMES) continue
    openings[color][name] = {
      games: own.length,
      traits: Object.fromEntries(TRAITS.map((t) => { const v = own.filter((r) => t in r.z).map((r) => r.z[t]); return [t, round(sum(v) / (v.length + PRIOR), 2)] })),
    }
  }
}
writeFileSync(OUT, JSON.stringify({ traits, openings }, null, 1) + '\n')

// As a check: does the type of a player stay the same in two halves of the games?
const { typeOf } = await load('./src/analysis/style.ts')
const position = (list) => Object.fromEntries(TRAITS.map((t) => { const v = list.filter((r) => t in r.z).map((r) => r.z[t]); const b = traits[t].between; return [t, v.length ? (mean(v) / b) * (b * b / (b * b + 1 / v.length)) : 0] }))
const many = Object.values(Object.groupBy(rows, (r) => r.player)).filter((list) => list.length >= 10)
console.log('types', Object.fromEntries(Object.entries(Object.groupBy(many, (l) => typeOf(position(l)).type)).map(([k, v]) => [k, v.length])))
console.log(Object.fromEntries(Object.entries(openings).map(([c, o]) => [c, Object.fromEntries(Object.entries(o).map(([n, v]) => [n, Object.values(v.traits).join(' ')]))])))
