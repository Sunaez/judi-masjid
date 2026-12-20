// Server-side read of the active monthly timetable's download link. Only the URL and label are
// requested (a field mask), so old documents that still hold a base64 image never reach the
// page. Documents without a Storage URL are ignored and the page falls back to the static file.
import { PRAYER_TIMES_REVALIDATE_SECONDS } from '@/lib/server/prayerTimes'
import { SITE_SETTINGS_CACHE_TAG } from '@/lib/server/jumuahTimes'

export interface PublicTimetable {
  url: string
  label: string
}

const REQUEST_TIMEOUT_MS = 5_000

function runQueryUrl(): string | null {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const emulator = process.env.FIRESTORE_EMULATOR_HOST?.trim()
  const origin = emulator ? `http://${emulator}` : 'https://firestore.googleapis.com'
  return `${origin}/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:runQuery`
}

const equals = (field: string, value: boolean) => ({
  fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { booleanValue: value } },
})

/** Never throws; null when there is no active timetable with a Storage URL. */
export async function getActiveTimetableLink(): Promise<PublicTimetable | null> {
  const url = runQueryUrl()
  if (!url) return null

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'timetables' }],
          where: { compositeFilter: { op: 'AND', filters: [equals('active', true), equals('archived', false)] } },
          select: { fields: [{ fieldPath: 'url' }, { fieldPath: 'label' }] },
          limit: 1,
        },
      }),
      next: { revalidate: PRAYER_TIMES_REVALIDATE_SECONDS, tags: [SITE_SETTINGS_CACHE_TAG] },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      console.warn(`[activeTimetable] server read failed: HTTP ${response.status}`)
      return null
    }
    const rows = (await response.json()) as { document?: { fields?: Record<string, { stringValue?: string }> } }[]
    const fields = rows.find(row => row.document)?.document?.fields
    const link = fields?.url?.stringValue
    const label = fields?.label?.stringValue?.trim()
    if (!link || !/^https?:\/\//.test(link)) return null
    return { url: link, label: label || 'Monthly timetable' }
  } catch (error) {
    console.warn('[activeTimetable] server read failed:', error instanceof Error ? error.message : error)
    return null
  }
}
