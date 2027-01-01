import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { rulesVersion } from './scripts/rules-version.ts'
import { serviceWorker } from './scripts/service-worker.ts'

// The page may only run its own code and only talk to the two chess sites, even if something else got into it.
// Only in the build, because the dev server needs inline scripts and a web socket.
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "manifest-src 'self'",
  "connect-src 'self' https://lichess.org https://api.chess.com",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function securityPolicy(): Plugin {
  return {
    name: 'security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  }
}

export default defineConfig({
  // Relative, so that the page works under any address, for example <name>.github.io/schlagkraft/
  base: './',
  plugins: [svelte(), rulesVersion(), securityPolicy(), serviceWorker()],
  build: { license: { fileName: 'licenses.md' } },
  server: { port: 5181, strictPort: true },
})
