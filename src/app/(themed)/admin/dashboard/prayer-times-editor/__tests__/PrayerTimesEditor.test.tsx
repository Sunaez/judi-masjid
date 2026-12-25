import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PrayerTimesEditor from '../page'
import { batchSavePrayerTimes, getPrayerTimesByMonth } from '@/lib/firebase/prayerTimes'

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('../../../AdminComponents/NavBar', () => ({ __esModule: true, default: () => null }))
jest.mock('@/lib/firebase/prayerTimes', () => ({ getPrayerTimesByMonth: jest.fn().mockResolvedValue([]), batchSavePrayerTimes: jest.fn() }))

beforeEach(() => { jest.clearAllMocks(); jest.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => jest.restoreAllMocks())

async function editAndExit() {
  const user = userEvent.setup()
  render(<PrayerTimesEditor />)
  await waitFor(() => expect(getPrayerTimesByMonth).toHaveBeenCalledTimes(12))
  await user.click(screen.getByRole('button', { name: '+ Add Row' }))
  fireEvent.change(screen.getByRole('textbox', { name: /^fajrStart for/ }), { target: { value: '05:30' } })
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
  expect(screen.getByRole('textbox', { name: /^fajrStart for/ })).toHaveValue('05:30')
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
})

it('saves the edited value before returning to the dashboard', async () => {
  jest.mocked(batchSavePrayerTimes).mockResolvedValueOnce(undefined)
  await editAndExit()
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/dashboard'))
  expect(batchSavePrayerTimes).toHaveBeenCalledWith([expect.objectContaining({ times: expect.objectContaining({ fajrStart: '05:30' }) })])
})

const full = { date: '01/01/2027', fajrStart: '6:30', fajrJamaat: '7:00', sunrise: '8:19', dhuhrStart: '12:11', dhuhrJamaat: '12:45', asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00' }

async function openWith(...rows: object[]) {
  jest.mocked(getPrayerTimesByMonth).mockResolvedValueOnce(rows as never)
  render(<PrayerTimesEditor />)
  return screen.findByRole('textbox', { name: 'asrJamaat for 01/01/2027' })
}

it('marks a blank time and asks before saving it, then saves only when told to', async () => {
  const user = userEvent.setup()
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
  const user = userEvent.setup()
  const cell = await openWith(full, { ...full, date: '02/01/2027', maghrib: '' })
  expect(screen.getByText(/1 date has a missing or doubtful time/)).toBeInTheDocument()
  fireEvent.change(cell, { target: { value: '14:45' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(batchSavePrayerTimes).toHaveBeenCalledTimes(1))
})

it('will not save a date that does not exist', async () => {
  const user = userEvent.setup()
  await openWith(full)
  fireEvent.change(screen.getByRole('textbox', { name: 'date for 01/01/2027' }), { target: { value: '31/02/2027' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('"31/02/2027" is not a date')
  expect(batchSavePrayerTimes).not.toHaveBeenCalled()
})
