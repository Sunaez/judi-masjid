// The active monthly timetable image, on the site's own origin so the "Download" link can name
// the file and the preview can open it inline. Works for uploads in Firebase Storage and for
// older uploads stored as base64 in Firestore. `?download=1` sends it as an attachment named
// after the file uploaded in admin, so every new timetable downloads under its own name.
//
// 404 when no timetable is active (never another month's file); 502 when Firebase can't be
// reached. Cached by the CDN for 10 minutes, like the pages that link to it.
import { getActiveTimetableImage } from '@/lib/server/activeTimetable'
import { contentDisposition } from '@/lib/timetableFile'

export const dynamic = 'force-dynamic'

const CACHE_HEADER = 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600'

export async function GET(request: Request) {
  const download = new URL(request.url).searchParams.has('download')

  let image
  try {
    image = await getActiveTimetableImage()
  } catch (error) {
    console.warn('[timetable] could not load the active timetable:', error instanceof Error ? error.message : error)
    return new Response('The timetable could not be loaded. Please try again shortly.', {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  if (!image) {
    return new Response('No timetable has been published for this month yet.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=60, s-maxage=60' },
    })
  }

  return new Response(image.body, {
    headers: {
      'Content-Type': image.contentType,
      'Content-Length': String(image.body.byteLength),
      // Saved under the name of the file uploaded in admin.
      'Content-Disposition': contentDisposition(download ? 'attachment' : 'inline', image.fileName),
      'Cache-Control': CACHE_HEADER,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
