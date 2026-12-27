// Turns ratios and rates into words and numbers that need no explanation.

import type { Rate } from '../analysis/profile'
import type { Skill } from '../analysis/skills'
import { locale, plural, t } from '../state/i18n.svelte'

/** 1.2 becomes "20% more often than others" */
export function compared(ratio: number): string {
  if (ratio === 0) return t('bisher nie', 'never so far')
  if (ratio >= 3) return t('mehr als dreimal so oft wie andere', 'more than three times as often as others')
  if (ratio >= 2) return t('mindestens doppelt so oft wie andere', 'at least twice as often as others')
  const percent = Math.round(Math.abs(ratio - 1) * 100)
  if (percent < 5) return t('so oft wie andere', 'as often as others')
  return ratio > 1 ? t(`${percent} % öfter als andere`, `${percent}% more often than others`) : t(`${percent} % seltener als andere`, `${percent}% less often than others`)
}

/** What to expect in later games. That something never happened so far is worth more than a guess. */
export function expected({ ratio, likely }: { ratio: number | null; likely: number | null }): string {
  // The bars next to it show what was measured, so the forecast has to be named as one
  return ratio === 0 ? compared(0) : t(`vermutlich ${compared(likely!)}`, `probably ${compared(likely!)}`)
}

/** The number with what is counted, so that nobody takes mistakes for successes or the other way round */
export function counted(skill: Skill, n: number): string {
  if (skill === 'wastedWin') return plural(n, 'vergebener Gewinn', 'vergebene Gewinne', 'wasted win', 'wasted wins')
  if (skill === 'savedGame') return plural(n, 'gerettete Partie', 'gerettete Partien', 'saved game', 'saved games')
  return plural(n, 'Fehler', 'Fehler', 'mistake', 'mistakes')
}

/** What the percentages refer to, for skills that are measured by their chances */
const CHANCES: Partial<Record<Skill, () => string>> = {
  missedMate: () => t('der möglichen Matts übersehen', 'of the possible mates missed'),
  wastedWin: () => t('der Gewinnstellungen vergeben', 'of the won positions wasted'),
  savedGame: () => t('der Verluststellungen gerettet', 'of the lost positions saved'),
  bishopForKnight: () => t('dieser Tausche falsch', 'of these trades wrong'),
  knightForBishop: () => t('dieser Tausche falsch', 'of these trades wrong'),
  minorTrade: () => t('dieser Tausche falsch', 'of these trades wrong'),
  rookTrade: () => t('der Turmtausche falsch', 'of the rook trades wrong'),
  queenTrade: () => t('der Damentausche falsch', 'of the queen trades wrong'),
}

/** Always in percent. Below ten there is one decimal, for both numbers alike. */
export function shownRate(rate: Rate, skill: Skill): { own: string; typical: string; unit: string } {
  const digits = Math.max(rate.own, rate.typical) < 0.0995 ? 1 : 0
  const percent = (n: number) => n.toLocaleString(locale(), { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits })
  const unit = rate.per === 'chance' ? (CHANCES[skill]?.() ?? t('der Gelegenheiten mit Fehler', 'of the chances with a mistake')) : t('der Partien mit so einem Fehler', 'of the games with such a mistake')
  return { own: percent(rate.own), typical: percent(rate.typical), unit }
}
