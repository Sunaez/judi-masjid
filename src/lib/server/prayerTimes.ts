// Server-side read of today's prayer times, so pages ship with them in the HTML.
// Uses Firestore's REST API (the rules allow public reads) with Next's fetch cache, instead of
// the browser SDK. Any failure returns null and the page falls back to fetching in the browser.
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'
import type { InitialPrayerTimes } from '@/app/hooks/usePrayerTimesFromFirebase'
import { mosqueDateKey } from '@/lib/mosqueClock'
import { isValidTimetable } from '@/lib/timetableCache'

/** Pages and this fetch refresh at most every 10 minutes; admin saves refresh them at once. */
export const PRAYER_TIMES_REVALIDATE_SECONDS = 600
export const PRAYER_TIMES_CACHE_TAG = 'prayer-times'
const REQUEST_TIMEOUT_MS = 5_000

const FIELDS: (keyof RawPrayerTimes)[] = [
  'fajrStart', 'fajrJamaat', 'sunrise', 'dhuhrStart', 'dhuhrJamaat',
  'asrStart', 'asrJamaat', 'maghrib', 'ishaStart', 'ishaJamaat',
]

/** Firestore REST URL for a document path. FIRESTORE_EMULATOR_HOST points it at the emulator. */
export function firestoreDocumentUrl(path: string): string | null {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const emulator = process.env.FIRESTORE_EMULATOR_HOST?.trim()
  const origin = emulator ? `http://${emulator}` : 'https://firestore.googleapis.com'
  return `${origin}/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`
}

/** Firestore REST URL for prayerTimes/{yyyy}/{mm}/{dd}. */
export function prayerTimesDocumentUrl(dateKey: string): string | null {
  const [day, month, year] = dateKey.split('/')
  return firestoreDocumentUrl(`prayerTimes/${year}/${month}/${day}`)
}

/** Today's (London) prayer times, or null if they can't be read. Never throws. */
export async function getInitialPrayerTimes(now: Date = new Date()): Promise<InitialPrayerTimes | null> {
  // "Today" is the masjid's date, not the server's (Vercel runs in UTC).
  const date = mosqueDateKey(now)
  const url = prayerTimesDocumentUrl(date)
  if (!url) return null

  try {
    const response = await fetch(url, {
      next: { revalidate: PRAYER_TIMES_REVALIDATE_SECONDS, tags: [PRAYER_TIMES_CACHE_TAG] },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      if (response.status !== 404) console.warn(`[prayerTimes] server read for ${date} failed: HTTP ${response.status}`)
      return null
    }
    const body = (await response.json()) as { fields?: Record<string, { stringValue?: string }> }
    const times = Object.fromEntries(FIELDS.map(key => [key, body.fields?.[key]?.stringValue])) as unknown as RawPrayerTimes
    return isValidTimetable(times) ? { date, times } : null
  } catch (error) {
    console.warn(`[prayerTimes] server read for ${date} failed:`, error instanceof Error ? error.message : error)
    return null
  }
}
