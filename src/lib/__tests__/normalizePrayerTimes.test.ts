import { normalizePrayerTimes } from '../normalizePrayerTimes'
import { findActivePostPrayerEvent, getAthanPhase, getJamaatRows, getNextPrayer, getPostPrayerEvents, isInDowntimeWindow } from '../prayerTimeUtils'

const day = (fajrStart: string, fajrJamaat: string, sunrise: string, dhuhrStart: string, dhuhrJamaat: string,
  asrStart: string, asrJamaat: string, maghrib: string, ishaStart: string, ishaJamaat: string) =>
  ({ fajrStart, fajrJamaat, sunrise, dhuhrStart, dhuhrJamaat, asrStart, asrJamaat, maghrib, ishaStart, ishaJamaat })
// Real records from the timetable.
const july31 = day('03:29', '04:15', '05:26', '13:15', '13:30', '17:22', '', '21:02', '22:22', '22:22')
const october9 = day('05:53', '06:30', '07:23', '12:55', '13:30', '15:46', '16:30', '18:29', '7:59', '19:59')
const october25 = day('05:20', '07:00', '06:51', '11:52', '12:45', '14:19', '15:00', '16:54', '6:24', '18:24')
const march15 = day('4:37', '5:00', '6:23', '12:12', '12:45', '16:55', '16:30', '18:12', '19:42', '19:42')
const december31 = day('6:35', '7:00', '8:19', '12:11', '12:45', '13:47', '14:30', '16:03', '17:33', '18:00')

describe('normalizePrayerTimes', () => {
  it('skips each missing or invalid time without losing the others', () => {
    for (const key of Object.keys(december31)) {
      for (const bad of ['', '  ', '24:00', 'soon', undefined, null, 5]) {
        expect(normalizePrayerTimes({ ...december31, [key]: bad })).toEqual({ ...december31, [key]: null })
      }
    }
  })

  it('returns null only when nothing is usable', () => {
    expect(normalizePrayerTimes(null)).toBeNull()
    expect(normalizePrayerTimes({ fajrStart: '', date: '01/01/2027' })).toBeNull()
  })

  it('corrects an Isha start typed as a 12-hour time, and nothing else', () => {
    expect(normalizePrayerTimes(october9)).toEqual({ ...october9, ishaStart: '19:59' })
    expect(normalizePrayerTimes(october25)?.ishaStart).toBe('18:24')
    expect(normalizePrayerTimes(december31)).toEqual(december31)
    // 10:00 → 22:00 would be after the jama'at, so it isn't a safe correction.
    expect(normalizePrayerTimes({ ...december31, ishaStart: '10:00' })?.ishaStart).toBe('10:00')
  })
})

describe('a skipped time leaves the rest of the day working', () => {
  const times = normalizePrayerTimes(july31)!

  it('moves the next prayer on past the missing one', () => {
    expect(getNextPrayer(times, new Date('2026-07-31T17:00:00Z'))?.name).toBe('Maghrib')
  })

  it('drops the missing jama\'at from events but keeps its row', () => {
    expect(getPostPrayerEvents(times, false).map(event => event.name)).toEqual(['Fajr', 'Dhuhr', 'Maghrib', 'Isha'])
    expect(getJamaatRows(times, false)[2]).toEqual({ name: 'Asr', startTime: '17:22', jamaatTime: null })
    expect(findActivePostPrayerEvent(times, new Date('2026-07-31T23:01:00Z'), false)).toBeNull()
  })

  it('has no Taraweh without an Isha jama\'at', () => {
    expect(getJamaatRows({ ...times, ishaJamaat: null }, true).map(row => row.name)).not.toContain('Taraweh')
  })

  it('uses the start time for off-peak mode, or stays on the normal screen', () => {
    const december = normalizePrayerTimes(december31)!
    expect(isInDowntimeWindow({ ...december, ishaJamaat: null }, 18 * 60 + 40, false)).toBe(true)
    expect(isInDowntimeWindow({ ...december, ishaJamaat: null, ishaStart: null }, 23 * 60, false)).toBe(false)
  })
})

describe('getAthanPhase', () => {
  const at = (time: string, date = '2026-12-31') => new Date(`${date}T${time}Z`)
  const times = normalizePrayerTimes(december31)!

  it.each([
    ['13:45:59', null], ['13:46:00', 'countdown'], ['13:46:59', 'countdown'], ['13:47:00', 'athan'],
    ['13:48:59', 'athan'], ['13:49:00', null],
  ])('Asr at 13:47: %s → %s', (time, phase) => {
    expect(getAthanPhase(times, at(time))?.phase ?? null).toBe(phase)
  })

  it('gives the prayer and its jama\'at', () => {
    expect(getAthanPhase(times, at('13:47:30'))).toEqual({
      phase: 'athan', name: 'Asr', at: at('13:47:00'), jamaat: { label: "Jama'at", time: '14:30' },
    })
  })

  it('covers Fajr and Dhuhr, and never Maghrib', () => {
    expect(getAthanPhase(times, at('06:35:00'))?.name).toBe('Fajr')
    expect(getAthanPhase(times, at('12:11:00'))?.name).toBe('Dhuhr')
    expect(getAthanPhase(times, at('16:02:30'))).toBeNull()
    expect(getAthanPhase(times, at('16:03:00'))).toBeNull()
  })

  it.each([['17:33', false], ['17:35', false], ['17:36', true], ['17:38', true], ['18:00', true]])(
    'Isha starting 17:33 with jama\'at at %s → %s', (ishaJamaat, shown) => {
      expect(Boolean(getAthanPhase({ ...times, ishaJamaat }, at('17:33:00')))).toBe(shown)
    })

  it('skips only the athan whose start is missing', () => {
    const skipped = { ...times, asrStart: null }
    expect(getAthanPhase(skipped, at('13:47:00'))).toBeNull()
    expect(getAthanPhase(skipped, at('17:33:00'))?.name).toBe('Isha')
  })

  it('announces without a jama\'at line when that is missing, except Isha which can\'t be checked', () => {
    expect(getAthanPhase({ ...times, asrJamaat: null }, at('13:47:00'))?.jamaat).toBeNull()
    expect(getAthanPhase({ ...times, ishaJamaat: null }, at('17:33:00'))).toBeNull()
  })

  it('skips an athan entered later than its jama\'at (15 March 2026)', () => {
    expect(getAthanPhase(normalizePrayerTimes(march15), at('16:55:00', '2026-03-15'))).toBeNull()
  })

  it('does not announce October\'s mistyped Isha in the morning (or evening, when it equals the jama\'at)', () => {
    const october = normalizePrayerTimes(october9)
    expect(getAthanPhase(october, at('06:59:00', '2026-10-09'))).toBeNull()
    expect(getAthanPhase(october, at('18:59:00', '2026-10-09'))).toBeNull()
  })

  it('gives the Jumu\'ah time on a Friday, on London time in summer', () => {
    const jumuah = { winter: '12:45', summer: '13:30' }
    const july = normalizePrayerTimes(july31)
    expect(getAthanPhase(july, at('12:15:00', '2026-07-31'), jumuah)).toMatchObject({
      phase: 'athan', name: 'Dhuhr', jamaat: { label: "Jumu'ah", time: '13:30' },
    })
    expect(getAthanPhase(july, at('12:15:00', '2026-07-30'), jumuah)?.jamaat?.label).toBe("Jama'at")
  })
})
