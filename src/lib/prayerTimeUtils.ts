import { mosqueMinutes, mosqueTimeOnDate } from '@/lib/mosqueClock';
import { getJumuahTime, isFriday, type JumuahTimes } from '@/lib/jumuah';
import type { PrayerTimes } from '@/lib/normalizePrayerTimes'

const MINUTES_PER_DAY = 24 * 60
/** Off-peak mode starts this long after Isha jama'at, once the post-prayer table (8 minutes) has gone. */
const DOWNTIME_DELAY_AFTER_JAMAAT_MINUTES = 15
/** Used when Isha jama'at is missing: long enough after the start not to hide the prayer itself. */
const DOWNTIME_DELAY_AFTER_START_MINUTES = 60
/** Isha, then Taraweh, then about an hour after Taraweh finishes. */
const RAMADAN_DOWNTIME_DELAY_MINUTES = 3 * 60
/** Off-peak mode ends this long before Fajr athan, or before jama'at when the athan time is missing. */
const DOWNTIME_END_BEFORE_ATHAN_MINUTES = 10
const DOWNTIME_END_BEFORE_JAMAAT_MINUTES = 60

/** Taraweh is taken to start this long after Isha jama'at. */
export const TARAWEH_MINUTES_AFTER_ISHA = 20

export const JUMUAH = "Jumu'ah"

export interface JamaatRow {
  name: string
  /** null when missing from the timetable. */
  startTime: string | null
  jamaatTime: string | null
}

export interface PostPrayerEvent {
  name: string
  time: string
}

export interface ActivePostPrayerEvent extends PostPrayerEvent {
  minutesSinceStart: number
}

function normalizeMinutes(minutes: number): number {
  const normalized = minutes % MINUTES_PER_DAY
  return normalized < 0 ? normalized + MINUTES_PER_DAY : normalized
}

export function timeToMinutes(time: string): number {
  const [rawHours, rawMinutes] = time.split(':').map(Number)
  const hours = Number.isFinite(rawHours) ? rawHours : 0
  const minutes = Number.isFinite(rawMinutes) ? rawMinutes : 0
  return normalizeMinutes(hours * 60 + minutes)
}

