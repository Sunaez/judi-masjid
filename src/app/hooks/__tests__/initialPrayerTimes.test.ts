// The hook module loads the Firestore client; only the pure date check is under test here.
jest.mock('@/lib/firebase/prayerTimes', () => ({
  getPrayerTimesByDate: jest.fn(),
  getTodayDateString: (date?: Date) => jest.requireActual('@/lib/mosqueClock').mosqueDateKey(date),
}))

import { acceptInitialTimes } from '../usePrayerTimesFromFirebase'

const times = {
  fajrStart: '03:00', fajrJamaat: '03:30', sunrise: '04:42', dhuhrStart: '13:05', dhuhrJamaat: '13:30',
  asrStart: '17:25', asrJamaat: '18:00', maghrib: '21:30', ishaStart: '22:50', ishaJamaat: '23:00',
}

describe('acceptInitialTimes (server-rendered times are for today in London)', () => {
  // 23:30 UTC on 14 June is 00:30 BST on 15 June in London.
  const halfPastMidnightBst = new Date('2026-06-14T23:30:00Z')

  it('at 00:30 BST rejects a page rendered for the previous London day', () => {
    expect(acceptInitialTimes({ date: '14/06/2026', times }, halfPastMidnightBst)).toBeNull()
  })

  it('at 00:30 BST accepts times for the new London day, even though it is still the 14th in UTC', () => {
    expect(acceptInitialTimes({ date: '15/06/2026', times }, halfPastMidnightBst)).toEqual(times)
  })

  it('at 00:30 GMT the London and UTC dates agree', () => {
    const halfPastMidnightGmt = new Date('2026-12-20T00:30:00Z')
    expect(acceptInitialTimes({ date: '20/12/2026', times }, halfPastMidnightGmt)).toEqual(times)
    expect(acceptInitialTimes({ date: '19/12/2026', times }, halfPastMidnightGmt)).toBeNull()
  })

  it('uses the London date on the day the clocks go forward', () => {
    // 29 March 2026: 00:30 GMT, then clocks jump 01:00 -> 02:00 BST.
    expect(acceptInitialTimes({ date: '29/03/2026', times }, new Date('2026-03-29T00:30:00Z'))).toEqual(times)
    expect(acceptInitialTimes({ date: '28/03/2026', times }, new Date('2026-03-29T00:30:00Z'))).toBeNull()
  })

  it('skips only a malformed time, and ignores a day with none', () => {
    expect(acceptInitialTimes(null, halfPastMidnightBst)).toBeNull()
    expect(acceptInitialTimes({ date: '15/06/2026', times: { ...times, fajrStart: 'soon' } }, halfPastMidnightBst)).toEqual({ ...times, fajrStart: null })
  })
})
