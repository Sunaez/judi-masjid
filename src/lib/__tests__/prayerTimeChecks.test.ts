import { describeUpcomingProblems, findTimeProblems, isRealDateKey, upcomingDateKeys } from '../prayerTimeChecks'

const good = {
  fajrStart: '6:30', fajrJamaat: '7:00', sunrise: '8:19', dhuhrStart: '12:11', dhuhrJamaat: '12:45',
  asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00',
}
const messages = (record: object) => findTimeProblems(record).map(problem => problem.message)

it('accepts a complete day, and an Isha jama\'at at the athan', () => {
  expect(messages(good)).toEqual([])
  expect(messages({ ...good, ishaJamaat: '17:33' })).toEqual([])
})

it('names missing, unreadable, out-of-order and 12-hour times', () => {
  expect(messages({ ...good, asrJamaat: ' ' })).toEqual(["Asr jama'at is missing"])
  expect(messages({ ...good, asrJamaat: '25:00' })).toEqual(['Asr jama\'at "25:00" is not a time (use HH:MM)'])
  expect(findTimeProblems({ ...good, asrStart: '14:55' })).toEqual([
    { fields: ['asrStart', 'asrJamaat'], message: "Asr jama'at (14:30) is before Asr start (14:55)" },
  ])
  expect(messages({ ...good, ishaStart: '5:33' })).toEqual(['Isha start is 5:33; it is being shown as 17:33'])
  expect(messages({})).toEqual(['No prayer times'])
})

it('checks real calendar dates', () => {
  expect(isRealDateKey('29/02/2028')).toBe(true)
  expect(isRealDateKey('29/02/2027')).toBe(false)
  expect(isRealDateKey('1/1/2027')).toBe(false)
})

it('describes the next 14 days across the new year', () => {
  const dates = upcomingDateKeys(new Date('2026-12-25T12:00:00Z'))
  expect(dates).toHaveLength(14)
  expect(dates.at(-1)).toBe('07/01/2027')
  const day = (date: string, changes = {}) => ({ date, ...good, ...changes })
  const december = [25, 26, 27, 31].map(d => day(`${d}/12/2026`, d === 26 ? { asrJamaat: '' } : {}))
  expect(describeUpcomingProblems(dates, december)).toEqual([
    "Saturday 26 December 2026: Asr jama'at is missing",
    'Monday 28 December 2026 to Wednesday 30 December 2026: no prayer times',
    'January 2027 has no prayer times',
  ])
  expect(describeUpcomingProblems(dates, dates.map(date => day(date)))).toEqual([])
})
