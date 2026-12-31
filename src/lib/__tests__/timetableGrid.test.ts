import { blankDates, nextDateKey, parseClipboard, planPaste } from '../timetableGrid'

const dates = ['01/02/2027', '02/02/2027', '03/02/2027']

it('keeps blank cells and ignores only the final line break', () => {
  expect(parseClipboard('6:01\t6:31\r\n\t\r\n6:03\t6:33\r\n')).toEqual([['6:01', '6:31'], ['', ''], ['6:03', '6:33']])
  expect(parseClipboard('6:01\n\n')).toEqual([['6:01'], ['']])
})

it('pastes a block from the chosen cell and counts what does not fit', () => {
  expect(planPaste('18:00\t18:30\t19:00\n18:01\t18:31\t19:01', dates, 2, 'ishaStart')).toEqual({
    edits: [{ row: 2, key: 'ishaStart', value: '18:00' }, { row: 2, key: 'ishaJamaat', value: '18:30' }],
    skipped: 4,
  })
})

it('matches rows by date when the block has a date column, whichever cell was chosen', () => {
  const plan = planPaste('Date\tFajr\tFajr-Jamaat\n3/2/2027\t6:00\t6:30\n01/02/2027\t6:03\t6:30\n09/02/2027\t5:50\t6:15', dates, 1, 'maghrib')
  expect(plan.edits).toEqual([
    { row: 2, key: 'fajrStart', value: '6:00' }, { row: 2, key: 'fajrJamaat', value: '6:30' },
    { row: 0, key: 'fajrStart', value: '6:03' }, { row: 0, key: 'fajrJamaat', value: '6:30' },
  ])
  expect(plan.skipped).toBe(2)
})

it('offers the missing days from today to 31 days after the last saved one, within the year', () => {
  expect(blankDates(2027, [], '31/12/2026')).toHaveLength(31)
  expect(blankDates(2027, [], '31/12/2026')[0]).toBe('01/01/2027')
  expect(blankDates(2026, ['31/12/2026'], '31/12/2026')).toEqual([])
  expect(blankDates(2026, ['30/12/2026'], '10/12/2026').at(-1)).toBe('31/12/2026')
  expect(blankDates(2025, [], '31/12/2026')).toEqual([])
  // Across the March and October clock changes no day is skipped or repeated.
  expect(blankDates(2027, ['20/03/2027'], '20/03/2027', 12)).toEqual(['21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31'].map(day => `${day}/03/2027`).concat('01/04/2027'))
  expect(nextDateKey('31/12/2026')).toBe('01/01/2027')
})
