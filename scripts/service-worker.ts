// Vite plugin: writes sw.js with the list of all files of this build. Its version is a hash of their contents.

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Needed to start. The example is only loaded on request. */
const isNeeded = (file: string) => /^(index\.html|theme\.js|manifest\.webmanifest|icon.*\.(svg|png)|assets\/(?!games-).*)$/.test(file)

export function serviceWorker(): Plugin {
  let root = ''
  let out = ''
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root
      out = join(config.root, config.build.outDir)
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/'))
        .sort()
      const hash = (list: string[]) => {
        const sum = createHash('sha256')
        for (const file of list) sum.update(file).update(readFileSync(join(out, file)))
        return sum.digest('hex').slice(0, 12)
      }
      const needed = files.filter(isNeeded)
      const text = readFileSync(join(root, 'scripts/sw-template.js'), 'utf8')
        .replace('__FILES__', JSON.stringify(needed))
        .replace('__VERSION__', hash(needed))
        .replace('__ENGINE__', hash(files.filter((f) => f.startsWith('engine/'))))
      writeFileSync(join(out, 'sw.js'), text)
    },
  }
}
