import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PrayerTimesEditor from '../page'
import { batchSavePrayerTimes, getPrayerTimesByMonth } from '@/lib/firebase/prayerTimes'

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('../../../AdminComponents/NavBar', () => ({ __esModule: true, default: () => null }))
jest.mock('@/lib/firebase/prayerTimes', () => ({ getPrayerTimesByMonth: jest.fn().mockResolvedValue([]), batchSavePrayerTimes: jest.fn() }))

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2027-01-20T12:00:00Z') })
  jest.clearAllMocks(); jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

async function editAndExit() {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
  render(<PrayerTimesEditor />)
  await waitFor(() => expect(getPrayerTimesByMonth).toHaveBeenCalledTimes(12))
  fireEvent.change(await screen.findByRole('textbox', { name: 'fajrStart for 25/01/2027' }), { target: { value: '05:30' } })
  expect(screen.getByLabelText('Year:')).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  await user.click(await screen.findByRole('button', { name: 'Save Changes & Exit' }))
  await user.click(await screen.findByRole('button', { name: 'Save anyway' }))
}

it('keeps the edited timetable open if Save and Exit fails', async () => {
  jest.mocked(batchSavePrayerTimes).mockRejectedValueOnce(new Error('Unavailable'))
  await editAndExit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to save prayer times')
  expect(mockPush).not.toHaveBeenCalled()
  expect(screen.getByRole('textbox', { name: 'fajrStart for 25/01/2027' })).toHaveValue('05:30')
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
})

it('saves the edited value before returning to the dashboard', async () => {
  jest.mocked(batchSavePrayerTimes).mockResolvedValueOnce(undefined)
  await editAndExit()
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/dashboard'))
  expect(batchSavePrayerTimes).toHaveBeenCalledWith([expect.objectContaining({ times: expect.objectContaining({ fajrStart: '05:30' }) })], [])
})

const full = { date: '01/01/2027', fajrStart: '6:30', fajrJamaat: '7:00', sunrise: '8:19', dhuhrStart: '12:11', dhuhrJamaat: '12:45', asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00' }

async function openWith(...rows: object[]) {
  jest.mocked(getPrayerTimesByMonth).mockResolvedValueOnce(rows as never)
  render(<PrayerTimesEditor />)
  return screen.findByRole('textbox', { name: 'asrJamaat for 01/01/2027' })
}

it('marks a blank time and asks before saving it, then saves only when told to', async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
  const cell = await openWith(full)
  expect(cell).not.toHaveAttribute('aria-invalid')
  fireEvent.change(cell, { target: { value: '' } })
  expect(cell).toHaveAttribute('aria-invalid', 'true')
  expect(cell).toHaveAttribute('title', "Asr jama'at is missing")
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('dialog', { name: 'Check these times' })).toHaveTextContent("01/01/2027: Asr jama'at is missing")
  expect(batchSavePrayerTimes).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Go back and fix' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(batchSavePrayerTimes).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await user.click(await screen.findByRole('button', { name: 'Save anyway' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledTimes(1))
  expect(mockPush).not.toHaveBeenCalled()
})

it('saves a good edit without asking, even when an untouched date has a gap', async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
  const cell = await openWith(full, { ...full, date: '02/01/2027', maghrib: '' })
  expect(screen.getByText(/1 date has a missing or doubtful time/)).toBeInTheDocument()
  fireEvent.change(cell, { target: { value: '14:45' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledTimes(1))
})

const cell = (name: string) => screen.getByRole('textbox', { name })
const paste = (target: HTMLElement, text: string) => fireEvent.paste(target, { clipboardData: { getData: () => text } })

it('offers blank rows from today, with dates that cannot be changed', async () => {
  await openWith(full)
  expect(screen.queryByRole('textbox', { name: /^date for/ })).not.toBeInTheDocument()
  expect(screen.getByRole('rowheader', { name: '20/01/2027' })).toBeInTheDocument()
  expect(screen.queryByRole('rowheader', { name: '19/01/2027' })).not.toBeInTheDocument()
})

it('pastes a block across columns and keeps a blank cell on its own day', async () => {
  await openWith(full)
  paste(cell('asrStart for 20/01/2027'), '14:10\t14:45\r\n\t\r\n14:12\t15:00\r\n')
  expect(cell('asrStart for 20/01/2027')).toHaveValue('14:10')
  expect(cell('asrJamaat for 20/01/2027')).toHaveValue('14:45')
  expect(cell('asrStart for 21/01/2027')).toHaveValue('')
  expect(cell('asrStart for 22/01/2027')).toHaveValue('14:12')
  expect(cell('asrJamaat for 22/01/2027')).toHaveValue('15:00')
})

it('saves only the days that changed', async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
  const asr = await openWith(full, { ...full, date: '02/01/2027' })
  fireEvent.change(asr, { target: { value: '14:45' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledTimes(1))
  expect(jest.mocked(batchSavePrayerTimes).mock.calls[0]).toEqual([[expect.objectContaining({ date: '01/01/2027' })], []])
})

it('deletes selected days from the database when saved', async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
  await openWith(full, { ...full, date: '02/01/2027' })
  await user.click(screen.getByRole('checkbox', { name: 'Select 02/01/2027' }))
  await user.click(screen.getByRole('button', { name: 'Delete Selected' }))
  expect(batchSavePrayerTimes).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledWith([], ['02/01/2027']))
})
