// Builds src/analysis/openings.json from the free list of Lichess (CC0): https://github.com/lichess-org/chess-openings
// usage: node scripts/openings.mjs

import { writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const entries = []
for (const letter of 'abcde') {
  const response = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${letter}.tsv`)
  if (!response.ok) throw new Error(`${letter}.tsv: ${response.status}`)
  for (const line of (await response.text()).trim().split('\n').slice(1)) {
    const [, name, pgn] = line.split('\t')
    entries.push({ family: name.split(/[:,]/)[0].trim(), moves: pgn.replace(/\d+\.+/g, ' ').trim().split(/\s+/) })
  }
}
// The shortest way to a position names it
entries.sort((a, b) => a.moves.length - b.moves.length)
const names = [...new Set(entries.map((e) => e.family))].sort()
const positions = {}
for (const { family, moves } of entries) {
  const chess = new Chess()
  moves.forEach((m) => chess.move(m))
  positions[chess.fen().split(' ').slice(0, 2).join(' ')] ??= names.indexOf(family)
}
writeFileSync('src/analysis/openings.json', JSON.stringify({ names, positions }))
console.log(`${names.length} openings, ${Object.keys(positions).length} positions`)
