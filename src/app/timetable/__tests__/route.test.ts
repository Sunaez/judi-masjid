/** @jest-environment node */
import { GET } from '../route'

const docName = 'projects/judi-test/databases/(default)/documents/timetables/abc123'
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

const toFields = (fields: Record<string, string>) => Object.fromEntries(Object.entries(fields).map(([key, stringValue]) => [key, { stringValue }]))
const documentResponse = (fields: Record<string, string>) => ({ ok: true, status: 200, json: async () => ({ name: docName, fields: toFields(fields) }) })

describe('GET /timetable', () => {
  const originalEnv = { ...process.env }
  const fetchMock = jest.fn()

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'judi-test'
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = 'judi-test.appspot.com'
    delete process.env.FIREBASE_STORAGE_EMULATOR_HOST
    delete process.env.FIRESTORE_EMULATOR_HOST
    fetchMock.mockReset()
    global.fetch = fetchMock as unknown as typeof fetch
    jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    process.env = { ...originalEnv }
    jest.restoreAllMocks()
  })

  it('serves the timetable named in the link from Storage, inline or as a named attachment', async () => {
    fetchMock.mockImplementation(async (url: string | URL) =>
      String(url).includes('firestore')
        ? documentResponse({ label: 'December 2026', originalName: 'December 2026 Timetable.jpg', url: 'https://firebasestorage.googleapis.com/v0/b/judi-test.appspot.com/o/timetables%2Fabc123.jpg?alt=media' })
        : new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
    )

    const inline = await GET(new Request('http://localhost/timetable?v=abc123'))
    expect(inline.status).toBe(200)
    expect(fetchMock.mock.calls[0][0]).toBe(`https://firestore.googleapis.com/v1/${docName}`)
    expect(inline.headers.get('content-type')).toBe('image/jpeg')
    expect(inline.headers.get('content-disposition')).toMatch(/^inline; filename="December 2026 Timetable.jpg"/)
    expect(Buffer.from(await inline.arrayBuffer())).toEqual(jpeg)

    const download = await GET(new Request('http://localhost/timetable?v=abc123&download=1'))
    expect(download.headers.get('content-disposition')).toMatch(/^attachment; filename="December 2026 Timetable.jpg"/)
    expect(download.headers.get('cache-control')).toMatch(/s-maxage=600/)
  })

  it("without a name in the link, serves today's (saved in Firestore) and is not cached past midnight", async () => {
    jest.useFakeTimers({ now: new Date('2026-11-30T23:59:00Z') })
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('runQuery')
        ? { ok: true, status: 200, json: async () => [{ document: { name: docName, fields: toFields({ label: 'November 2026' }) } }] }
        : documentResponse({ label: 'November 2026', originalName: 'nov-timetable.png', imageData: `data:image/jpeg;base64,${jpeg.toString('base64')}` })
    )

    const response = await GET(new Request('http://localhost/timetable?download=1'))
    expect(response.status).toBe(200)
    // Older uploads were re-encoded as JPEG, so the extension follows the bytes.
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="nov-timetable.jpg"/)
    expect(response.headers.get('cache-control')).toBe('public, max-age=60')
    expect(Buffer.from(await response.arrayBuffer())).toEqual(jpeg)

    jest.setSystemTime(new Date('2026-12-01T00:00:00Z'))
    expect((await GET(new Request('http://localhost/timetable'))).status).toBe(404)
    jest.useRealTimers()
  })

  it('answers 404 for a timetable that does not exist or a made-up id', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 })
    expect((await GET(new Request('http://localhost/timetable?v=gone'))).status).toBe(404)
    fetchMock.mockClear()
    expect((await GET(new Request('http://localhost/timetable?v=../settings/jumuah'))).status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['another website', 'https://evil.example/v0/b/judi-test.appspot.com/o/timetables%2Fabc123.jpg'],
    ['a private address', 'http://169.254.169.254/latest/meta-data/'],
    ['another project', 'https://firebasestorage.googleapis.com/v0/b/someone-else.appspot.com/o/timetables%2Fabc123.jpg'],
    ['another folder', 'https://firebasestorage.googleapis.com/v0/b/judi-test.appspot.com/o/private%2Fabc123.jpg'],
    ['a climb out of the folder', 'https://firebasestorage.googleapis.com/v0/b/judi-test.appspot.com/o/timetables%2F/../../../elsewhere'],
    ['something that is not an address', 'abc123.jpg'],
  ])('never fetches an image address in %s', async (_where, url) => {
    fetchMock.mockResolvedValue(documentResponse({ label: 'December 2026', url }))
    expect((await GET(new Request('http://localhost/timetable?v=abc123'))).status).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(1) // the document itself
  })

  it.each(['text/html', 'image/svg+xml', ''])('does not pass on a stored file of type "%s"', async contentType => {
    fetchMock.mockImplementation(async (url: string | URL) =>
      String(url).includes('firestore')
        ? documentResponse({ url: 'https://firebasestorage.googleapis.com/v0/b/judi-test.appspot.com/o/timetables%2Fabc123.jpg?alt=media' })
        : new Response(Buffer.from('<script>alert(1)</script>'), { headers: { 'Content-Type': contentType } })
    )
    const response = await GET(new Request('http://localhost/timetable?v=abc123'))
    expect(response.status).toBe(502)
    expect(await response.text()).not.toContain('<script>')
  })

  it('answers 502, not 404, when Firebase cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    const response = await GET(new Request('http://localhost/timetable'))
    expect(response.status).toBe(502)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
