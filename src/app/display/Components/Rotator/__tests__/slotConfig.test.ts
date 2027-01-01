import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { getRotatorSlotOrder, isPrayerSlotOver } from '../slotConfig'

describe('isPrayerSlotOver', () => {
  const times = { fajrJamaat: '05:30', dhuhrJamaat: '13:00', asrJamaat: '16:00', maghrib: '18:30', ishaJamaat: '21:00' } as PrayerTimes
  const at = (hour: number, minute: number) => hour * 60 + minute

  it('ends the prayer table at Isha, when its last row goes, also while Taraweh is still to come', () => {
    expect(isPrayerSlotOver('prayer-table', times, at(20, 59))).toBe(false)
    expect(isPrayerSlotOver('prayer-table', times, at(21, 0))).toBe(true)
  })

  it('ends the Taraweh slide when Taraweh starts', () => {
    expect(isPrayerSlotOver('taraweh', times, at(21, 19))).toBe(false)
    expect(isPrayerSlotOver('taraweh', times, at(21, 20))).toBe(true)
  })

  it('leaves out missing times', () => {
    expect(isPrayerSlotOver('prayer-table', { ...times, ishaJamaat: null }, at(19, 0))).toBe(true)
    expect(isPrayerSlotOver('taraweh', { ...times, ishaJamaat: null }, at(12, 0))).toBe(true)
    expect(isPrayerSlotOver('prayer-table', null, at(12, 0))).toBe(true)
  })
})

it("goes by Jumu'ah instead of Dhuhr on a Friday", () => {
  jest.useFakeTimers({ now: new Date('2027-01-08T13:00:00Z') })
  const dhuhrOnly = { dhuhrJamaat: '13:15' } as PrayerTimes
  expect(isPrayerSlotOver('prayer-table', dhuhrOnly, 13 * 60, { winter: '12:45', summer: '13:30' })).toBe(true)
  jest.setSystemTime(new Date('2027-01-07T13:00:00Z'))
  expect(isPrayerSlotOver('prayer-table', dhuhrOnly, 13 * 60, { winter: '12:45', summer: '13:30' })).toBe(false)
  jest.useRealTimers()
})

describe('getRotatorSlotOrder', () => {
  it('includes taraweh slide during Ramadan', () => {
    expect(getRotatorSlotOrder(true, false)).toEqual([
      'welcome',
      'prayer-table',
      'taraweh',
      'message',
      'date-time-weather',
      'weather-message',
      'donation',
      'feedback',
    ])
  })

  it('excludes taraweh slide outside Ramadan', () => {
    expect(getRotatorSlotOrder(false, false)).toEqual([
      'welcome',
      'prayer-table',
      'message',
      'date-time-weather',
      'weather-message',
      'donation',
      'feedback',
    ])
  })

  it('includes Eid al-Adha prayer slide when active', () => {
    expect(getRotatorSlotOrder(false, true)).toEqual([
      'welcome',
      'eid-prayer',
      'prayer-table',
      'message',
      'date-time-weather',
      'weather-message',
      'donation',
      'feedback',
    ])
  })
})
