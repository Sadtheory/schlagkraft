// Checks how well the older half of a player's games predicts the newer half, and computes `SPREADS` of
// src/analysis/reference.ts, by how much players of the same rating differ in each skill.
// usage: node scripts/forecast.mjs <games.ndjson>, analysed games of many single players from the Lichess API with
// evals=true&clocks=true. Everybody with at least 60 games in the file counts.

import { fork } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const load = async (path) => (await runnerImport(path, { configFile: false, logLevel: 'error' })).module
const { fromLichess } = await load('./src/import/lichess.ts')
const { observe, SKILLS, parentOf } = await load('./src/analysis/skills.ts')
const { dispersionOf, expectedRate, likelyRatio } = await load('./src/analysis/reference.ts')
const { AREA_SIGMA, MIN_SIGMA, verdictOf } = await load('./src/analysis/profile.ts')
const { AREAS } = await load('./src/analysis/types.ts')

const SPEEDS = ['classical', 'rapid', 'blitz']
const MIN_GAMES = 60
const PARTS = 4

const lines = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.trim())
if (process.send) {
  const book = JSON.parse(readFileSync('src/analysis/openings.json', 'utf8'))
  const names = new Set(JSON.parse(process.argv[4]))
  const rows = []
  for (const line of lines.filter((_, i) => i % PARTS === Number(process.argv[3]))) {
    const raw = JSON.parse(line)
    for (const { user, rating } of Object.values(raw.players)) {
      if (!user || !names.has(user.id) || !rating) continue
      const game = fromLichess(raw, user.id)
      if (!game?.evals || !SPEEDS.includes(game.speed)) continue
      const seen = observe(game, book)
      rows.push({ who: user.id, at: raw.createdAt, rating, speed: game.speed, seen: SKILLS.map((s) => [seen[s].exposure, seen[s].events.length]) })
    }
  }
  process.send(rows, () => process.exit(0))
  await new Promise(() => {})
}

const games = new Map()
for (const line of lines) for (const { user } of Object.values(JSON.parse(line).players)) if (user) games.set(user.id, (games.get(user.id) ?? 0) + 1)
const names = JSON.stringify([...games].filter(([, n]) => n >= MIN_GAMES).map(([id]) => id))
const rows = (await Promise.all(
  Array.from({ length: PARTS }, (_, i) => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [process.argv[2], String(i), names])
    child.once('message', resolve)
    child.once('exit', (code) => code && reject(new Error(`part ${i} failed`)))
  })),
)).flat().sort((a, b) => a.at - b.at)

/** Skills and the types of player that consist of several */
const GROUPS = { ...Object.fromEntries(SKILLS.map((s) => [s, [s]])), ...Object.fromEntries(Object.entries(AREAS).filter(([, skills]) => skills.length > 1)) }
const KEYS = Object.keys(GROUPS)
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0)
/** observed and expected cases, and the variance expected from chance */
function count(list, key) {
  const total = { seen: 0, typical: 0, variance: 0 }
  for (const skill of GROUPS[key]) {
    const i = SKILLS.indexOf(skill)
    for (const r of list) {
      const typical = r.seen[i][0] * expectedRate(skill, r.speed, r.rating)
      total.seen += r.seen[i][1]
      total.typical += typical
      total.variance += dispersionOf(skill) * typical
    }
  }
  return total
}
const halves = (lists) => lists.map((list) => {
  const half = list.length >> 1
  const parts = [list.slice(0, half), list.slice(half)]
  return KEYS.map((key) => parts.map((part) => count(part, key)))
})
const lists = [...Map.groupBy(rows, (r) => r.who).values()].filter((l) => l.length >= MIN_GAMES)
const players = halves(lists)
console.log(`${players.length} players, ${sum(lists, (l) => l.length)} games`)

