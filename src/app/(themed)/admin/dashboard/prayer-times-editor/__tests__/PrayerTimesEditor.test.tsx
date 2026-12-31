import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PrayerTimesEditor from '../page'
import { batchSavePrayerTimes, getPrayerTimesByMonth } from '@/lib/firebase/prayerTimes'

jest.mock('@/lib/firebase/prayerTimes', () => ({ getPrayerTimesByMonth: jest.fn(), batchSavePrayerTimes: jest.fn() }))

const full = { fajrStart: '06:30', fajrJamaat: '7:00', sunrise: '8:19', dhuhrStart: '12:11', dhuhrJamaat: '12:45', asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00' }
let stored: Record<string, object[]>
let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2027-01-10T12:00:00Z') })
  jest.clearAllMocks()
  localStorage.clear()
  stored = { '2027-01': [{ ...full, date: '01/01/2027' }, { ...full, date: '02/01/2027' }], '2026-12': [{ ...full, date: '31/12/2026' }] }
  jest.mocked(getPrayerTimesByMonth).mockImplementation(async (year, month) => (stored[`${year}-${month}`] ?? []) as never)
  jest.mocked(batchSavePrayerTimes).mockResolvedValue(undefined)
  jest.spyOn(console, 'error').mockImplementation(() => {})
  user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
})
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

const grid = () => screen.findByRole('table', { name: 'Prayer times' })
/** The text of a cell: day of the month, then column (0 = Fajr begins … 9 = Isha jama'at). */
const cell = (day: number, col: number) => {
  const td = document.querySelector(`[data-cell="${day - 1}-${col}"]`)!
  return td.querySelector('input')?.value ?? td.textContent
}
const click = (day: number, col: number, init = {}) => fireEvent.mouseDown(document.querySelector(`[data-cell="${day - 1}-${col}"]`)!, { button: 0, ...init })
const active = () => (document.activeElement as HTMLInputElement).getAttribute('aria-label')
const paste = (text: string) => fireEvent.paste(document.activeElement!, { clipboardData: { getData: () => text } })
const open = async () => { render(<PrayerTimesEditor />); await grid() }
const saveButton = () => screen.getByRole('button', { name: /^Save \(|^Saved|^Saving/ })

it('opens this month early in the month and next month later on, with every day ready', async () => {
  await open()
  expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument()
  expect(screen.getAllByRole('rowheader')).toHaveLength(31)
  expect(screen.getByRole('rowheader', { name: 'Sunday 10 January, today' })).toBeInTheDocument()
  // Ready at the first empty time.
  expect(screen.getByRole('textbox')).toHaveAccessibleName('Fajr start, Sunday 3 January')
})

it('marks the month tabs: complete, days to fill in, or empty', async () => {
  stored['2027-02'] = Array.from({ length: 28 }, (_, i) => ({ ...full, date: `${String(i + 1).padStart(2, '0')}/02/2027` }))
  stored['2027-03'] = [{ ...full, date: '01/03/2027' }]
  await open()
  expect(await screen.findByRole('button', { name: 'February 2027, complete' })).toHaveTextContent('Feb✓')
  expect(screen.getByRole('button', { name: 'March 2027, 30 days to fill in' })).toHaveTextContent('Mar30')
  expect(screen.getByRole('button', { name: 'April 2027, empty' })).toHaveTextContent('Apr–')
  // Last year is over: its gaps are not counted.
  await user.click(screen.getByRole('button', { name: 'Go to 2026' }))
  await user.click(await screen.findByRole('button', { name: 'December 2026' }))
  expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'December 2026' })).toHaveTextContent(/^Dec$/)
})

it('opens on today from the Today page, even late in the month', async () => {
  jest.setSystemTime(new Date('2027-01-20T12:00:00Z'))
  window.history.replaceState(null, '', '/admin/dashboard/prayer-times-editor?today')
  await open()
  expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument()
  expect(screen.getByRole('textbox')).toHaveAccessibleName('Fajr start, Wednesday 20 January')
  window.history.replaceState(null, '', '/')
})

