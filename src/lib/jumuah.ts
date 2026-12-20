// Jumu'ah (Friday prayer) time. The masjid holds it at one time while the UK is on GMT
// (winter) and another while it is on BST (summer); the two times live in Firestore at
// settings/jumuah and are edited in the admin dashboard. Which one applies is decided by
// whether Europe/London is on BST on that Friday, so the switch happens automatically on the
// Fridays after the clocks change (last Sunday of March / October).
import { MOSQUE_TIME_ZONE, mosqueParts, mosqueTimeOnDate } from '@/lib/mosqueClock'

export interface JumuahTimes {
  /** HH:MM while the UK is on GMT. */
  winter: string
  /** HH:MM while the UK is on BST. */
  summer: string
}

export const DEFAULT_JUMUAH_TIMES: JumuahTimes = { winter: '12:45', summer: '13:30' }

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function isValidJumuahTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_PATTERN.test(value)
}

export function validateJumuahTimes(times: JumuahTimes): string | null {
  if (!isValidJumuahTime(times.winter)) return 'Enter the winter (GMT) time as HH:MM, for example 12:45.'
  if (!isValidJumuahTime(times.summer)) return 'Enter the summer (BST) time as HH:MM, for example 13:30.'
  return null
}

/** Firestore data → times; any missing or malformed field falls back to its default. */
export function normalizeJumuahTimes(data: unknown): JumuahTimes {
  const value = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return {
    winter: isValidJumuahTime(value.winter) ? value.winter : DEFAULT_JUMUAH_TIMES.winter,
    summer: isValidJumuahTime(value.summer) ? value.summer : DEFAULT_JUMUAH_TIMES.summer,
  }
}

const offsetFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: MOSQUE_TIME_ZONE, timeZoneName: 'shortOffset' })

/** True if Europe/London is on BST (UTC+1) at midday on the London date of `date`. */
export function isBritishSummerTime(date: Date = new Date()): boolean {
  const midday = mosqueTimeOnDate(12, 0, date)
  const offset = offsetFormatter.formatToParts(midday).find(part => part.type === 'timeZoneName')?.value
  return offset === 'GMT+1'
}

/** London day of week, 0 = Sunday … 5 = Friday. */
export function mosqueWeekday(date: Date = new Date()): number {
  const { year, month, day } = mosqueParts(date)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export function isFriday(date: Date = new Date()): boolean {
  return mosqueWeekday(date) === 5
}

/** Midday (London) on today if it is Friday, otherwise on the coming Friday. */
export function upcomingFriday(date: Date = new Date()): Date {
  const daysAhead = (5 - mosqueWeekday(date) + 7) % 7
  return mosqueTimeOnDate(12, 0, date, daysAhead)
}

/** The Jumu'ah time for the Friday on or after `date`. */
export function getJumuahTime(date: Date = new Date(), times: JumuahTimes = DEFAULT_JUMUAH_TIMES): string {
  return isBritishSummerTime(upcomingFriday(date)) ? times.summer : times.winter
}
