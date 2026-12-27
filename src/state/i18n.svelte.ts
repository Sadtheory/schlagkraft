// Every text sits in the code as a pair t('Deutsch', 'English'), German is the default.

import { readStored, writeStored } from './stored'

export type Language = 'de' | 'en'

class LanguageChoice {
  current = $state<Language>(readStored<Language>('language', 'de') === 'en' ? 'en' : 'de')

  constructor() {
    if (typeof document !== 'undefined') document.documentElement.lang = this.current
  }

  set(next: Language): void {
    this.current = next
    document.documentElement.lang = next
    writeStored('language', next)
  }
}

export const language = new LanguageChoice()

export function t(de: string, en: string): string {
  return language.current === 'en' ? en : de
}

export function locale(): string {
  return language.current === 'en' ? 'en-GB' : 'de-DE'
}

/** plural(3, 'Partie', 'Partien', 'game', 'games') */
export function plural(n: number, deOne: string, deMany: string, enOne: string, enMany: string): string {
  return `${n.toLocaleString(locale())} ${n === 1 ? t(deOne, enOne) : t(deMany, enMany)}`
}