it('moves the "today" mark on at midnight without leaving the month', async () => {
  jest.setSystemTime(new Date('2027-01-15T23:59:30Z'))
  await open()
  expect(screen.getByRole('rowheader', { name: 'Friday 15 January, today' })).toBeInTheDocument()
  await act(async () => { await jest.advanceTimersByTimeAsync(31_000) })
  expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument()
  expect(screen.getByRole('rowheader', { name: 'Saturday 16 January, today' })).toBeInTheDocument()
})

it('opens next month from the 16th', async () => {
  jest.setSystemTime(new Date('2027-01-16T12:00:00Z'))
  await open()
  expect(screen.getByRole('heading', { name: 'February 2027' })).toBeInTheDocument()
  expect(screen.getAllByRole('rowheader')).toHaveLength(28)
  expect(screen.getByText('Ram 1')).toBeInTheDocument()
})

it('types like a spreadsheet: quick times, Tab, then Enter back to the start of the next row', async () => {
  await open()
  click(3, 7)
  await user.keyboard('604{Tab}735{Tab}8{Enter}')
  expect([cell(3, 7), cell(3, 8), cell(3, 9)]).toEqual(['18:04', '19:35', '20:00'])
  expect(active()).toBe('Maghrib, Monday 4 January')
  await user.keyboard('{Shift>}{Enter}{/Shift}{ArrowRight}{ArrowDown}')
  expect(active()).toBe('Isha start, Monday 4 January')
  // Tab carries on to the next day.
  click(4, 9)
  await user.keyboard('{Tab}')
  expect(active()).toBe('Fajr start, Tuesday 5 January')
})

it('replaces on typing, cancels with Escape, and edits in place with F2', async () => {
  await open()
  click(1, 6)
  await user.keyboard('3{Escape}')
  expect(cell(1, 6)).toBe('14:30')
  await user.keyboard('{F2}{Backspace}{Backspace}45{Enter}')
  expect(cell(1, 6)).toBe('14:45')
  expect(active()).toBe("Asr jama'at, Saturday 2 January")
  // The same time typed again is not a change.
  click(2, 0)
  await user.keyboard('630{Enter}')
  expect(saveButton()).toHaveTextContent('Save (1 day)')
})

it('selects, clears, fills and undoes blocks', async () => {
  await open()
  click(1, 4)
  click(5, 4, { shiftKey: true })
  await user.keyboard('{Control>}d{/Control}')
  expect([3, 4, 5].map(day => cell(day, 4))).toEqual(['12:45', '12:45', '12:45'])
  await user.keyboard('{Control>}z{/Control}')
  expect(cell(4, 4)).toBe('')
  await user.keyboard('{Control>}y{/Control}')
  expect(cell(4, 4)).toBe('12:45')
  click(3, 6)
  await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}245{Control>}{Enter}{/Control}')
  expect([3, 4, 5].map(day => cell(day, 6))).toEqual(['14:45', '14:45', '14:45'])
  await user.keyboard('{Delete}')
  expect([3, 4, 5].map(day => cell(day, 6))).toEqual(['', '', ''])
  // Ctrl+D on one cell copies the one above.
  click(3, 7)
  await user.keyboard('{Control>}d{/Control}')
  expect(cell(3, 7)).toBe('16:03')
})

it('fills down by dragging the corner', async () => {
  await open()
  click(2, 9)
  fireEvent.mouseUp(window)
  fireEvent.mouseDown(document.querySelector('.times-grid-handle')!, { button: 0 })
  fireEvent.mouseEnter(document.querySelector('[data-cell="4-9"]')!, { buttons: 1 })
  fireEvent.mouseUp(window)
  expect([3, 4, 5, 6].map(day => cell(day, 9))).toEqual(['18:00', '18:00', '18:00', ''])
})

