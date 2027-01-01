// The Eid prayer, set in the admin once the masjid has confirmed it (never guessed from the calendar)
// and kept in Firestore at settings/eidPrayer. Its date also decides when "Eid Mubarak" shows.
import { mosqueTimeOnDate } from '@/lib/mosqueClock'

export const EID_NAMES = ['Eid al-Fitr', 'Eid al-Adha'] as const

export interface EidPrayer {
  /** Whether the notice and the greeting show at all. */
  enabled: boolean
  name: (typeof EID_NAMES)[number]
  /** YYYY-MM-DD, or '' when not set yet. */
  date: string
  /** HH:MM */
  time: string
  place: string
}

export const DEFAULT_EID_PRAYER: EidPrayer = { enabled: false, name: 'Eid al-Adha', date: '', time: '09:00', place: 'Summerfield Park' }

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export function validateEidPrayer({ enabled, date, time, place }: EidPrayer): string | null {
  // Switched off, a date that isn't known yet is fine.
  if (!isRealDate(date) && (enabled || date)) return 'Choose the day of the Eid prayer.'
  if (!TIME_PATTERN.test(time)) return 'Enter the time as HH:MM, for example 09:00.'
  if (!place.trim()) return 'Enter where the prayer is held.'
  return null
}

/** Firestore data → Eid prayer. Anything unreadable switches it off, so a wrong time is never announced. */
export function normalizeEidPrayer(data: unknown): EidPrayer {
  const value = (data && typeof data === 'object' ? data : {}) as Partial<EidPrayer>
  const prayer: EidPrayer = {
    enabled: value.enabled === true,
    name: EID_NAMES.find(name => name === value.name) ?? DEFAULT_EID_PRAYER.name,
    date: typeof value.date === 'string' ? value.date : '',
    time: typeof value.time === 'string' ? value.time : '',
    place: typeof value.place === 'string' ? value.place.trim() : '',
  }
  return validateEidPrayer(prayer) ? DEFAULT_EID_PRAYER : prayer
}

/** HH:MM in London, `days` from Eid day. */
function onEid(date: string, time: string, days = 0): number {
  const [hours, minutes] = time.split(':').map(Number)
  return mosqueTimeOnDate(hours, minutes, new Date(`${date}T12:00:00Z`), days).getTime()
}

/** From the start of the day before until the prayer begins. */
export function isEidPrayerNoticeActive({ enabled, date, time }: EidPrayer, now = Date.now()): boolean {
  return enabled && now >= onEid(date, '00:00', -1) && now < onEid(date, time)
}

/** From 18:00 the evening before, for the three days of Eid. */
export function isEidGreetingActive({ enabled, date }: EidPrayer, now = Date.now()): boolean {
  return enabled && now >= onEid(date, '18:00', -1) && now < onEid(date, '00:00', 3)
}

/** '09:00' → '9:00am' */
export function formatEidTime(time: string): string {
  const [hours, minutes] = time.split(':')
  return `${Number(hours) % 12 || 12}:${minutes}${Number(hours) < 12 ? 'am' : 'pm'}`
}

/** A map of the place to embed. Summerfield Park, where it is usually held, has its exact map. */
export function eidMapUrl(place: string): string {
  return /^summerfield park$/i.test(place.trim())
    ? 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4017.7106427106723!2d-1.9409240605776887!3d52.48623845872842!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x4870bd2d20add84f%3A0x2d6e8cd7a26221a4!2sSummerfield%20Park!5e1!3m2!1sen!2suk!4v1779802694730!5m2!1sen!2suk'
    : `https://www.google.com/maps?q=${encodeURIComponent(`${place.trim()}, Birmingham`)}&output=embed`
}
