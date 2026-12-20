// Server-side reads of the active monthly timetable (timetables where active && !archived).
//
// Pages only need to know *whether* there is one, its label and file name, so that query asks
// for those alone (a field mask): old documents that still hold the image as base64 never reach
// the HTML. The image itself is served by the /timetable route, which reads it from Firebase
// Storage (new uploads) or decodes the legacy base64 (`imageData`, from before the move).
import { PRAYER_TIMES_REVALIDATE_SECONDS } from '@/lib/server/prayerTimes'
import { SITE_SETTINGS_CACHE_TAG } from '@/lib/server/jumuahTimes'
import { timetableFileName } from '@/lib/timetableFile'

export interface PublicTimetable {
  label: string
  /** The name the file downloads as: the uploaded file's own name. */
  fileName: string
  /** The document id: added to the link so a newly activated timetable gets a fresh URL past caches. */
  version: string
}

export interface TimetableImage {
  body: ArrayBuffer
  contentType: string
  fileName: string
}

type RestFields = Record<string, { stringValue?: string }>
interface QueryRow { document?: { name: string; fields?: RestFields } }

const REQUEST_TIMEOUT_MS = 5_000
const IMAGE_TIMEOUT_MS = 15_000
const DEFAULT_LABEL = 'Monthly timetable'
const DATA_URL = /^data:(image\/(?:png|jpe?g));base64,([A-Za-z0-9+/=]+)$/

function firestoreOrigin(): { origin: string; projectId: string } | null {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const emulator = process.env.FIRESTORE_EMULATOR_HOST?.trim()
  return { origin: emulator ? `http://${emulator}` : 'https://firestore.googleapis.com', projectId }
}

const equals = (field: string, value: boolean) => ({
  fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { booleanValue: value } },
})

/** Runs the active-timetable query asking only for `fields`. Throws on network/HTTP errors. */
async function queryActive(fields: string[], cache: RequestInit & { next?: { revalidate?: number; tags?: string[] } }) {
  const target = firestoreOrigin()
  if (!target) return null
  const response = await fetch(
    `${target.origin}/v1/projects/${encodeURIComponent(target.projectId)}/databases/(default)/documents:runQuery`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'timetables' }],
          where: { compositeFilter: { op: 'AND', filters: [equals('active', true), equals('archived', false)] } },
          select: { fields: fields.map(fieldPath => ({ fieldPath })) },
          limit: 1,
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...cache,
    }
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const rows = (await response.json()) as QueryRow[]
  return { target, document: rows.find(row => row.document)?.document ?? null }
}

function labelOf(fields: RestFields | undefined) {
  return fields?.label?.stringValue?.trim() || DEFAULT_LABEL
}

/** For pages: the active timetable's label, or null if there is none. Never throws. */
export async function getActiveTimetableLink(): Promise<PublicTimetable | null> {
  try {
    const result = await queryActive(['label', 'originalName', 'contentType'], {
      next: { revalidate: PRAYER_TIMES_REVALIDATE_SECONDS, tags: [SITE_SETTINGS_CACHE_TAG] },
    })
    const document = result?.document
    if (!document) return null
    const fields = document.fields
    return {
      label: labelOf(fields),
      fileName: timetableFileName(fields?.originalName?.stringValue, fields?.label?.stringValue, fields?.contentType?.stringValue ?? 'image/jpeg'),
      version: document.name.split('/').pop() ?? '',
    }
  } catch (error) {
    console.warn('[activeTimetable] server read failed:', error instanceof Error ? error.message : error)
    return null
  }
}

/**
 * For the /timetable route: the active timetable's image bytes, or null if there is none.
 * Not cached here (images can exceed the 2 MB data-cache limit); the route sets CDN headers.
 * Throws if Firestore or Storage can't be reached, so the route can answer 502, not 404.
 */
export async function getActiveTimetableImage(): Promise<TimetableImage | null> {
  const result = await queryActive(['label', 'originalName', 'url', 'contentType'], { cache: 'no-store' })
  if (!result?.document) return null
  const { fields, name } = result.document
  const nameFor = (contentType: string) =>
    timetableFileName(fields?.originalName?.stringValue, fields?.label?.stringValue, contentType)
  const url = fields?.url?.stringValue

  if (url && /^https?:\/\//.test(url)) {
    const image = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) })
    if (!image.ok) throw new Error(`Storage HTTP ${image.status}`)
    const contentType = image.headers.get('content-type') || fields?.contentType?.stringValue || 'image/jpeg'
    return { body: await image.arrayBuffer(), contentType, fileName: nameFor(contentType) }
  }

  // Legacy upload: the image is a base64 data URL on the document itself.
  const legacy = await fetch(`${result.target.origin}/v1/${name}?mask.fieldPaths=imageData`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  })
  if (!legacy.ok) throw new Error(`HTTP ${legacy.status}`)
  const data = ((await legacy.json()) as { fields?: RestFields }).fields?.imageData?.stringValue
  const match = data?.match(DATA_URL)
  if (!match) return null
  const bytes = Buffer.from(match[2], 'base64')
  const contentType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]
  return {
    body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    contentType,
    fileName: nameFor(contentType),
  }
}
