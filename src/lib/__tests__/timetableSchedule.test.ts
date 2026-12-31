import { guessPeriod, isIsoDate, monthOf, monthPeriod, mosqueToday, nextRamadan, periodFromText, periodName, periodOf, pickTimetables, type TimetablePeriod } from '../timetableSchedule'

const jan = monthPeriod(2027, 1), feb = monthPeriod(2027, 2), mar = monthPeriod(2027, 3)
const ramadan: TimetablePeriod = { kind: 'ramadan', startDate: '2027-02-08', endDate: '2027-03-08' }

it('knows month lengths and the next year', () => {
  expect(feb).toEqual({ kind: 'month', startDate: '2027-02-01', endDate: '2027-02-28' })
  expect(monthPeriod(2028, 2).endDate).toBe('2028-02-29')
  expect(monthOf('2026-12-31', 1)).toEqual(jan)
  expect(isIsoDate('2027-02-30')).toBe(false)
})

it('finds Ramadan before, during and after it', () => {
  expect(nextRamadan('2026-12-31')).toEqual(ramadan)
  expect(nextRamadan('2027-02-08')).toEqual(ramadan)
  expect(nextRamadan('2027-03-08')).toEqual(ramadan)
  expect(nextRamadan('2027-03-09').startDate).toBe('2028-01-28')
})

it.each([
  ['Feb 2027.jpg', feb], ['February_2027_final.PNG', feb], ['02-2027.jpg', feb], ['2027-02.png', feb], ['2.2027.jpeg', feb],
  ['R-2027.jpg', ramadan], ['Ramadan.png', ramadan], ['ramadhan timetable 2027.jpg', ramadan], ['January.jpg', jan],
  ['December 2026 Timetable', monthPeriod(2026, 12)], ['Sept 2027.jpg', monthPeriod(2027, 9)],
  ['WhatsApp Image 2026-12-28 at 18.22.01.jpeg', null], ['IMG_20270104_101500.jpg', null], ['Screenshot 28-12-2026.png', null],
  ['timetable.jpg', null], ['Marketing.png', null], ['new design (3).jpg', null],
])('reads %s', (name, expected) => {
  expect(periodFromText(name, '2026-12-31')).toEqual(expected)
})

it('needs a year when there is no date to compare with', () => {
  expect(periodFromText('January.jpg')).toBeNull()
})

it.each([
  ['2027-01-01', jan], ['2027-01-15', jan], ['2027-01-16', feb], ['2027-01-31', feb], ['2026-12-31', jan],
])('guesses the month for an unnamed file on %s', (today, expected) => {
  expect(guessPeriod('IMG_1.jpg', today, [])).toEqual(expected)
})

it('prefers the month that has no timetable yet', () => {
  expect(guessPeriod('IMG_1.jpg', '2027-01-04', [jan])).toEqual(feb)
  expect(guessPeriod('IMG_1.jpg', '2027-01-28', [feb])).toEqual(jan)
  expect(guessPeriod('IMG_1.jpg', '2027-01-28', [jan, feb])).toEqual(feb)
  expect(guessPeriod('March 2027.jpg', '2027-01-04', [jan])).toEqual(mar)
})

it('switches month, to Ramadan and back on the right days', () => {
  const all = [mar, ramadan, feb, jan]
  const names = (day: string) => { const { main, also } = pickTimetables(all, day); return [main && periodName(main), also && periodName(also)] }
  expect(names('2026-12-31')).toEqual([null, null])
  expect(names('2027-01-31')).toEqual(['January 2027', null])
  expect(names('2027-02-01')).toEqual(['February 2027', null])
  expect(names('2027-02-07')).toEqual(['February 2027', null])
  expect(names('2027-02-08')).toEqual(['Ramadan 2027', 'February 2027'])
  expect(names('2027-03-01')).toEqual(['Ramadan 2027', 'March 2027'])
  expect(names('2027-03-08')).toEqual(['Ramadan 2027', 'March 2027'])
  expect(names('2027-03-09')).toEqual(['March 2027', null])
  expect(names('2027-04-01')).toEqual([null, null])
})

it('uses the masjid\'s midnight in winter and summer', () => {
  expect(mosqueToday(new Date('2027-01-31T23:59:59Z'))).toBe('2027-01-31')
  expect(mosqueToday(new Date('2027-02-01T00:00:00Z'))).toBe('2027-02-01')
  expect(mosqueToday(new Date('2027-06-30T22:59:59Z'))).toBe('2027-06-30')
  expect(mosqueToday(new Date('2027-06-30T23:00:00Z'))).toBe('2027-07-01')
})

it('reads the days of older uploads from their label, then their file name', () => {
  expect(periodOf({ label: 'December 2026 Timetable' })).toEqual(monthPeriod(2026, 12))
  expect(periodOf({ label: 'New one', originalName: 'R-2027.jpg' })).toEqual(ramadan)
  expect(periodOf({ label: 'New one', originalName: 'image.jpg' })).toBeNull()
  expect(periodOf({ ...ramadan, startDate: '2027-02-09', label: 'January 2027' })).toEqual({ ...ramadan, startDate: '2027-02-09' })
})
