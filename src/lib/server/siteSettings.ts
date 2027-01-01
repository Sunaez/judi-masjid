// Server-side reads of the admin's settings, so pages ship with them in the HTML.
// Falls back to the defaults if a document is missing or can't be read. Never throws.
import { normalizeEidPrayer, type EidPrayer } from '@/lib/eidPrayer'
import { normalizeJumuahTimes, type JumuahTimes } from '@/lib/jumuah'
import { firestoreDocumentUrl, PRAYER_TIMES_REVALIDATE_SECONDS } from '@/lib/server/prayerTimes'

export const SITE_SETTINGS_CACHE_TAG = 'site-settings'
const REQUEST_TIMEOUT_MS = 5_000

/** The text and yes/no fields of a settings document, or null. */
async function readSettings(path: string): Promise<Record<string, unknown> | null> {
  const url = firestoreDocumentUrl(path)
  if (!url) return null

  try {
    const response = await fetch(url, {
      next: { revalidate: PRAYER_TIMES_REVALIDATE_SECONDS, tags: [SITE_SETTINGS_CACHE_TAG] },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      if (response.status !== 404) console.warn(`[siteSettings] reading ${path} failed: HTTP ${response.status}`)
      return null
    }
    const { fields = {} } = (await response.json()) as { fields?: Record<string, { stringValue?: string; booleanValue?: boolean }> }
    return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value?.stringValue ?? value?.booleanValue]))
  } catch (error) {
    console.warn(`[siteSettings] reading ${path} failed:`, error instanceof Error ? error.message : error)
    return null
  }
}

export const getJumuahTimes = async (): Promise<JumuahTimes> => normalizeJumuahTimes(await readSettings('settings/jumuah'))
export const getEidPrayer = async (): Promise<EidPrayer> => normalizeEidPrayer(await readSettings('settings/eidPrayer'))
