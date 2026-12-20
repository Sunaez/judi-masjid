import {
  DEFAULT_JUMUAH_TIMES, getJumuahTime, isBritishSummerTime, isFriday, normalizeJumuahTimes,
  upcomingFriday, validateJumuahTimes,
} from '../jumuah'
import { mosqueDateKey } from '../mosqueClock'

const times = { winter: '12:45', summer: '13:30' }

describe('Jumu\'ah time', () => {
  it('uses the winter time on a mid-winter Friday', () => {
    expect(getJumuahTime(new Date('2026-12-18T10:00:00Z'), times)).toBe('12:45')
  })

  it('uses the summer time on a mid-summer Friday', () => {
    expect(getJumuahTime(new Date('2026-07-17T10:00:00Z'), times)).toBe('13:30')
  })

  it('stays on winter time on the last Friday of March, before the clocks go forward', () => {
    // Clocks go forward on Sunday 29 March 2026.
    expect(isBritishSummerTime(new Date('2026-03-27T12:00:00Z'))).toBe(false)
    expect(getJumuahTime(new Date('2026-03-27T09:00:00Z'), times)).toBe('12:45')
    expect(getJumuahTime(new Date('2026-04-03T09:00:00Z'), times)).toBe('13:30')
  })

  it('stays on summer time on the last Friday of October, before the clocks go back', () => {
    // Clocks go back on Sunday 25 October 2026.
    expect(getJumuahTime(new Date('2026-10-23T09:00:00Z'), times)).toBe('13:30')
    expect(getJumuahTime(new Date('2026-10-30T09:00:00Z'), times)).toBe('12:45')
  })

  it('looks ahead to the coming Friday on other days', () => {
    // Sunday 25 Oct (clocks just went back) → Friday 30 Oct is GMT.
    expect(mosqueDateKey(upcomingFriday(new Date('2026-10-25T12:00:00Z')))).toBe('30/10/2026')
    expect(getJumuahTime(new Date('2026-10-25T12:00:00Z'), times)).toBe('12:45')
    // Thursday 26 March → Friday 27 March is still GMT even though BST starts that weekend.
    expect(getJumuahTime(new Date('2026-03-26T12:00:00Z'), times)).toBe('12:45')
  })

  it('uses the London date, not UTC, just after midnight BST', () => {
    // 23:30 UTC Thursday 16 July is 00:30 BST Friday 17 July.
    expect(isFriday(new Date('2026-07-16T23:30:00Z'))).toBe(true)
  })

  it('falls back to defaults for missing or malformed settings', () => {
    expect(normalizeJumuahTimes(undefined)).toEqual(DEFAULT_JUMUAH_TIMES)
    expect(normalizeJumuahTimes({ winter: '13:00', summer: '1:30pm' })).toEqual({ winter: '13:00', summer: '13:30' })
    expect(validateJumuahTimes({ winter: '12:45', summer: '25:00' })).toMatch(/summer/)
    expect(validateJumuahTimes(times)).toBeNull()
  })
})
