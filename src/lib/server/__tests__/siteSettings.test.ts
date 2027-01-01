/** @jest-environment node */
import { getTimetableSchedule } from '../activeTimetable'
import { getEidPrayer, getJumuahTimes } from '../siteSettings'

describe("server reads for Jumu'ah times and the timetables", () => {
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

  it('reads settings/eidPrayer, and announces nothing when it is missing', async () => {
    const eid = { enabled: true, name: 'Eid al-Fitr', date: '2027-03-10', time: '08:30', place: 'Summerfield Park' }
    const fields = Object.fromEntries(Object.entries(eid).map(([key, value]) => [key, typeof value === 'boolean' ? { booleanValue: value } : { stringValue: value }]))
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ fields: { ...fields, updatedAt: { timestampValue: 'x' } } }) })
    await expect(getEidPrayer()).resolves.toEqual(eid)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/documents\/settings\/eidPrayer$/)
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404 })
    await expect(getEidPrayer()).resolves.toMatchObject({ enabled: false })
  })

  it("falls back to 12:45 / 13:30 when the document is missing or the read fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404 })
    await expect(getJumuahTimes()).resolves.toEqual({ winter: '12:45', summer: '13:30' })
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(getJumuahTimes()).resolves.toEqual({ winter: '12:45', summer: '13:30' })
  })

  it('gives pages the current and coming timetables, newest first, and never the image', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z') })
    const doc = (id: string, uploadedAt: string, fields: Record<string, string>) => ({ document: {
      name: `projects/judi-test/databases/(default)/documents/timetables/${id}`,
      fields: { uploadedAt: { timestampValue: uploadedAt }, ...Object.fromEntries(Object.entries(fields).map(([key, stringValue]) => [key, { stringValue }])) },
    } })
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => [
      doc('nov', '2026-10-30T10:00:00Z', { label: 'November 2026' }),
      doc('dec', '2026-11-30T10:00:00Z', { label: 'December 2026 Timetable', originalName: 'Dec 2026.jpg' }),
      doc('unknown', '2026-12-01T10:00:00Z', { label: 'New one' }),
      doc('jan', '2026-12-31T10:00:00Z', { label: 'January', originalName: 'x.png', contentType: 'image/png', kind: 'month', startDate: '2027-01-01', endDate: '2027-01-31' }),
    ] })
    await expect(getTimetableSchedule()).resolves.toEqual([
      { kind: 'month', startDate: '2027-01-01', endDate: '2027-01-31', label: 'January', fileName: 'x.png', version: 'jan' },
      { kind: 'month', startDate: '2026-12-01', endDate: '2026-12-31', label: 'December 2026 Timetable', fileName: 'Dec 2026.jpg', version: 'dec' },
    ])
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.structuredQuery.select.fields.map((field: { fieldPath: string }) => field.fieldPath)).not.toContain('imageData')
    jest.useRealTimers()
  })

  it('returns nothing when there are no timetables, or the read fails', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => [{ readTime: 'x' }] })
    await expect(getTimetableSchedule()).resolves.toEqual([])
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(getTimetableSchedule()).resolves.toEqual([])
  })
})
