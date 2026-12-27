import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { rulesVersion } from './scripts/rules-version.ts'

export default defineConfig({
  // Relative, so that the page works under any address, for example <name>.github.io/schlagkraft/
  base: './',
  plugins: [svelte(), rulesVersion()],
  build: { license: { fileName: 'licenses.md' } },
  server: { port: 5181, strictPort: true },
})
