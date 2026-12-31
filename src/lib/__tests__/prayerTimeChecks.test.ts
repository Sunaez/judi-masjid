import { findJumps, findTimeProblems, isRealDateKey, upcomingDateKeys } from '../prayerTimeChecks'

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

it('lists the next 14 days across the new year', () => {
  const dates = upcomingDateKeys(new Date('2026-12-25T12:00:00Z'))
  expect(dates).toHaveLength(14)
  expect(dates.at(-1)).toBe('07/01/2027')
})

describe('findJumps', () => {
  const jumps = (key: string, days: Record<string, string>) =>
    [...findJumps(Object.entries(days).map(([date, time]) => ({ date, times: { [key]: time } })))].map(([date, problems]) => `${date}: ${problems.map(p => p.message).join()}`)

  it('reports a wrong day once, and a lasting change once', () => {
    expect(jumps('asrStart', { '14/03/2026': '15:54', '15/03/2026': '16:55', '16/03/2026': '15:56', '17/03/2026': '15:57' })).toEqual(['15/03/2026: Asr start jumps from 15:54 on 14/03 to 16:55'])
    expect(jumps('asrStart', { '19/02/2026': '14:57', '20/02/2026': '15:30', '21/02/2026': '15:31' })).toHaveLength(1)
  })

  it('allows for the clocks changing, and notices when the times did not change with them', () => {
    expect(jumps('maghrib', { '27/03/2027': '18:23', '28/03/2027': '19:25', '29/03/2027': '19:27' })).toEqual([])
    expect(jumps('maghrib', { '30/10/2027': '17:38', '31/10/2027': '16:36' })).toEqual([])
    expect(jumps('maghrib', { '27/03/2027': '18:23', '28/03/2027': '18:25' })).toHaveLength(1)
  })

  it('does not compare days more than a week apart', () => {
    expect(jumps('fajrStart', { '01/01/2027': '6:30', '01/03/2027': '5:00' })).toEqual([])
  })
})
