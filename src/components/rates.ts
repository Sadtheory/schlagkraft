// Turns ratios and rates into words and numbers that need no explanation.

import type { Rate } from '../analysis/profile'
import type { Skill } from '../analysis/skills'
import { locale, t } from '../state/i18n.svelte'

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

/** What the percentages refer to, for skills that are measured by their chances */
const CHANCES: Partial<Record<Skill, () => string>> = {
  missedMate: () => t('der möglichen Matts', 'of the possible mates'),
  wastedWin: () => t('der Gewinnstellungen', 'of the won positions'),
  savedGame: () => t('der Verluststellungen', 'of the lost positions'),
  bishopForKnight: () => t('dieser Tausche', 'of these trades'),
  knightForBishop: () => t('dieser Tausche', 'of these trades'),
  minorTrade: () => t('dieser Tausche', 'of these trades'),
  rookTrade: () => t('der Turmtausche', 'of the rook trades'),
  queenTrade: () => t('der Damentausche', 'of the queen trades'),
}

/** Always in percent. Below ten there is one decimal, for both numbers alike. */
export function shownRate(rate: Rate, skill: Skill): { own: string; typical: string; unit: string } {
  const digits = Math.max(rate.own, rate.typical) < 0.0995 ? 1 : 0
  const percent = (n: number) => n.toLocaleString(locale(), { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits })
  const unit = rate.per === 'chance' ? (CHANCES[skill]?.() ?? t('der Gelegenheiten', 'of the chances')) : t('der Partien', 'of the games')
  return { own: percent(rate.own), typical: percent(rate.typical), unit }
}
