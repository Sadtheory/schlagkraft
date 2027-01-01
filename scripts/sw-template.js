// Service worker: Schlagkraft starts without the internet. scripts/service-worker.ts fills in the files at build time.
//
// - The page itself comes from the server if there is one, so an update is seen at once.
// - Files of the page are stored when it is installed, under a name that changes with every build.
// - Stockfish is large, so it is stored when it is first used.
// - Requests to Lichess and Chess.com are not touched.

const FILES = __FILES__
const PAGE = 'schlagkraft-page-__VERSION__'
const ENGINE = 'schlagkraft-engine-__ENGINE__'
const urls = new Set(FILES.map((file) => new URL(file, self.registration.scope).href))
const engine = new URL('engine/', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGE)
      .then((cache) => cache.addAll([...urls].map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  // Other projects can live under the same address, so only own caches are removed
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('schlagkraft-') && n !== PAGE && n !== ENGINE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

const stored = async (name, request) => (await caches.open(name)).match(request)

async function fromEngine(request) {
  const known = await stored(ENGINE, request)
  if (known) return known
  const response = await fetch(request)
  if (response.ok) {
    const copy = response.clone()
    void caches.open(ENGINE).then((cache) => cache.put(request, copy)).catch(() => {})
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = request.url.split(/[?#]/)[0]
  if (request.mode === 'navigate') {
    if (url === self.registration.scope || url === `${self.registration.scope}index.html`) {
      event.respondWith(fetch(request).catch(async () => (await stored(PAGE, `${self.registration.scope}index.html`)) ?? Response.error()))
    }
  } else if (urls.has(url)) event.respondWith(stored(PAGE, url).then((known) => known ?? fetch(request)))
  else if (/\.(js|wasm)$/.test(url) && url.startsWith(engine)) event.respondWith(fromEngine(request))
})
