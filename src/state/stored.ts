// Small settings in localStorage, under the first name of this project. Without it they last until the page is reloaded.

let readOnly = false
/** About this device and not about the games */
const ALWAYS = ['language', 'theme']

/** From now on nothing about the games is stored, here and in db.ts. Only a reload ends this, see the example in library.svelte.ts. */
export function stopStoring(): void {
  readOnly = true
}
export const isReadOnly = () => readOnly

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`schachplan-${key}`)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writeStored(key: string, value: unknown): void {
  if (readOnly && !ALWAYS.includes(key)) return
  try {
    localStorage.setItem(`schachplan-${key}`, JSON.stringify(value))
  } catch {
    // storage blocked or full
  }
}