/** Measured with few cases the spread is uncertain, then it is pulled towards a usual one */
const USUAL = 0.17
/** By how much the squares of the spreads differ between skills, roughly */
const VARIETY = 0.04
/** What stays the same in both halves is the player, the rest is chance */
function spreadOf(k, list) {
  const known = list.map((p) => p[k]).filter(([a, b]) => a.typical > 0 && b.typical > 0)
  const mean = (10 + sum(known, ([a, b]) => a.seen + b.seen)) / (10 + sum(known, ([a, b]) => a.typical + b.typical))
  const weight = ([a, b]) => Math.sqrt(a.typical * b.typical)
  const shared = sum(known, (h) => weight(h) * (h[0].seen / h[0].typical / mean - 1) * (h[1].seen / h[1].typical / mean - 1)) / sum(known, weight)
  const noise = Math.sqrt(sum(known, ([a, b]) => (a.variance / a.typical) * (b.variance / b.typical))) / sum(known, weight)
  const certain = VARIETY ** 2 / (VARIETY ** 2 + noise ** 2)
  return Math.sqrt(Math.max(0.1 ** 2, USUAL ** 2 + (shared - USUAL ** 2) * certain))
}
console.log(`const SPREADS: Record<Skill | 'tactician' | 'strategist' | 'clock', number> = {\n  ${KEYS.map((key, k) => `${key}: ${spreadOf(k, players).toFixed(2)}`).join(', ')},\n}`)

// How far is the newer half from the prediction? Each spread comes from the other players only.
const deviance = (n, expected) => 2 * ((n ? n * Math.log(n / expected) : 0) - (n - expected))
const loss = { 'like everybody': 0, 'as measured': 0, 'spread of 20% for all': 0, 'spread by skill': 0 }
players.forEach((player, i) => {
  const others = players.filter((_, j) => j !== i)
  SKILLS.forEach((skill, k) => {
    const [a, b] = player[k]
    if (a.typical < 0.05 || b.typical < 0.05) return
    const [ratio, error] = [a.seen / a.typical, Math.sqrt(a.variance) / a.typical]
    const add = (name, guess) => (loss[name] += deviance(b.seen, b.typical * guess) / dispersionOf(skill))
    add('like everybody', 1)
    add('as measured', Math.max(ratio, 0.5 / a.typical, 0.05))
    add('spread of 20% for all', likelyRatio(ratio, error, 0.2))
    add('spread by skill', likelyRatio(ratio, error, spreadOf(k, others)))
  })
})
for (const [name, value] of Object.entries(loss)) console.log(`error of the prediction, ${name}: ${((100 * value) / loss['like everybody']).toFixed(1)}%`)

/** Verdicts from the older half, and how often the newer half is on the same side */
function verdicts(list, keys = SKILLS) {
  const found = { weakness: [0, 0], strength: [0, 0] }
  for (const player of list) keys.forEach((skill) => {
    const [a, b] = player[KEYS.indexOf(skill)]
    // More is better there
    if (skill === 'savedGame' || !a.typical || b.typical < 1) return
    const verdict = verdictOf({ ratio: a.seen / a.typical, error: Math.sqrt(a.variance) / a.typical }, false, SKILLS.includes(skill) && parentOf(skill) ? AREA_SIGMA : MIN_SIGMA)
    if (!found[verdict]) return
    found[verdict][0]++
    found[verdict][1] += verdict === 'weakness' ? b.seen > b.typical : b.seen < b.typical
  })
  return found
}
for (const [name, [n, held]] of Object.entries(verdicts(players))) console.log(`${name}: ${n} found, ${Math.round((100 * held) / n)}% hold`)
// The types of player are named by their strengths
const TYPE_KEYS = Object.entries(AREAS).map(([type, skills]) => (skills.length > 1 ? type : skills[0]))
const types = verdicts(players, TYPE_KEYS).strength
console.log(`strengths that name a type: ${types[0]} found, ${Math.round((100 * types[1]) / types[0])}% hold`)
// Games dealt out at random have no strengths and weaknesses, so everything found there is chance
let seed = 1
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const ROUNDS = 6
const chance = { weakness: 0, strength: 0 }
for (let round = 0; round < ROUNDS; round++) {
  const deck = lists.flat()
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  const found = verdicts(halves(lists.map((l) => deck.splice(0, l.length))))
  for (const name of Object.keys(chance)) chance[name] += found[name][0] / ROUNDS
}
console.log(`by chance: ${chance.weakness.toFixed(0)} weaknesses, ${chance.strength.toFixed(0)} strengths`)
