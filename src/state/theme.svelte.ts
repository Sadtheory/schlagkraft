// Colours of the page, the same three choices as in Zugkraft. The colours are in src/style.css.
// public/theme.js applies the stored choice before anything is drawn.

import { readStored, writeStored } from './stored'

export type Theme = 'petrol' | 'night' | 'mist'

/** ground and accent as in style.css, for the buttons and the bar of the browser */
export const THEMES: { id: Theme; de: string; en: string; ground: string; accent: string }[] = [
  { id: 'petrol', de: 'Petrol', en: 'Petrol', ground: '#18242a', accent: '#93cfc4' },
  { id: 'night', de: 'Nachtblau', en: 'Night blue', ground: '#0d0f14', accent: '#7c9cff' },
  { id: 'mist', de: 'Nebel', en: 'Mist', ground: '#cdd8d6', accent: '#24574f' },
]

class ThemeChoice {
  current = $state<Theme>(THEMES.find((x) => x.id === readStored<unknown>('theme', null))?.id ?? 'petrol')

  constructor() {
    this.#apply()
  }

  set(next: Theme): void {
    this.current = next
    this.#apply()
    writeStored('theme', next)
  }

  #apply(): void {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.theme = this.current
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES.find((x) => x.id === this.current)!.ground)
  }
}

export const theme = new ThemeChoice()
