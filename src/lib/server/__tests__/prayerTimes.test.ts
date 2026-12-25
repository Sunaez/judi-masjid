/** @jest-environment node */
import { getInitialPrayerTimes, prayerTimesDocumentUrl } from '../prayerTimes'

const times = {
  fajrStart: '03:00', fajrJamaat: '03:30', sunrise: '04:42', dhuhrStart: '13:05', dhuhrJamaat: '13:30',
  asrStart: '17:25', asrJamaat: '18:00', maghrib: '21:30', ishaStart: '22:50', ishaJamaat: '23:00',
}
const restDocument = { fields: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, { stringValue: v }])) }

describe('server prayer times read', () => {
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

  it('reads the London date, not the server (UTC) date, at 00:30 BST', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => restDocument })

    const result = await getInitialPrayerTimes(new Date('2026-06-14T23:30:00Z'))

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://firestore.googleapis.com/v1/projects/judi-test/databases/(default)/documents/prayerTimes/2026/06/15'
    )
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { revalidate: 600, tags: ['prayer-times'] } })
    expect(result).toEqual({ date: '15/06/2026', times })
  })

  it('uses the Firestore emulator when FIRESTORE_EMULATOR_HOST is set', () => {
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
    expect(prayerTimesDocumentUrl('20/12/2026')).toBe(
      'http://127.0.0.1:8080/v1/projects/judi-test/databases/(default)/documents/prayerTimes/2026/12/20'
    )
  })

  it('returns null, without throwing, when the day is missing, the read fails or the data is bad', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) })
    await expect(getInitialPrayerTimes()).resolves.toBeNull()

    fetchMock.mockRejectedValueOnce(new Error('network down'))
    await expect(getInitialPrayerTimes()).resolves.toBeNull()

    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ fields: { fajrStart: { stringValue: '' } } }) })
    await expect(getInitialPrayerTimes()).resolves.toBeNull()
  })

  it('keeps the rest of the day when one time is blank', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ fields: { ...restDocument.fields, asrJamaat: { stringValue: '' } } }) })
    const result = await getInitialPrayerTimes(new Date('2026-07-31T12:00:00Z'))
    expect(result).toEqual({ date: '31/07/2026', times: { ...times, asrJamaat: null } })
  })

  it('skips the read when no Firebase project is configured', async () => {
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    await expect(getInitialPrayerTimes()).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
