// Server-side read of the Jumu'ah times (settings/jumuah), so pages ship with them in the HTML.
// Falls back to the defaults if the document is missing or can't be read. Never throws.
import { DEFAULT_JUMUAH_TIMES, normalizeJumuahTimes, type JumuahTimes } from '@/lib/jumuah'
import { firestoreDocumentUrl, PRAYER_TIMES_REVALIDATE_SECONDS } from '@/lib/server/prayerTimes'

export const SITE_SETTINGS_CACHE_TAG = 'site-settings'
const REQUEST_TIMEOUT_MS = 5_000

export async function getJumuahTimes(): Promise<JumuahTimes> {
  const url = firestoreDocumentUrl('settings/jumuah')
  if (!url) return DEFAULT_JUMUAH_TIMES

  try {
    const response = await fetch(url, {
      next: { revalidate: PRAYER_TIMES_REVALIDATE_SECONDS, tags: [SITE_SETTINGS_CACHE_TAG] },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      if (response.status !== 404) console.warn(`[jumuahTimes] server read failed: HTTP ${response.status}`)
      return DEFAULT_JUMUAH_TIMES
    }
    const body = (await response.json()) as { fields?: Record<string, { stringValue?: string }> }
    return normalizeJumuahTimes({
      winter: body.fields?.winter?.stringValue,
      summer: body.fields?.summer?.stringValue,
    })
  } catch (error) {
    console.warn('[jumuahTimes] server read failed:', error instanceof Error ? error.message : error)
    return DEFAULT_JUMUAH_TIMES
  }
}
