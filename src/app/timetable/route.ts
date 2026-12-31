// A timetable image, on the site's own origin so the "Download" link can name the file and the
// preview can open it inline. `?v=<id>` serves that exact timetable, so a cached copy is never
// another month's; without it, today's is served. Works for uploads in Firebase Storage and for
// those stored as base64 in Firestore. `?download=1` sends it as an attachment named after the
// file uploaded in admin.
//
// 404 when there is no such timetable, or none for today (never another month's file); 502 when
// Firebase can't be reached. Cached by the CDN for 10 minutes, like the pages that link to it.
import { mosqueTimeOnDate } from '@/lib/mosqueClock'
import { getTimetableImage } from '@/lib/server/activeTimetable'
import { contentDisposition } from '@/lib/timetableFile'

export const dynamic = 'force-dynamic'

const CACHE_HEADER = 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600'

/** Today's timetable may change at midnight, so no copy may be kept past it. */
function untilMidnight(limit: number) {
  const seconds = Math.floor((mosqueTimeOnDate(0, 0, new Date(), 1).getTime() - Date.now()) / 1000)
  return `public, max-age=${Math.max(0, Math.min(limit, seconds))}`
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const download = params.has('download')
  const id = params.get('v')

  let image
  try {
    image = await getTimetableImage(id)
  } catch (error) {
    console.warn('[timetable] could not load the timetable:', error instanceof Error ? error.message : error)
    return new Response('The timetable could not be loaded. Please try again shortly.', {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  if (!image) {
    return new Response('No timetable has been published for this month yet.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': untilMidnight(60) },
    })
  }

  return new Response(image.body, {
    headers: {
      'Content-Type': image.contentType,
      'Content-Length': String(image.body.byteLength),
      // Saved under the name of the file uploaded in admin.
      'Content-Disposition': contentDisposition(download ? 'attachment' : 'inline', image.fileName),
      'Cache-Control': id ? CACHE_HEADER : untilMidnight(300),
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
