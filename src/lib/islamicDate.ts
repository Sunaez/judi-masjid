import { MOSQUE_TIME_ZONE, mosqueNoonForKey, mosqueTimeOnDate } from './mosqueClock'
// Umm al-Qura: a published, rule-based calendar, so Node (server) and every browser give the same day.
// Plain 'islamic' is an engine-specific approximation that can differ by a day between them.
// The masjid uses the calculated date: no moon-sighting offset, no admin adjustment.
export const ISLAMIC_CALENDAR_LOCALE = 'en-u-ca-islamic-umalqura'
const RAMADAN_MONTH = 9
const SHAWWAL_MONTH = 10

export interface IslamicDateParts {
  day: number
  month: number
  year: number
}

function toPartNumber(value: string): number | null {
  const digitsOnly = value.replace(/[^\d]/g, '')
  if (!digitsOnly) return null

  const parsed = Number.parseInt(digitsOnly, 10)
  return Number.isNaN(parsed) ? null : parsed
}

export function getIslamicDateParts(date: Date = new Date()): IslamicDateParts | null {
  const formatter = new Intl.DateTimeFormat(ISLAMIC_CALENDAR_LOCALE, {
    timeZone: MOSQUE_TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  })

  const parts = formatter.formatToParts(date)

  const day = toPartNumber(parts.find(part => part.type === 'day')?.value ?? '')
  const month = toPartNumber(parts.find(part => part.type === 'month')?.value ?? '')
  const year = toPartNumber(parts.find(part => part.type === 'year')?.value ?? '')

  if (day === null || month === null || year === null) {
    return null
  }

  return { day, month, year }
}

const islamicLongFormatter = new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', {
  timeZone: MOSQUE_TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** "11 Rajab 1448" for the London day containing `date` (the era suffix "AH" is dropped). */
export function formatIslamicDate(date: Date = new Date()): string {
  return islamicLongFormatter.format(date).replace(/\s*AH$/, '')
}

/** The Hijri date for a London date key (DD/MM/YYYY), read at midday so DST changes can't shift it. */
export function formatIslamicDateForKey(dateKey: string): string {
  return formatIslamicDate(mosqueNoonForKey(dateKey))
}

/** "Sunday 20 December 2026" for a London date key (DD/MM/YYYY). */
export function formatGregorianDateForKey(dateKey: string): string {
  const [day, month, year] = dateKey.split('/').map(Number)
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(Date.UTC(year, month - 1, day, 12)))
    .replace(',', '')
}

export function isRamadanDate(date: Date = new Date()): boolean {
  return getIslamicDateParts(date)?.month === RAMADAN_MONTH
}

export function isRamadanPeriod(date: Date = new Date()): boolean {
  if (isRamadanDate(date)) return true

  const dayBefore = mosqueTimeOnDate(12, 0, date, -1)
  const dayAfter = mosqueTimeOnDate(12, 0, date, 1)

  return isRamadanDate(dayBefore) || isRamadanDate(dayAfter)
}

export function isFirstTenDaysOfRamadan(date: Date = new Date()): boolean {
  const hijriDate = getIslamicDateParts(date)
  if (!hijriDate) return false

  return hijriDate.month === RAMADAN_MONTH && hijriDate.day >= 1 && hijriDate.day <= 10
}

export function isLastTenDaysOfRamadan(date: Date = new Date()): boolean {
  const hijriDate = getIslamicDateParts(date)
  if (!hijriDate) return false

  // Ramadan month can be 29 or 30 days; "last 10" always starts from 21.
  return hijriDate.month === RAMADAN_MONTH && hijriDate.day >= 21
}

export function isEidAlFitrDate(date: Date = new Date()): boolean {
  const hijriDate = getIslamicDateParts(date)
  if (!hijriDate) return false

  return hijriDate.month === SHAWWAL_MONTH && hijriDate.day >= 1 && hijriDate.day <= 3
}
