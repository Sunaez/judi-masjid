import {
  blankDay, copyBlock, fillBelow, jumpFrom, monthDates, monthOfDate, parseClipboard, parseQuickTime, planPaste, sameTime, setBlock, shiftMonth, tabFrom,
  type CellBlock, type TimeKey,
} from '../timetableGrid'

const dates = ['01/02/2027', '02/02/2027', '03/02/2027']
const at = (row: number, col: number): CellBlock => ({ top: row, bottom: row, left: col, right: col })

it.each<[string, TimeKey, string]>([
  ['630', 'fajrStart', '6:30'], ['6:30', 'fajrStart', '6:30'], ['06:30', 'fajrStart', '6:30'], ['6.30', 'fajrStart', '6:30'], ['6', 'fajrStart', '6:00'],
  ['1830', 'maghrib', '18:30'], ['18:30:00', 'maghrib', '18:30'], ['815', 'ishaJamaat', '20:15'], ['8:17', 'ishaStart', '20:17'], ['0:10', 'ishaStart', '0:10'],
  ['245', 'asrStart', '14:45'], ['1:15', 'dhuhrJamaat', '13:15'], ['1159', 'dhuhrStart', '11:59'], ['12:45', 'dhuhrJamaat', '12:45'],
  ['7:15 pm', 'fajrStart', '19:15'], ['7:15am', 'ishaStart', '7:15'], ['12am', 'ishaStart', '0:00'],
  ['', 'asrStart', ''], ['25:00', 'asrStart', '25:00'], ['6:75', 'fajrStart', '6:75'], ['183', 'maghrib', '183'], ['soon', 'maghrib', 'soon'],
])('reads "%s" in %s as "%s"', (typed, key, time) => expect(parseQuickTime(typed, key)).toBe(time))

it('treats a leading zero as the same time, but not morning and evening', () => {
  expect(sameTime('06:30', '6:30')).toBe(true)
  expect(sameTime('8:17', '20:17')).toBe(false)
})

it('knows the days of a month', () => {
  expect(monthDates('2027-02')).toHaveLength(28)
  expect(monthDates('2028-02').at(-1)).toBe('29/02/2028')
  expect(monthOfDate('29/02/2028')).toBe('2028-02')
  expect([shiftMonth('2026-12', 1), shiftMonth('2027-01', -1)]).toEqual(['2027-01', '2026-12'])
})

it('tabs across rows and stops at the ends', () => {
  expect(tabFrom({ row: 0, col: 9 }, 1, 3, 10)).toEqual({ row: 1, col: 0 })
  expect(tabFrom({ row: 1, col: 0 }, -1, 3, 10)).toEqual({ row: 0, col: 9 })
  expect(tabFrom({ row: 2, col: 9 }, 1, 3, 10)).toBeNull()
  expect(tabFrom({ row: 0, col: 0 }, -1, 3, 10)).toBeNull()
})

it('jumps to the end of a run, over a gap, or to the edge', () => {
  const jump = (from: number, step: number, filled: number[]) => jumpFrom({ row: from, col: 0 }, step, 0, 10, 10, ({ row }) => filled.includes(row)).row
  expect(jump(0, 1, [0, 1, 2, 5])).toBe(2)
  expect(jump(2, 1, [0, 1, 2, 5])).toBe(5)
  expect(jump(5, 1, [0, 1, 2, 5])).toBe(9)
  expect(jump(5, -1, [0, 1, 2, 5])).toBe(2)
  expect(jump(9, 1, [])).toBe(9)
})

it('copies, sets and fills blocks', () => {
  const valueOf = (date: string, key: TimeKey) => `${date.slice(0, 2)}${key === 'fajrStart' ? 'a' : 'b'}`
  expect(copyBlock({ top: 0, bottom: 1, left: 0, right: 1 }, dates, valueOf)).toBe('01a\t01b\n02a\t02b')
  expect(setBlock({ top: 1, bottom: 2, left: 7, right: 7 }, dates, '630')).toEqual([
    { date: '02/02/2027', key: 'maghrib', value: '18:30' }, { date: '03/02/2027', key: 'maghrib', value: '18:30' },
  ])
  // A block of several rows repeats.
  expect(fillBelow({ top: 0, bottom: 1, left: 0, right: 0 }, 3, [...dates, '04/02/2027'], valueOf).map(change => change.value)).toEqual(['01a', '02a'])
  expect(Object.keys(blankDay())).toHaveLength(10)
})

it('keeps blank cells and ignores only the final line break', () => {
  expect(parseClipboard('6:01\t6:31\r\n\t\r\n6:03\t6:33\r\n')).toEqual([['6:01', '6:31'], ['', ''], ['6:03', '6:33']])
  expect(parseClipboard('6:01\n\n')).toEqual([['6:01'], ['']])
})

it('pastes a block from the chosen cell, without its headings, and counts what does not fit', () => {
  const plan = planPaste('Isha\tJamaat\tNotes\n8:00\t8:30\t19:00\n18:01\t18:31\t19:01', dates, at(2, 8))
  expect(plan.changes).toEqual([{ date: '03/02/2027', key: 'ishaStart', value: '20:00' }, { date: '03/02/2027', key: 'ishaJamaat', value: '20:30' }])
  expect(plan.skipped).toBe(4)
  expect(plan.block).toEqual({ top: 2, bottom: 2, left: 8, right: 9 })
})

it('fills the whole selection from one copied cell', () => {
  expect(planPaste('12:45\n', dates, { top: 0, bottom: 2, left: 4, right: 4 }).changes.map(change => change.date)).toEqual(dates)
})

it('matches rows by date when the block has a date column, whichever cell was chosen', () => {
  const plan = planPaste('Date\tFajr\tFajr-Jamaat\n3/2/2027\t6:00\t6:30\n01/02/2027\t6:03\t6:30\n09/02/2027\t5:50\t6:15', dates, at(1, 7))
  expect(plan.changes).toEqual([
    { date: '03/02/2027', key: 'fajrStart', value: '6:00' }, { date: '03/02/2027', key: 'fajrJamaat', value: '6:30' },
    { date: '01/02/2027', key: 'fajrStart', value: '6:03' }, { date: '01/02/2027', key: 'fajrJamaat', value: '6:30' },
  ])
  expect(plan.skipped).toBe(2)
})
