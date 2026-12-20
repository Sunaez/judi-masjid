import {
  getIslamicDateParts,
  isEidAlFitrDate,
  isRamadanDate,
  isRamadanPeriod,
  isFirstTenDaysOfRamadan,
  isLastTenDaysOfRamadan,
} from '../islamicDate'

function mockIslamicDateParts(
  resolveParts: (date: Date) => { day: number; month: number; year: number }
) {
  jest.spyOn(Intl, 'DateTimeFormat').mockImplementation((() => {
    return {
      formatToParts: (date: Date) => {
        const { day, month, year } = resolveParts(date)
        return [
          { type: 'day', value: String(day) },
          { type: 'literal', value: '/' },
          { type: 'month', value: String(month) },
          { type: 'literal', value: '/' },
          { type: 'year', value: String(year) },
        ]
      },
    } as unknown as Intl.DateTimeFormat
  }) as unknown as typeof Intl.DateTimeFormat)
}

describe('islamicDate utilities', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('parses islamic date parts from formatter output', () => {
    mockIslamicDateParts(() => ({ day: 5, month: 9, year: 1447 }))

    expect(getIslamicDateParts(new Date('2026-02-18T12:00:00'))).toEqual({
      day: 5,
      month: 9,
      year: 1447,
    })
  })

  it('returns null when required islamic parts are missing', () => {
    jest.spyOn(Intl, 'DateTimeFormat').mockImplementation((() => {
      return {
        formatToParts: () => [{ type: 'month', value: '9' }],
      } as unknown as Intl.DateTimeFormat
    }) as unknown as typeof Intl.DateTimeFormat)

    expect(getIslamicDateParts(new Date())).toBeNull()
  })

  it('detects ramadan dates', () => {
    mockIslamicDateParts(() => ({ day: 12, month: 9, year: 1447 }))

    expect(isRamadanDate(new Date('2026-02-18T12:00:00'))).toBe(true)
  })

  it('detects ramadan period when adjacent day is in ramadan', () => {
    mockIslamicDateParts((date: Date) => {
      if (date.getDate() === 9) return { day: 29, month: 9, year: 1446 }
      if (date.getDate() === 10) return { day: 30, month: 8, year: 1446 }
      return { day: 1, month: 10, year: 1446 }
    })

    expect(isRamadanPeriod(new Date(2026, 0, 10, 12, 0, 0))).toBe(true)
  })

  it('detects first 10 days of ramadan correctly', () => {
    mockIslamicDateParts((date: Date) => {
      if (date.getDate() === 1) return { day: 10, month: 9, year: 1447 }
      return { day: 11, month: 9, year: 1447 }
    })

    expect(isFirstTenDaysOfRamadan(new Date(2026, 1, 1))).toBe(true)
    expect(isFirstTenDaysOfRamadan(new Date(2026, 1, 2))).toBe(false)
  })

  it('detects last 10 days of ramadan correctly', () => {
    mockIslamicDateParts((date: Date) => {
      if (date.getDate() === 1) return { day: 20, month: 9, year: 1447 }
      if (date.getDate() === 2) return { day: 21, month: 9, year: 1447 }
      return { day: 5, month: 10, year: 1447 }
    })

    expect(isLastTenDaysOfRamadan(new Date(2026, 1, 1))).toBe(false)
    expect(isLastTenDaysOfRamadan(new Date(2026, 1, 2))).toBe(true)
    expect(isLastTenDaysOfRamadan(new Date(2026, 1, 3))).toBe(false)
  })

  it('detects eid al-fitr for the first 3 days of shawwal', () => {
    mockIslamicDateParts((date: Date) => {
      if (date.getDate() === 1) return { day: 1, month: 10, year: 1447 }
      if (date.getDate() === 2) return { day: 3, month: 10, year: 1447 }
      return { day: 4, month: 10, year: 1447 }
    })

    expect(isEidAlFitrDate(new Date(2026, 2, 1))).toBe(true)
    expect(isEidAlFitrDate(new Date(2026, 2, 2))).toBe(true)
    expect(isEidAlFitrDate(new Date(2026, 2, 3))).toBe(false)
  })
})

describe('Umm al-Qura Hijri date (calculated, Europe/London)', () => {
  const { formatIslamicDate, formatIslamicDateForKey, formatGregorianDateForKey } = jest.requireActual('../islamicDate')

  it('gives 11 Rajab 1448 for Sunday 20 December 2026', () => {
    expect(formatIslamicDateForKey('20/12/2026')).toBe('11 Rajab 1448')
    expect(formatGregorianDateForKey('20/12/2026')).toBe('Sunday 20 December 2026')
  })

  it('changes day at London midnight, not UTC midnight', () => {
    // 23:30 UTC on 14 June is 00:30 BST on 15 June.
    expect(formatIslamicDate(new Date('2026-06-14T23:30:00Z'))).toBe(formatIslamicDateForKey('15/06/2026'))
    expect(formatIslamicDate(new Date('2026-06-14T22:30:00Z'))).toBe(formatIslamicDateForKey('14/06/2026'))
  })
})
