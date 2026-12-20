/** @jest-environment node */
import { getActiveTimetableLink } from '../activeTimetable'
import { getJumuahTimes } from '../jumuahTimes'

describe("server reads for Jumu'ah times and the active timetable", () => {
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

  it("reads settings/jumuah", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ fields: { winter: { stringValue: '13:00' }, summer: { stringValue: '13:45' } } }) })
    await expect(getJumuahTimes()).resolves.toEqual({ winter: '13:00', summer: '13:45' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/documents\/settings\/jumuah$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { tags: ['site-settings'] } })
  })

  it("falls back to 12:45 / 13:30 when the document is missing or the read fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404 })
    await expect(getJumuahTimes()).resolves.toEqual({ winter: '12:45', summer: '13:30' })
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(getJumuahTimes()).resolves.toEqual({ winter: '12:45', summer: '13:30' })
  })

  it('tells pages only the label and id of the active timetable, never the image', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => [{ document: { name: 'projects/judi-test/databases/(default)/documents/timetables/abc123', fields: { label: { stringValue: 'December 2026' }, originalName: { stringValue: 'Dec 2026.jpg' } } } }] })
    await expect(getActiveTimetableLink()).resolves.toEqual({ label: 'December 2026', fileName: 'Dec 2026.jpg', version: 'abc123' })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.structuredQuery.select.fields).toEqual([{ fieldPath: 'label' }, { fieldPath: 'originalName' }, { fieldPath: 'contentType' }])
    expect(fetchMock.mock.calls[0][0]).toMatch(/documents:runQuery$/)
  })

  it('returns null when no timetable is active, or the read fails', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => [{ readTime: 'x' }] })
    await expect(getActiveTimetableLink()).resolves.toBeNull()
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(getActiveTimetableLink()).resolves.toBeNull()
  })
})