it('copies and pastes blocks, keeping blank cells on their own day', async () => {
  await open()
  click(3, 5)
  paste('2:10\t2:45\r\n\t\r\n14:12\t15:00\r\n')
  expect([cell(3, 5), cell(3, 6), cell(4, 5), cell(5, 5), cell(5, 6)]).toEqual(['14:10', '14:45', '', '14:12', '15:00'])
  const setData = jest.fn()
  fireEvent.copy(document.activeElement!, { clipboardData: { setData } })
  expect(setData).toHaveBeenCalledWith('text/plain', '14:10\t14:45\n\t\n14:12\t15:00')
  click(31, 9)
  paste('8:00\t9:00')
  expect(screen.getByRole('alert')).toHaveTextContent('Pasted 1 time. 1 did not fit')
})

it('lets keyboard users leave the grid with Escape then Tab', async () => {
  await open()
  click(1, 0)
  await user.keyboard('{Escape}{Tab}')
  expect(await grid()).not.toContainElement(document.activeElement as HTMLElement)
})

it('saves only the days that changed, and keeps unsaved work in another month', async () => {
  await open()
  click(1, 6)
  await user.keyboard('245')
  await user.click(screen.getByRole('button', { name: /^February 2027/ }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'February 2027' })).toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'January 2027, 22 days to fill in, unsaved changes' })).toBeInTheDocument()
  await user.keyboard('{Control>}s{/Control}')
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledWith([{ date: '01/01/2027', times: { ...full, asrJamaat: '14:45' } }], []))
  await waitFor(() => expect(saveButton()).toHaveTextContent('Saved'))
  expect(saveButton()).toBeDisabled()
  expect(localStorage.getItem('prayer-times-draft')).toBeNull()
})

