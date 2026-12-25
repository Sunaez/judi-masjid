// Admin-side checks on the timetable. The public pages skip a bad time quietly
// (normalizePrayerTimes); these tell the admin which times those are, and why.
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'
import { formatGregorianDateForKey } from '@/lib/islamicDate'
import { mosqueDateKey } from '@/lib/mosqueClock'
import { normalizePrayerTimes, PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { timeToMinutes } from '@/lib/prayerTimeUtils'

export const CHECK_DAYS_AHEAD = 14

const LABELS: Record<keyof RawPrayerTimes, string> = {
  fajrStart: 'Fajr start', fajrJamaat: "Fajr jama'at", sunrise: 'Sunrise', dhuhrStart: 'Dhuhr start',
  dhuhrJamaat: "Dhuhr jama'at", asrStart: 'Asr start', asrJamaat: "Asr jama'at", maghrib: 'Maghrib',
  ishaStart: 'Isha start', ishaJamaat: "Isha jama'at",
}

export interface TimeProblem {
  /** The cells to look at. */
  fields: (keyof RawPrayerTimes)[]
  message: string
}
export interface DateProblems {
  /** DD/MM/YYYY */
  date: string
  messages: string[]
}

type StoredTimes = Partial<Record<keyof RawPrayerTimes, unknown>>
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** True for a DD/MM/YYYY date that exists (not 31/02/2027). */
export function isRealDateKey(key: string): boolean {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(key)) return false
  const [day, month, year] = key.split('/').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1
}

export function hasAnyTime(record: StoredTimes): boolean {
  return PRAYER_TIME_KEYS.some(key => text(record[key]) !== '')
}

/** Missing, unreadable, out-of-order and 12-hour times in one day's record. */
export function findTimeProblems(record: StoredTimes): TimeProblem[] {
  if (!hasAnyTime(record)) return [{ fields: [...PRAYER_TIME_KEYS], message: 'No prayer times' }]
  const problems: TimeProblem[] = []
  const times = normalizePrayerTimes(record)
  let previous: keyof RawPrayerTimes | null = null
  for (const key of PRAYER_TIME_KEYS) {
    const raw = text(record[key])
    const time = times?.[key]
    if (!time) {
      problems.push({ fields: [key], message: raw ? `${LABELS[key]} "${raw}" is not a time (use HH:MM)` : `${LABELS[key]} is missing` })
      continue
    }
    if (time !== raw) problems.push({ fields: [key], message: `${LABELS[key]} is ${raw}; it is being shown as ${time}` })
    if (previous && timeToMinutes(time) < timeToMinutes(times![previous]!)) {
      problems.push({ fields: [previous, key], message: `${LABELS[key]} (${time}) is before ${LABELS[previous]} (${times![previous]})` })
    }
    previous = key
  }
  return problems
}

/** The date keys from today, on the masjid's calendar. */
export function upcomingDateKeys(now: Date = new Date(), days = CHECK_DAYS_AHEAD): string[] {
  return Array.from({ length: days }, (_, offset) => mosqueDateKey(now, offset))
}

const monthOf = (key: string) => key.slice(3)
const monthName = (key: string) => formatGregorianDateForKey(key).split(' ').slice(-2).join(' ')

/** Plain sentences for everything wrong in `dates`, in date order. Runs of missing days become one line. */
export function describeUpcomingProblems(dates: string[], records: (StoredTimes & { date: string })[]): string[] {
  const byDate = new Map(records.filter(hasAnyTime).map(record => [record.date, record]))
  const monthsWithTimes = new Set([...byDate.keys()].map(monthOf))
  const lines: string[] = []
  for (let i = 0; i < dates.length; i++) {
    const record = byDate.get(dates[i])
    if (record) {
      const problems = findTimeProblems(record)
      if (problems.length) lines.push(`${formatGregorianDateForKey(dates[i])}: ${problems.map(problem => problem.message).join('; ')}`)
      continue
    }
    const month = monthOf(dates[i])
    let end = i
    while (end + 1 < dates.length && monthOf(dates[end + 1]) === month && !byDate.has(dates[end + 1])) end++
    const from = formatGregorianDateForKey(dates[i])
    lines.push(!monthsWithTimes.has(month)
      ? `${monthName(dates[i])} has no prayer times`
      : end > i ? `${from} to ${formatGregorianDateForKey(dates[end])}: no prayer times` : `${from}: no prayer times`)
    i = end
  }
  return lines
}
