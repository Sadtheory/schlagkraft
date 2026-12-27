// Small settings in localStorage, under the first name of this project. Without it they last until the page is reloaded.

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`schachplan-${key}`)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(`schachplan-${key}`, JSON.stringify(value))
  } catch {
    // storage blocked or full
  }
}
