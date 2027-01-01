// Puts together the example for new visitors, src/example/games.json: a made-up player whose games come from many
// different players on Lichess. Nobody gives more than a few games and no names or links are kept.
// Games are picked so that the result has something to show: pieces are left hanging, endgames go well.
// usage: node scripts/example.mjs <games.ndjson>..., as returned by the Lichess API with evals=true&clocks=true

import { readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const load = async (path) => (await runnerImport(path, { configFile: false, logLevel: 'error' })).module
const { fromLichess } = await load('./src/import/lichess.ts')
const { observe } = await load('./src/analysis/skills.ts')
const { openingOf } = await load('./src/analysis/openings.ts')
const { buildProfile } = await load('./src/analysis/profile.ts')
const { readExample } = await load('./src/example/example.ts')
const book = JSON.parse(readFileSync('src/analysis/openings.json', 'utf8'))

const GAMES = 240
const DAYS = 330
const PER_PLAYER = 4
/** What the made-up player plays, by the first moves */
const REPERTOIRE = {
  white: [/^e4 e5 Nf3 Nc6 Bc4/, /^e4 c5/, /^e4 e6/, /^e4 c6/, /^e4 d5/, /^e4 (d6|g6|Nf6)/],
  black: [/^e4 c5/, /^d4 d5/, /^d4 Nf6/, /^c4/, /^Nf3/],
}
// The same file every time
let seed = 7
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const pool = []
const known = new Set()
for (const file of process.argv.slice(2)) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const raw = JSON.parse(line)
    if (known.has(raw.id)) continue
    known.add(raw.id)
    for (const { user, rating } of Object.values(raw.players)) {
      if (!user || !(rating >= 1450 && rating <= 1650)) continue
      const game = fromLichess(raw, user.id)
      if (!game?.evals || !game.clocks || !game.myRating || !game.opponentRating || !['classical', 'rapid', 'blitz'].includes(game.speed)) continue
      if (game.evals.includes(null) || game.moves.length < 24 || game.moves.length > 130) continue
      if (!REPERTOIRE[game.color].some((r) => r.test(game.moves.join(' ')))) continue
      const seen = observe(game, book)
      openingOf(game, book)
      const many = (...skills) => skills.reduce((sum, s) => sum + seen[s].events.length, 0)
      const rank = many('hungPiece') * 0.35 - many('endgame') * 0.4 - many('timeTrouble') * 0.3 + (game.speed === 'blitz' ? -0.4 : 0.4) + random() * 2.2
      pool.push({ game, who: user.id, rank })
    }
  }
}
pool.sort((a, b) => b.rank - a.rank)
const taken = new Map()
const chosen = pool
  .filter(({ who }) => {
    const n = (taken.get(who) ?? 0) + 1
    taken.set(who, n)
    return n <= PER_PLAYER
  })
  .slice(0, GAMES)
  .map((p) => ({ ...p, order: random() }))
  .sort((a, b) => a.order - b.order)
console.log(`${pool.length} games in the pool, ${new Set(chosen.map((c) => c.who)).size} players`)

const packed = chosen.map(({ game: g }, i) => ({
  day: Math.round(((i + 0.5) / GAMES) * DAYS),
  color: g.color[0],
  score: g.score,
  speed: g.speed,
  ratings: [g.myRating, g.opponentRating],
  control: [g.control.base, g.control.increment],
  moves: g.moves.join(' '),
  clocks: g.clocks.map(Math.round).join(' '),
  evals: g.evals.map((e) => ('mate' in e ? `#${e.mate}` : e.cp)).join(' '),
  best: Object.entries(g.best ?? {}).map(([ply, move]) => `${ply}${move}`).join(' '),
}))
writeFileSync('src/example/games.json', `[\n${packed.map((g) => JSON.stringify(g)).join(',\n')}\n]\n`)

const games = readExample(packed, Date.now())
for (const g of games) observe(g, book)
const result = buildProfile(games, Date.now(), null, book)
for (const verdict of ['weakness', 'strength']) console.log(verdict, result.skills.filter((s) => s.verdict === verdict).map((s) => `${s.skill} ${s.ratio.toFixed(2)}`).join(', '))
console.log(result.player?.type, result.player?.second, result.player?.weakSpot?.skill, result.style?.own.map((o) => `${o.name} ${o.games} ${o.verdict}`))
