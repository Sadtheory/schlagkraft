// Asks Lichess for the permission to read private studies: OAuth 2 with PKCE, https://lichess.org/api#tag/OAuth
// The login happens on lichess.org, this page never sees a password. The permission covers nothing but reading
// studies. It is only kept in memory and given back as soon as the studies are loaded.

import { request } from './http'

const LICHESS = 'https://lichess.org'
/** Lichess needs no registration, any name will do. It is shown when asking for the permission. */
const CLIENT = 'schlagkraft'
/** Survives the way to Lichess and back, but not the tab */
const PENDING = 'schachplan-lichess-login'

interface Pending {
  verifier: string
  state: string
  studies: string
}

export type Return = { studies: string; code: string; verifier: string } | { studies: string; failed: 'denied' | 'invalid' }

const ownAddress = () => location.origin + location.pathname

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = (length: number) => base64url(crypto.getRandomValues(new Uint8Array(length)))

/** Leaves the page. Throws if the browser refuses storage, because the answer could not be checked then. */
export async function askPermission(studies: string): Promise<void> {
  const pending: Pending = { verifier: random(64), state: random(16), studies }
  sessionStorage.setItem(PENDING, JSON.stringify(pending))
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pending.verifier))))
  const query = new URLSearchParams({
    response_type: 'code', client_id: CLIENT, redirect_uri: ownAddress(), scope: 'study:read',
    code_challenge_method: 'S256', code_challenge: challenge, state: pending.state,
  })
  location.assign(`${LICHESS}/oauth?${query}`)
}

/** The answer of Lichess in the address, which is removed from there. Null on a normal visit. */
export function takeReturn(): Return | null {
  const query = new URLSearchParams(location.search)
  const code = query.get('code')
  if (!query.has('state') || (!code && !query.has('error'))) return null
  history.replaceState(null, '', ownAddress())
  let pending: Pending | null = null
  try {
    pending = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null') as Pending | null
    sessionStorage.removeItem(PENDING)
  } catch {
    // treated like an answer nobody asked for
  }
  // Someone else could have made this link
  if (!pending || pending.state !== query.get('state')) return { studies: pending?.studies ?? '', failed: 'invalid' }
  return code ? { studies: pending.studies, code, verifier: pending.verifier } : { studies: pending.studies, failed: 'denied' }
}

/** Runs `use` with the permission and gives it back afterwards, whatever happens */
export async function withPermission<T>({ code, verifier }: { code: string; verifier: string }, use: (token: string) => Promise<T>): Promise<T> {
  const response = await request(`${LICHESS}/api/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: ownAddress(), client_id: CLIENT }),
  })
  const { access_token: token } = (await response.json()) as { access_token: string }
  try {
    return await use(token)
  } finally {
    await fetch(`${LICHESS}/api/token`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {})
  }
}
