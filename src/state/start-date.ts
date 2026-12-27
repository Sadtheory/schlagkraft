/** Games before this month are left out if `on` is set */
export interface StartDate {
  on: boolean
  year: number
  /** 0 to 11 */
  month: number
}

export const startOf = ({ year, month }: StartDate) => new Date(year, month, 1).getTime()

export function isStartDate(v: unknown): v is StartDate {
  if (typeof v !== 'object' || v === null) return false
  const { on, year, month } = v as Record<string, unknown>
  return typeof on === 'boolean' && Number.isInteger(year) && (year as number) >= 1900 && (year as number) <= 2200 && Number.isInteger(month) && (month as number) >= 0 && (month as number) <= 11
}
