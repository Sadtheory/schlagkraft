import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// Svelte removes spaces at the edges of a block: `{#if a}Topic: {/if}{b}` becomes "Topic:b". Written as {' '} they stay.
it('has no spaces that Svelte removes', () => {
  const found: string[] = []
  for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.svelte'))) {
    readFileSync(`src/${file}`, 'utf8').split('\n').forEach((line, i) => {
      const start = /\{(?:#(?:if|each|key)|:else)(?:[^{}]|\{[^{}]*\})*\} +(?=\S)/.test(line)
      const end = /\S +\{(?:\/(?:if|each|key)|:else)/.test(line)
      if (start || end) found.push(`${file}:${i + 1} ${line.trim()}`)
    })
  }
  expect(found).toEqual([])
})