export function minutesToTime(minutes: number): string {
  const normalized = normalizeMinutes(minutes)
  const hours = Math.floor(normalized / 60)
  const mins = normalized % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

export function addMinutesToTime(time: string, minutesToAdd: number): string {
  return minutesToTime(timeToMinutes(time) + minutesToAdd)
}

/** Off-peak mode: from after Isha jama'at until shortly before Fajr athan. */
export function isInDowntimeWindow(
  prayerTimes: Pick<PrayerTimes, 'ishaStart' | 'ishaJamaat' | 'fajrStart' | 'fajrJamaat'> | null,
  currentMinutes: number,
  isRamadanPeriod: boolean
): boolean {
  // When one of a prayer's times is missing, use the other; without either, stay on the normal screen.
  const isha = prayerTimes?.ishaJamaat ?? prayerTimes?.ishaStart
  const fajr = prayerTimes?.fajrStart ?? prayerTimes?.fajrJamaat
  if (!isha || !fajr) return false

  const delayAfterIsha = isRamadanPeriod
    ? RAMADAN_DOWNTIME_DELAY_MINUTES
    : prayerTimes?.ishaJamaat
    ? DOWNTIME_DELAY_AFTER_JAMAAT_MINUTES
    : DOWNTIME_DELAY_AFTER_START_MINUTES
  const endBeforeFajr = prayerTimes?.fajrStart
    ? DOWNTIME_END_BEFORE_ATHAN_MINUTES
    : DOWNTIME_END_BEFORE_JAMAAT_MINUTES

  const downtimeStart = timeToMinutes(isha) + delayAfterIsha
  let downtimeEnd = timeToMinutes(fajr) - endBeforeFajr

  if (downtimeEnd <= downtimeStart) {
    downtimeEnd += MINUTES_PER_DAY
  }

  if (downtimeEnd <= downtimeStart) {
    return false
  }

  const normalizedCurrentMinutes = normalizeMinutes(currentMinutes)
  const nextDayCurrentMinutes = normalizedCurrentMinutes + MINUTES_PER_DAY

  return (
    (normalizedCurrentMinutes >= downtimeStart && normalizedCurrentMinutes < downtimeEnd) ||
    (nextDayCurrentMinutes >= downtimeStart && nextDayCurrentMinutes < downtimeEnd)
  )
}

/**
 * The day's jama'ats in order. Given the Jumu'ah times, Jumu'ah takes Dhuhr's place when `date` is a
 * Friday in London.
 */
export function getJamaatRows(
  prayerTimes: PrayerTimes,
  includeTaraweh: boolean,
  jumuahTimes?: JumuahTimes,
  date: Date = new Date()
): JamaatRow[] {
  const rows: JamaatRow[] = [
    { name: 'Fajr', startTime: prayerTimes.fajrStart, jamaatTime: prayerTimes.fajrJamaat },
    jumuahTimes && isFriday(date)
      ? { name: JUMUAH, startTime: prayerTimes.dhuhrStart, jamaatTime: getJumuahTime(date, jumuahTimes) }
      : { name: 'Dhuhr', startTime: prayerTimes.dhuhrStart, jamaatTime: prayerTimes.dhuhrJamaat },
    { name: 'Asr', startTime: prayerTimes.asrStart, jamaatTime: prayerTimes.asrJamaat },
    { name: 'Maghrib', startTime: prayerTimes.maghrib, jamaatTime: prayerTimes.maghrib },
    { name: 'Isha', startTime: prayerTimes.ishaStart, jamaatTime: prayerTimes.ishaJamaat },
  ]

  if (includeTaraweh && prayerTimes.ishaJamaat) {
    const tarawehTime = addMinutesToTime(prayerTimes.ishaJamaat, TARAWEH_MINUTES_AFTER_ISHA)
    rows.push({
      name: 'Taraweh',
      startTime: tarawehTime,
      jamaatTime: tarawehTime,
    })
  }

  return rows
}

/** Jama'ats with a time; a missing one is skipped. */
export function getPostPrayerEvents(
  prayerTimes: PrayerTimes,
  includeTaraweh: boolean,
  jumuahTimes?: JumuahTimes,
  date?: Date
): PostPrayerEvent[] {
  return getJamaatRows(prayerTimes, includeTaraweh, jumuahTimes, date).flatMap(row =>
    row.jamaatTime ? [{ name: row.name, time: row.jamaatTime }] : []
  )
}

export function findActivePostPrayerEvent(
  prayerTimes: PrayerTimes | null,
  now: Date,
  includeTaraweh: boolean,
  windowMinutes: number = 5,
  delayMinutes: number = 0,
  jumuahTimes?: JumuahTimes
): ActivePostPrayerEvent | null {
  if (!prayerTimes) return null

  const nowMinutes = mosqueMinutes(now)
  const events = getPostPrayerEvents(prayerTimes, includeTaraweh, jumuahTimes, now)

  let activeEvent: ActivePostPrayerEvent | null = null

  events.forEach(event => {
    const eventMinutes = timeToMinutes(event.time)
    // Taraweh has no preceding in-progress overlay.
    const delay = event.name === 'Taraweh' ? 0 : delayMinutes
    const diff = normalizeMinutes(nowMinutes - eventMinutes - delay)
    const isActive = diff >= 0 && diff < windowMinutes

    if (!isActive) return

    if (!activeEvent || diff < activeEvent.minutesSinceStart) {
      activeEvent = {
        ...event,
        minutesSinceStart: diff,
      }
    }
  })

  return activeEvent
}

export interface NextPrayer {
  /** Fajr, Dhuhr, Jumu'ah, Asr, Maghrib or Isha. */
  name: string
  /** Jama'at time, HH:MM (Maghrib is prayed at its start). */
  time: string
  /** The jama'at as an instant on the masjid's clock. */
  at: Date
}

/**
 * The next jama'at today (London), or null once Isha has started. A missing time is skipped.
 * On Fridays, when the Jumu'ah times are given, Jumu'ah takes Dhuhr's place.
 */
export function getNextPrayer(
  prayerTimes: PrayerTimes | null,
  now: Date = new Date(),
  jumuahTimes?: JumuahTimes
): NextPrayer | null {
  if (!prayerTimes) return null
  for (const { name, jamaatTime: time } of getJamaatRows(prayerTimes, false, jumuahTimes, now)) {
    if (!time) continue
    const [hours, minutes] = time.split(':').map(Number)
    const at = mosqueTimeOnDate(hours, minutes, now)
    if (at.getTime() > now.getTime()) return { name, time, at }
  }
  return null
}

/** How long the "it is now time" message stays up, and how long the countdown before it runs. */
export const ATHAN_MESSAGE_MS = 2 * 60_000
export const ATHAN_COUNTDOWN_MS = 60_000
/** Isha's athan needs room for its message before the one-minute jama'at countdown. */
const ISHA_MIN_GAP_MINUTES = 3

export interface AthanPhase {
  phase: 'countdown' | 'athan'
  name: string
  /** The athan as an instant on the masjid's clock. */
  at: Date
  /** Jama'at (or Jumu'ah on Fridays), or null when missing from the timetable. */
  jamaat: { label: string; time: string } | null
}

/**
 * The athan to announce now: from one minute before a prayer's start until two minutes after.
 * Maghrib is never announced (it is prayed at the athan), and Isha only when its jama'at is later.
 * The message ends early when the full-screen jama'at countdown begins, a minute before the jama'at.
 * A prayer with no start time, or whose jama'at isn't after its start, is skipped.
 */
export function getAthanPhase(
  prayerTimes: PrayerTimes | null,
  now: Date = new Date(),
  jumuahTimes?: JumuahTimes
): AthanPhase | null {
  if (!prayerTimes) return null
  for (const { name, startTime, jamaatTime: time } of getJamaatRows(prayerTimes, false, jumuahTimes, now)) {
    if (name === 'Maghrib' || !startTime) continue
    const gap = time ? timeToMinutes(time) - timeToMinutes(startTime) : null
    if (name === 'Isha' && (gap === null || gap < ISHA_MIN_GAP_MINUTES)) continue
    if (gap !== null && gap <= 0) continue

    const [hours, minutes] = startTime.split(':').map(Number)
    const at = mosqueTimeOnDate(hours, minutes, now)
    const sinceAthan = now.getTime() - at.getTime()
    const messageMs = gap === null ? ATHAN_MESSAGE_MS : Math.min(ATHAN_MESSAGE_MS, (gap - 1) * 60_000)
    if (sinceAthan < -ATHAN_COUNTDOWN_MS || sinceAthan >= messageMs) continue
    return {
      phase: sinceAthan < 0 ? 'countdown' : 'athan',
      // The athan itself is still Dhuhr's.
      name: name === JUMUAH ? 'Dhuhr' : name,
      at,
      jamaat: time ? { label: name === JUMUAH ? JUMUAH : "Jama'at", time } : null,
    }
  }
  return null
}
