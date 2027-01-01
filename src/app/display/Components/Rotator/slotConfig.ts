import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { DEFAULT_SLIDES, type DisplaySlide, type SlideKey } from '@/lib/displaySlides'
import type { JumuahTimes } from '@/lib/jumuah'
import { getPostPrayerEvents, TARAWEH_MINUTES_AFTER_ISHA, timeToMinutes } from '@/lib/prayerTimeUtils'

/** True when nothing on the slide is still to come today, so the rotator skips it. Missing times don't count. */
export function isPrayerSlotOver(
  key: 'prayer-table' | 'taraweh',
  prayerTimes: PrayerTimes | null,
  currentMinutes: number,
  jumuahTimes?: JumuahTimes
): boolean {
  if (!prayerTimes) return true
  if (key === 'taraweh') {
    const { ishaJamaat } = prayerTimes
    return !ishaJamaat || timeToMinutes(ishaJamaat) + TARAWEH_MINUTES_AFTER_ISHA <= currentMinutes
  }
  return getPostPrayerEvents(prayerTimes, false, jumuahTimes).every(({ time }) => timeToMinutes(time) <= currentMinutes)
}

/** The slides that are on, in the admin's order, without those for another time of year. */
export function getRotatorSlotOrder(
  isRamadan: boolean,
  showEidPrayer: boolean = false,
  slides: DisplaySlide[] = DEFAULT_SLIDES
): SlideKey[] {
  return slides
    .filter(({ key, enabled }) => enabled && (key !== 'taraweh' || isRamadan) && (key !== 'eid-prayer' || showEidPrayer))
    .map(({ key }) => key)
}
