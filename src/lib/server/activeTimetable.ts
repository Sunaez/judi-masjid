// Server-side reads of the timetable images (timetables where !archived).
//
// Each covers a first and last day (see timetableSchedule), and the one covering today is shown.
// Pages get the current and coming ones with their days, so the browser can change over at
// midnight even on a cached page. They only need the label, days and file name, so the query
// asks for those alone (a field mask): documents that hold the image as base64 never reach the
// HTML. The image itself is served by the /timetable route, which reads it from Firebase
// Storage or decodes the base64 (`imageData`).
import { PRAYER_TIMES_REVALIDATE_SECONDS } from '@/lib/server/prayerTimes'
import { SITE_SETTINGS_CACHE_TAG } from '@/lib/server/siteSettings'
import { timetableFileName } from '@/lib/timetableFile'
import { mosqueToday, periodOf, pickTimetables, type TimetablePeriod } from '@/lib/timetableSchedule'

export interface PublicTimetable extends TimetablePeriod {
  label: string
  /** The name the file downloads as: the uploaded file's own name. */
  fileName: string
  /** The document id: names the exact image in the link. */
  version: string
}

export interface TimetableImage {
  body: ArrayBuffer
  contentType: string
  fileName: string
}

type RestFields = Record<string, { stringValue?: string; timestampValue?: string }>
interface QueryRow { document?: { name: string; fields?: RestFields } }

const REQUEST_TIMEOUT_MS = 5_000
const IMAGE_TIMEOUT_MS = 15_000
const DEFAULT_LABEL = 'Monthly timetable'
const DOCUMENT_ID = /^[A-Za-z0-9_-]{1,128}$/
const DATA_URL = /^data:(image\/(?:png|jpe?g));base64,([A-Za-z0-9+/=]+)$/
const IMAGE_TYPES = ['image/png', 'image/jpeg']
/** Uploads are at most 5 MB (see storage.rules). */
const MAX_IMAGE_BYTES = 6 * 1024 * 1024

function firestoreOrigin(): { origin: string; projectId: string } | null {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const emulator = process.env.FIRESTORE_EMULATOR_HOST?.trim()
  return { origin: emulator ? `http://${emulator}` : 'https://firestore.googleapis.com', projectId }
}

/**
 * The address to read an uploaded image from, or null unless it is a file in this project's own
 * Storage. The address is stored data, and whatever it returns is sent out under the site's own
 * name, so the server must never fetch just any address.
 */
function storageUrl(value: string | undefined): URL | null {
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim()
  if (!value || !bucket || !URL.canParse(value)) return null
  const url = new URL(value)
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST?.trim()
  const origin = emulator ? `http://${emulator}` : 'https://firebasestorage.googleapis.com'
  return url.origin === origin && url.pathname.startsWith(`/v0/b/${bucket}/o/timetables%2F`) ? url : null
}

type Cache = RequestInit & { next?: { revalidate?: number; tags?: string[] } }
type Target = NonNullable<ReturnType<typeof firestoreOrigin>>

/** Timetables that haven't ended, newest upload first. Throws on network/HTTP errors. */
async function querySchedule(target: Target, cache: Cache): Promise<PublicTimetable[]> {
  const response = await fetch(
    `${target.origin}/v1/projects/${encodeURIComponent(target.projectId)}/databases/(default)/documents:runQuery`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'timetables' }],
          where: { fieldFilter: { field: { fieldPath: 'archived' }, op: 'EQUAL', value: { booleanValue: false } } },
          select: {
            fields: ['label', 'originalName', 'contentType', 'kind', 'startDate', 'endDate', 'uploadedAt'].map(fieldPath => ({ fieldPath })),
          },
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...cache,
    }
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const today = mosqueToday()
  return ((await response.json()) as QueryRow[])
    .flatMap(({ document }) => (document ? [document] : []))
    .sort((a, b) => (b.fields?.uploadedAt?.timestampValue ?? '').localeCompare(a.fields?.uploadedAt?.timestampValue ?? ''))
    .flatMap(({ name, fields }) => {
      const text = Object.fromEntries(Object.entries(fields ?? {}).map(([key, value]) => [key, value.stringValue]))
      const period = periodOf(text)
      if (!period || period.endDate < today) return []
      return [{
        ...period,
        label: text.label?.trim() || DEFAULT_LABEL,
        fileName: timetableFileName(text.originalName, text.label, text.contentType ?? 'image/jpeg'),
        version: name.split('/').pop() ?? '',
      }]
    })
}

/** For pages: the current and coming timetables, newest upload first. Empty if none. Never throws. */
export async function getTimetableSchedule(): Promise<PublicTimetable[]> {
  const target = firestoreOrigin()
  if (!target) return []
  try {
    return await querySchedule(target, { next: { revalidate: PRAYER_TIMES_REVALIDATE_SECONDS, tags: [SITE_SETTINGS_CACHE_TAG] } })
  } catch (error) {
    console.warn('[activeTimetable] server read failed:', error instanceof Error ? error.message : error)
    return []
  }
}

/**
 * For the /timetable route: the image with this document id, or today's if none is given; null if
 * there isn't one. Not cached here (images can exceed the 2 MB data-cache limit); the route sets
 * CDN headers. Throws if Firestore or Storage can't be reached, so the route can answer 502, not 404.
 */
export async function getTimetableImage(id: string | null): Promise<TimetableImage | null> {
  const target = firestoreOrigin()
  if (!target) return null
  const wanted = id ?? pickTimetables(await querySchedule(target, { cache: 'no-store' }), mosqueToday()).main?.version
  if (!wanted || !DOCUMENT_ID.test(wanted)) return null

  const response = await fetch(
    `${target.origin}/v1/projects/${encodeURIComponent(target.projectId)}/databases/(default)/documents/timetables/${wanted}`,
    { cache: 'no-store', signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) }
  )
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const fields = ((await response.json()) as { fields?: RestFields }).fields
  const nameFor = (contentType: string) =>
    timetableFileName(fields?.originalName?.stringValue, fields?.label?.stringValue, contentType)
  const savedUrl = fields?.url?.stringValue

  if (savedUrl) {
    const url = storageUrl(savedUrl)
    if (!url) {
      console.warn(`[timetable] ${wanted} is not in this project's Storage, so it is not shown`)
      return null
    }
    const image = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) })
    if (!image.ok) throw new Error(`Storage HTTP ${image.status}`)
    const contentType = image.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''
    if (!IMAGE_TYPES.includes(contentType)) throw new Error(`Storage returned "${contentType}", not an image`)
    const body = await image.arrayBuffer()
    if (body.byteLength > MAX_IMAGE_BYTES) throw new Error('The stored image is too large')
    return { body, contentType, fileName: nameFor(contentType) }
  }

  // Saved without Storage: the image is a base64 data URL on the document itself.
  const match = fields?.imageData?.stringValue?.match(DATA_URL)
  if (!match) return null
  const bytes = Buffer.from(match[2], 'base64')
  const contentType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]
  return {
    body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    contentType,
    fileName: nameFor(contentType),
  }
}
