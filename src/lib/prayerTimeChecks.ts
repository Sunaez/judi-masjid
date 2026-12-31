// Admin-side checks on the timetable. The public pages skip a bad time quietly
// (normalizePrayerTimes); these tell the admin which times those are, and why.
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'
import { isBritishSummerTime } from '@/lib/jumuah'
import { mosqueDateKey, mosqueNoonForKey } from '@/lib/mosqueClock'
import { normalizePrayerTimes, PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { timeToMinutes } from '@/lib/prayerTimeUtils'

export const CHECK_DAYS_AHEAD = 14

export const TIME_LABELS: Record<keyof RawPrayerTimes, string> = {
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
      problems.push({ fields: [key], message: raw ? `${TIME_LABELS[key]} "${raw}" is not a time (use HH:MM)` : `${TIME_LABELS[key]} is missing` })
      continue
    }
    if (time !== raw) problems.push({ fields: [key], message: `${TIME_LABELS[key]} is ${raw}; it is being shown as ${time}` })
    if (previous && timeToMinutes(time) < timeToMinutes(times![previous]!)) {
      problems.push({ fields: [previous, key], message: `${TIME_LABELS[key]} (${time}) is before ${TIME_LABELS[previous]} (${times![previous]})` })
    }
    previous = key
  }
  return problems
}

const START_KEYS: (keyof RawPrayerTimes)[] = ['fajrStart', 'sunrise', 'dhuhrStart', 'asrStart', 'maghrib', 'ishaStart']
/** Start times move a few minutes a day at most, so more than this is probably a typing mistake. */
export const MAX_DAILY_CHANGE = 15

const dayInfo = new Map<string, { dayNumber: number; offset: number }>()
/** Day count and clock offset for a date; kept, because the editor asks after every change. */
function infoFor(date: string) {
  let info = dayInfo.get(date)
  if (!info) {
    const noon = mosqueNoonForKey(date)
    info = { dayNumber: Math.floor(noon.getTime() / 86_400_000), offset: isBritishSummerTime(noon) ? 60 : 0 }
    dayInfo.set(date, info)
  }
  return info
}

/**
 * Start times that jump from one day to the next, by date. `days` are in date order. A single wrong
 * day is reported once, not again when the times return to normal; the clock changes are allowed for.
 */
export function findJumps(days: { date: string; times: StoredTimes }[]): Map<string, TimeProblem[]> {
  const jumps = new Map<string, TimeProblem[]>()
  const near = (a: number, b: number) => Math.abs(a - b) <= MAX_DAILY_CHANGE
  const shown = days.map(({ date, times }) => ({ date, times: normalizePrayerTimes(times), ...infoFor(date) }))
  for (const key of START_KEYS) {
    let usual: { minutes: number; dayNumber: number; date: string; time: string } | null = null
    let odd: number | null = null
    for (const { date, times, offset, dayNumber } of shown) {
      const time = times?.[key]
      if (!time) continue
      const minutes = timeToMinutes(time) - offset
      if (!usual || dayNumber - usual.dayNumber > 7 || near(minutes, usual.minutes) || (odd !== null && near(minutes, odd))) {
        usual = { minutes, dayNumber, date, time }
        odd = null
        continue
      }
      odd = minutes
      jumps.set(date, [...(jumps.get(date) ?? []), {
        fields: [key], message: `${TIME_LABELS[key]} jumps from ${usual.time} on ${usual.date.slice(0, 5)} to ${time}`,
      }])
    }
  }
  return jumps
}

/** The date keys from today, on the masjid's calendar. */
export function upcomingDateKeys(now: Date = new Date(), days = CHECK_DAYS_AHEAD): string[] {
  return Array.from({ length: days }, (_, offset) => mosqueDateKey(now, offset))
}
