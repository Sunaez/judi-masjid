import { mosqueMinutes, mosqueTimeOnDate } from '@/lib/mosqueClock';
import { getJumuahTime, isFriday, type JumuahTimes } from '@/lib/jumuah';
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'

const MINUTES_PER_DAY = 24 * 60
const NORMAL_DOWNTIME_DELAY_MINUTES = 60
const RAMADAN_DOWNTIME_DELAY_MINUTES = 3 * 60
const DOWNTIME_END_BUFFER_MINUTES = 60

export interface JamaatRow {
  name: string
  startTime: string
  jamaatTime: string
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

export function isInDowntimeWindow(
  prayerTimes: Pick<RawPrayerTimes, 'ishaJamaat' | 'fajrJamaat'> | null,
  currentMinutes: number,
  isRamadanPeriod: boolean
): boolean {
  if (!prayerTimes) return false

  const delayAfterIsha = isRamadanPeriod
    ? RAMADAN_DOWNTIME_DELAY_MINUTES
    : NORMAL_DOWNTIME_DELAY_MINUTES

  const downtimeStart = timeToMinutes(prayerTimes.ishaJamaat) + delayAfterIsha
  let downtimeEnd = timeToMinutes(prayerTimes.fajrJamaat) - DOWNTIME_END_BUFFER_MINUTES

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

export function getJamaatRows(prayerTimes: RawPrayerTimes, includeTaraweh: boolean): JamaatRow[] {
  const rows: JamaatRow[] = [
    { name: 'Fajr', startTime: prayerTimes.fajrStart, jamaatTime: prayerTimes.fajrJamaat },
    { name: 'Dhuhr', startTime: prayerTimes.dhuhrStart, jamaatTime: prayerTimes.dhuhrJamaat },
    { name: 'Asr', startTime: prayerTimes.asrStart, jamaatTime: prayerTimes.asrJamaat },
    { name: 'Maghrib', startTime: prayerTimes.maghrib, jamaatTime: prayerTimes.maghrib },
    { name: 'Isha', startTime: prayerTimes.ishaStart, jamaatTime: prayerTimes.ishaJamaat },
  ]

  if (includeTaraweh) {
    const tarawehTime = addMinutesToTime(prayerTimes.ishaJamaat, 20)
    rows.push({
      name: 'Taraweh',
      startTime: tarawehTime,
      jamaatTime: tarawehTime,
    })
  }

  return rows
}

export function getPostPrayerEvents(prayerTimes: RawPrayerTimes, includeTaraweh: boolean): PostPrayerEvent[] {
  return getJamaatRows(prayerTimes, includeTaraweh).map(row => ({
    name: row.name,
    time: row.jamaatTime,
  }))
}

export function findActivePostPrayerEvent(
  prayerTimes: RawPrayerTimes | null,
  now: Date,
  includeTaraweh: boolean,
  windowMinutes: number = 5,
  delayMinutes: number = 0
): ActivePostPrayerEvent | null {
  if (!prayerTimes) return null

  const nowMinutes = mosqueMinutes(now)
  const events = getPostPrayerEvents(prayerTimes, includeTaraweh)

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
 * The next jama'at today (London), or null once Isha has started.
 * On Fridays, when the Jumu'ah times are given, Jumu'ah takes Dhuhr's place.
 */
export function getNextPrayer(
  prayerTimes: RawPrayerTimes | null,
  now: Date = new Date(),
  jumuahTimes?: JumuahTimes
): NextPrayer | null {
  if (!prayerTimes) return null
  const rows = getJamaatRows(prayerTimes, false).map(row =>
    row.name === 'Dhuhr' && jumuahTimes && isFriday(now)
      ? { name: "Jumu'ah", time: getJumuahTime(now, jumuahTimes) }
      : { name: row.name, time: row.jamaatTime }
  )
  for (const row of rows) {
    const [hours, minutes] = row.time.split(':').map(Number)
    const at = mosqueTimeOnDate(hours, minutes, now)
    if (at.getTime() > now.getTime()) return { ...row, at }
  }
  return null
}
