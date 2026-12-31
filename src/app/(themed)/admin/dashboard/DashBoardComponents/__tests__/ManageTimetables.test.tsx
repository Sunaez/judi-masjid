import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ManageTimetables from '../ManageTimetables'
import { getTimetables, updateTimetable, uploadTimetable } from '@/lib/firebase/timetableStorage'

jest.mock('@/lib/firebase/timetableStorage', () => ({
  getTimetables: jest.fn(), uploadTimetable: jest.fn(), updateTimetable: jest.fn(),
  archiveTimetable: jest.fn(), restoreTimetable: jest.fn(), deleteTimetable: jest.fn(),
  validateFile: () => null, formatFileSize: () => '200 KB', timetableSrc: () => '/image.jpg',
}))

const december = { id: 'dec', label: 'December 2026 Timetable', originalName: 'dec.jpg', size: 1, archived: false }
const props = { onSuccess: jest.fn(), onError: jest.fn() }

async function open(now: string, ...timetables: object[]) {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(now) })
  jest.mocked(getTimetables).mockResolvedValue(timetables as never)
  render(<ManageTimetables {...props} />)
  await screen.findByText('Schedule')
  return userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
}
const choose = (name: string) => fireEvent.change(screen.getByLabelText('Timetable image'), { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } })

beforeEach(() => {
  jest.clearAllMocks()
  URL.createObjectURL = jest.fn(() => 'blob:x')
  URL.revokeObjectURL = jest.fn()
})
afterEach(() => jest.useRealTimers())

it('fills in next month late in the month, and uploads for those days', async () => {
  const user = await open('2026-12-31T12:00:00Z', december)
  choose('IMG_1.jpg')
  expect(screen.getByRole('button', { name: 'January 2027' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByLabelText('Name shown to visitors')).toHaveValue('January 2027 timetable')
  expect(screen.getByRole('status')).toHaveTextContent('Shows by itself from midnight on 1 January 2027')
  await user.click(screen.getByRole('button', { name: 'Upload' }))
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalled())
  expect(uploadTimetable).toHaveBeenCalledWith(expect.any(File), 'January 2027 timetable', { kind: 'month', startDate: '2027-01-01', endDate: '2027-01-31' }, [december], expect.any(Function))
})

it('moves on at midnight when the page is left open', async () => {
  await open('2027-01-15T23:59:30Z')
  expect(screen.getByLabelText(/What will visitors see on/)).toHaveValue('2027-01-15')
  await act(async () => { await jest.advanceTimersByTimeAsync(31_000) })
  expect(screen.getByLabelText(/What will visitors see on/)).toHaveValue('2027-01-16')
  // From the 16th, a file whose name says nothing is for next month.
  choose('IMG_1.jpg')
  expect(screen.getByRole('button', { name: 'February 2027' })).toHaveAttribute('aria-pressed', 'true')
})

it('notices the new day when the page comes back into view', async () => {
  await open('2027-01-15T12:00:00Z')
  jest.setSystemTime(new Date('2027-01-16T08:00:00Z'))
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  choose('IMG_1.jpg')
  expect(screen.getByRole('button', { name: 'February 2027' })).toHaveAttribute('aria-pressed', 'true')
})

it('uses the days of the "Add" button pressed, not the date', async () => {
  const user = await open('2026-12-31T12:00:00Z', december)
  await user.click(screen.getByRole('button', { name: 'Add Ramadan 2027' }))
  choose('IMG_1.jpg')
  expect(screen.getByLabelText('First day')).toHaveValue('2027-02-08')
  expect(screen.getByLabelText('Last day')).toHaveValue('2027-03-08')
  // Moving a day for the moon sighting keeps it a Ramadan timetable.
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2027-02-09' } })
  await user.click(screen.getByRole('button', { name: 'Upload' }))
  await waitFor(() => expect(uploadTimetable).toHaveBeenCalled())
  expect(jest.mocked(uploadTimetable).mock.calls[0][2]).toEqual({ kind: 'ramadan', startDate: '2027-02-09', endDate: '2027-03-08' })
})

it('keeps a typed name when the month changes, and refuses days in the wrong order', async () => {
  const user = await open('2027-01-04T12:00:00Z')
  choose('IMG_1.jpg')
  const name = screen.getByLabelText('Name shown to visitors')
  expect(name).toHaveValue('January 2027 timetable')
  fireEvent.change(name, { target: { value: 'Winter times' } })
  await user.click(screen.getByRole('button', { name: 'February 2027' }))
  expect(name).toHaveValue('Winter times')
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2027-01-01' } })
  expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled()
})

it('shows what is live, what replaces it, and what visitors will see on a day', async () => {
  await open('2026-12-31T12:00:00Z', december, { ...december, id: 'x', label: 'New one', originalName: 'x.jpg' })
  expect(within(screen.getByText('December 2026 Timetable', { selector: '.admin-timetable-info strong' }).closest('li')!).getByText('Live now')).toBeInTheDocument()
  expect(within(screen.getByText('New one').closest('li')!).getByText('Not shown: needs dates')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('What will visitors see on'), { target: { value: '2027-01-01' } })
  expect(screen.getByText('No uploaded timetable for that day.')).toBeInTheDocument()
  choose('Dec 2026.jpg')
  expect(screen.getByRole('status')).toHaveTextContent('It replaces "December 2026 Timetable"')
})

it('gives dates to an older upload', async () => {
  const user = await open('2027-01-04T12:00:00Z', { ...december, id: 'x', label: 'New one', originalName: 'x.jpg' })
  await user.click(screen.getByRole('button', { name: 'Set dates' }))
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateTimetable).toHaveBeenCalledWith('x', 'New one', expect.objectContaining({ startDate: '2027-01-01', endDate: '2027-01-31' })))
})
