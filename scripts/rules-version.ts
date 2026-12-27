// Vite plugin: `virtual:rules-version` is a hash of everything the stored results of a game depend on.
// They are computed again as soon as a rule changes, and nobody has to remember to raise a number.

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

const ID = 'virtual:rules-version'

export function rulesVersion(): Plugin {
  let root = ''
  return {
    name: 'rules-version',
    configResolved: (config) => void (root = config.root),
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load(id) {
      if (id !== `\0${ID}`) return
      const folder = resolve(root, 'src/analysis')
      // The engine run is not part of the rules, its result is checked with the signature of each game
      const files = readdirSync(folder).filter((name) => name !== 'analyse.ts').sort().map((name) => resolve(folder, name))
      const hash = createHash('sha256')
      for (const file of files) {
        this.addWatchFile(file)
        // Line endings differ between systems
        hash.update(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'))
      }
      return `export default ${JSON.stringify(hash.digest('hex').slice(0, 16))}`
    },
  }
}
