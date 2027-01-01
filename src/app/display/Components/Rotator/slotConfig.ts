import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { TARAWEH_MINUTES_AFTER_ISHA, timeToMinutes } from '@/lib/prayerTimeUtils'

export type RotatorSlotKey =
  | 'welcome'
  | 'eid-prayer'
  | 'prayer-table'
  | 'taraweh'
  | 'message'
  | 'date-time-weather'
  | 'weather-message'
  | 'donation'
  | 'feedback'

/** True when nothing on the slide is still to come today, so the rotator skips it. Missing times don't count. */
export function isPrayerSlotOver(
  key: 'prayer-table' | 'taraweh',
  prayerTimes: PrayerTimes | null,
  currentMinutes: number
): boolean {
  if (!prayerTimes) return true
  const { fajrJamaat, dhuhrJamaat, asrJamaat, maghrib, ishaJamaat } = prayerTimes
  if (key === 'taraweh') {
    return !ishaJamaat || timeToMinutes(ishaJamaat) + TARAWEH_MINUTES_AFTER_ISHA <= currentMinutes
  }
  return [fajrJamaat, dhuhrJamaat, asrJamaat, maghrib, ishaJamaat]
    .every(time => !time || timeToMinutes(time) <= currentMinutes)
}

export function getRotatorSlotOrder(
  isRamadan: boolean,
  showEidAlAdhaPrayer: boolean = false
): RotatorSlotKey[] {
  const slots: RotatorSlotKey[] = [
    'welcome',
    'prayer-table',
  ]

  if (showEidAlAdhaPrayer) {
    slots.splice(1, 0, 'eid-prayer')
  }

  if (isRamadan) {
    slots.push('taraweh')
  }

  slots.push(
    'message',
    'date-time-weather',
    'weather-message',
    'donation',
    'feedback'
  )

  return slots
}
