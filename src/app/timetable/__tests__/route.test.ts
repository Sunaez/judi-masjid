/** @jest-environment node */
import { GET } from '../route'

const docName = 'projects/judi-test/databases/(default)/documents/timetables/abc123'
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

function queryResponse(fields: Record<string, string>) {
  return {
    ok: true, status: 200,
    json: async () => [{ document: { name: docName, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { stringValue: v }])) } }],
  }
}

describe('GET /timetable', () => {
  const originalEnv = { ...process.env }
  const fetchMock = jest.fn()

  beforeEach(() => {
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'judi-test'
    delete process.env.FIRESTORE_EMULATOR_HOST
    fetchMock.mockReset()
    global.fetch = fetchMock as unknown as typeof fetch
    jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    process.env = { ...originalEnv }
    jest.restoreAllMocks()
  })

  it('serves an upload from Storage inline, and as a named attachment with ?download=1', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('runQuery')
        ? queryResponse({ label: 'December 2026', originalName: 'December 2026 Timetable.jpg', url: 'https://firebasestorage.googleapis.com/v0/b/x/o/timetables%2Fabc123.jpg?alt=media' })
        : new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
    )

    const inline = await GET(new Request('http://localhost/timetable?v=abc123'))
    expect(inline.status).toBe(200)
    expect(inline.headers.get('content-type')).toBe('image/jpeg')
    expect(inline.headers.get('content-disposition')).toMatch(/^inline; filename="December 2026 Timetable.jpg"/)
    expect(Buffer.from(await inline.arrayBuffer())).toEqual(jpeg)

    const download = await GET(new Request('http://localhost/timetable?v=abc123&download=1'))
    expect(download.headers.get('content-disposition')).toMatch(/^attachment; filename="December 2026 Timetable.jpg"/)
    expect(download.headers.get('cache-control')).toMatch(/s-maxage=600/)
  })

  it('decodes an older upload stored as base64 in Firestore', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('runQuery')
        ? queryResponse({ label: 'November 2026', originalName: 'nov-timetable.png' })
        : { ok: true, status: 200, json: async () => ({ fields: { imageData: { stringValue: `data:image/jpeg;base64,${jpeg.toString('base64')}` } } }) }
    )

    const response = await GET(new Request('http://localhost/timetable?download=1'))
    expect(response.status).toBe(200)
    expect(fetchMock.mock.calls[1][0]).toBe(`https://firestore.googleapis.com/v1/${docName}?mask.fieldPaths=imageData`)
    // Older uploads were re-encoded as JPEG, so the extension follows the bytes.
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="nov-timetable.jpg"/)
    expect(Buffer.from(await response.arrayBuffer())).toEqual(jpeg)
  })

  it('answers 404 when no timetable is active', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => [{ readTime: 'x' }] })
    expect((await GET(new Request('http://localhost/timetable'))).status).toBe(404)
  })

  it('answers 502, not 404, when Firebase cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    const response = await GET(new Request('http://localhost/timetable'))
    expect(response.status).toBe(502)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