it('asks before saving missing or doubtful times', async () => {
  await open()
  click(2, 5)
  await user.keyboard('4:47{Enter}')
  expect(document.querySelector('[data-cell="1-5"]')).toHaveAttribute('data-problem')
  click(1, 6)
  await user.keyboard('{Delete}')
  await user.click(saveButton())
  const dialog = await screen.findByRole('dialog', { name: 'Check these times' })
  expect(dialog).toHaveTextContent("Fri 1 January: Asr jama'at is missing")
  expect(dialog).toHaveTextContent('Sat 2 January: Asr jama\'at (14:30) is before Asr start (16:47)')
  expect(dialog).toHaveTextContent('Asr start jumps from 13:47 on 01/01 to 16:47')
  await user.click(screen.getByRole('button', { name: 'Go back and fix' }))
  expect(batchSavePrayerTimes).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await user.click(saveButton())
  await user.click(await screen.findByRole('button', { name: 'Save anyway' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledTimes(1))
})

it('removes a day when all its times are cleared, after a warning', async () => {
  await open()
  click(2, 0)
  click(2, 9, { shiftKey: true })
  await user.keyboard('{Delete}')
  await user.click(saveButton())
  expect(await screen.findByRole('dialog')).toHaveTextContent('every time is blank, so this day will be removed')
  await user.click(screen.getByRole('button', { name: 'Save anyway' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledWith([], ['02/01/2027']))
})

it('keeps the times when saving fails, and after the page is closed', async () => {
  jest.mocked(batchSavePrayerTimes).mockRejectedValueOnce(new Error('offline'))
  const view = render(<PrayerTimesEditor />)
  await grid()
  click(1, 6)
  await user.keyboard('245{Enter}')
  await user.click(saveButton())
  expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved. They are kept here')
  expect(cell(1, 6)).toBe('14:45')
  view.unmount()
  await open()
  expect(cell(1, 6)).toBe('14:45')
  expect(screen.getByText(/1 day you had not saved is back/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Discard' }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard' }))
  expect(cell(1, 6)).toBe('14:30')
})

it("keeps someone else's changes to other times, and asks when the same time was changed", async () => {
  await open()
  click(1, 6)
  await user.keyboard('245{Enter}')
  stored['2027-01'] = [{ ...full, date: '01/01/2027', ishaJamaat: '19:00' }]
  await user.click(saveButton())
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledWith([{ date: '01/01/2027', times: { ...full, asrJamaat: '14:45', ishaJamaat: '19:00' } }], []))

  click(1, 6)
  await user.keyboard('250{Enter}')
  stored['2027-01'] = [{ ...full, date: '01/01/2027', asrJamaat: '15:00' }]
  await user.click(saveButton())
  expect(await screen.findByRole('dialog', { name: 'Someone else changed these times' })).toHaveTextContent("1 January, Asr jama'at: yours 14:50, theirs 15:00")
  expect(batchSavePrayerTimes).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Use mine' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenLastCalledWith([{ date: '01/01/2027', times: { ...full, asrJamaat: '14:50' } }], []))
})

it("fills jama'at times from last month's, with a change part-way", async () => {
  await open()
  await user.click(screen.getByRole('button', { name: /^February 2027/ }))
  await waitFor(() => expect(screen.getAllByRole('rowheader')).toHaveLength(28))
  await user.click(screen.getByRole('button', { name: "Fill jama'at" }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByLabelText("Isha jama'at time")).toHaveValue('18:00')
  await user.click(dialog.getAllByRole('button', { name: 'Changes during the month' })[3])
  await user.type(dialog.getByLabelText("Isha jama'at time 2"), '7')
  await user.selectOptions(dialog.getByLabelText('How to fill Dhuhr'), 'after')
  await user.click(dialog.getByRole('button', { name: 'Fill the month' }))
  expect([cell(1, 9), cell(15, 9), cell(16, 9), cell(28, 9), cell(1, 1), cell(28, 6)]).toEqual(['18:00', '18:00', '19:00', '19:00', '7:00', '14:30'])
  // Dhuhr has no start times yet.
  expect(cell(1, 4)).toBe('')
  expect(screen.getByRole('alert')).toHaveTextContent('28 days had no start time')
})

it('brings in chosen months from the sheet without saving them', async () => {
  const row = Object.values(full).join(',')
  global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => ['Date', `01/12/2026,${row}`, `01/01/2027,${row}`, `02/01/2027,${row.replace('14:30', '14:45')}`, `01/02/2027,${row}`, `31/02/2027,${row}`].join('\n') })
  await open()
  await user.click(screen.getByRole('button', { name: 'Google Sheet' }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(await dialog.findByRole('checkbox', { name: /January 2027 1 day with different times/ })).toBeChecked()
  expect(dialog.queryByText('December 2026')).not.toBeInTheDocument()
  expect(dialog.getByText('Row 6: "31/02/2027" is not a date (use DD/MM/YYYY)')).toBeInTheDocument()
  await user.click(dialog.getByRole('checkbox', { name: /February 2027 1 new day/ }))
  await user.click(dialog.getByRole('button', { name: 'Bring in 11 times' }))
  expect(cell(2, 6)).toBe('14:45')
  expect(saveButton()).toHaveTextContent('Save (2 days)')
  expect(batchSavePrayerTimes).not.toHaveBeenCalled()
})

it('says where the sheet stops when it has nothing for the months ahead', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => `Date\n31/01/2026,${Object.values(full).join(',')}\n01/02/2026,,,,,,,,,,` })
  await open()
  await user.click(screen.getByRole('button', { name: 'Google Sheet' }))
  expect(await screen.findByText("The spreadsheet's times stop at January 2026")).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Bring in/ })).not.toBeInTheDocument()
})

it('offers to try again when a month cannot be loaded', async () => {
  jest.mocked(getPrayerTimesByMonth).mockRejectedValueOnce(new Error('offline'))
  render(<PrayerTimesEditor />)
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await grid()
})

it('shows one day at a time on a phone', async () => {
  window.matchMedia = jest.fn(() => ({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() })) as never
  render(<PrayerTimesEditor />)
  const asr = await screen.findByRole('textbox', { name: "Asr jama'at" })
  expect(screen.getByLabelText('Day')).toHaveValue('10/01/2027')
  await user.type(asr, '245')
  await user.click(screen.getByRole('button', { name: 'Next day' }))
  expect(screen.getByLabelText('Day')).toHaveValue('11/01/2027')
  expect(saveButton()).toHaveTextContent('Save (1 day)')
  window.matchMedia = undefined as never
})
