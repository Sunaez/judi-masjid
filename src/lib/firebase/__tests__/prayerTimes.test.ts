import {
  batchSavePrayerTimes,
  getPrayerTimesByDate,
  getPrayerTimesByMonth,
  getTodayDateString,
  getTomorrowDateString,
  savePrayerTimes,
} from '../prayerTimes'
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'
import {
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore'

jest.mock('@/lib/firebase', () => ({
  db: {},
}))

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  collection: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn(),
  writeBatch: jest.fn(() => ({
    set: jest.fn(),
    commit: jest.fn().mockResolvedValue(undefined),
  })),
  serverTimestamp: jest.fn(() => ({ seconds: Date.now() / 1000 })),
}))

const mockedGetDoc = getDoc as jest.Mock
const mockedSetDoc = setDoc as jest.Mock
const mockedWriteBatch = writeBatch as jest.Mock

describe('prayerTimes firebase service', () => {
  const mockPrayerTimes: RawPrayerTimes = {
    fajrStart: '05:30',
    fajrJamaat: '06:00',
    sunrise: '07:04',
    dhuhrStart: '11:54',
    dhuhrJamaat: '12:45',
    asrStart: '14:10',
    asrJamaat: '15:00',
    maghrib: '16:39',
    ishaStart: '18:09',
    ishaJamaat: '18:09',
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('returns DD/MM/YYYY from getTodayDateString', () => {
    expect(getTodayDateString()).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
  })

  it('formats today and tomorrow from a reference date', () => {
    const referenceDate = new Date(2024, 0, 15, 23, 30, 0)

    expect(getTodayDateString(referenceDate)).toBe('15/01/2024')
    expect(getTomorrowDateString(referenceDate)).toBe('16/01/2024')
  })

  it('throws friendly error when getPrayerTimesByDate fails', async () => {
    mockedGetDoc.mockRejectedValue(new Error('Network error'))

    await expect(getPrayerTimesByDate('01/11/2025')).rejects.toThrow(
      'Failed to fetch prayer times for 01/11/2025'
    )
  })

  it('throws friendly error when savePrayerTimes fails', async () => {
    mockedSetDoc.mockRejectedValue(new Error('Permission denied'))

    await expect(savePrayerTimes('01/11/2025', mockPrayerTimes)).rejects.toThrow(
      'Failed to save prayer times for 01/11/2025'
    )
  })

  it('batch-saves multiple prayer time rows in a single batch', async () => {
    await batchSavePrayerTimes([
      { date: '01/11/2025', times: mockPrayerTimes },
      { date: '02/11/2025', times: mockPrayerTimes },
    ])

    expect(mockedWriteBatch).toHaveBeenCalledTimes(1)
  })

  it('does not take an empty offline answer for an empty month', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.mocked(getDocs).mockResolvedValueOnce({ empty: true, docs: [], metadata: { fromCache: true } } as never)
    await expect(getPrayerTimesByMonth('2027', '01')).rejects.toThrow('Failed to fetch')
    jest.mocked(getDocs).mockResolvedValueOnce({ empty: true, docs: [], metadata: { fromCache: false } } as never)
    await expect(getPrayerTimesByMonth('2027', '01')).resolves.toEqual([])
  })
})
