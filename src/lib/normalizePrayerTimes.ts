import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'

export const PRAYER_TIME_KEYS: (keyof RawPrayerTimes)[] = [
  'fajrStart', 'fajrJamaat', 'sunrise', 'dhuhrStart', 'dhuhrJamaat',
  'asrStart', 'asrJamaat', 'maghrib', 'ishaStart', 'ishaJamaat',
]

/** One day's times, ready to show. null = missing or invalid in the timetable: skip that time only. */
export type PrayerTimes = Record<keyof RawPrayerTimes, string | null>

const TIME_PATTERN = /^(?:[01]?\d|2[0-3]):[0-5]\d$/

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** "7:15" typed for "19:15" is corrected, but only when the evening time fits between Maghrib and the jama'at. */
function correctIshaStart({ maghrib, ishaStart, ishaJamaat }: PrayerTimes): string | null {
  if (!ishaStart || !maghrib || !ishaJamaat) return ishaStart
  const start = toMinutes(ishaStart)
  const evening = start + 12 * 60
  if (start >= 12 * 60 || evening <= toMinutes(maghrib) || evening > toMinutes(ishaJamaat)) return ishaStart
  return `${Math.floor(evening / 60)}:${String(evening % 60).padStart(2, '0')}`
}

/**
 * A stored record → times that are safe to use, each valid or null. Returns null when the record
 * has no valid time at all. Missing times are never filled in from another day.
 */
export function normalizePrayerTimes(value: unknown): PrayerTimes | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const times = Object.fromEntries(PRAYER_TIME_KEYS.map(key => {
    const time = typeof record[key] === 'string' ? record[key].trim() : ''
    return [key, TIME_PATTERN.test(time) ? time : null]
  })) as PrayerTimes
  if (PRAYER_TIME_KEYS.every(key => times[key] === null)) return null
  return { ...times, ishaStart: correctIshaStart(times) }
}
