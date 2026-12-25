import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PrayerTimesCheck from '../PrayerTimesCheck'
import { getPrayerTimesByMonth } from '@/lib/firebase/prayerTimes'
import { upcomingDateKeys } from '@/lib/prayerTimeChecks'

jest.mock('@/lib/firebase/prayerTimes', () => ({ getPrayerTimesByMonth: jest.fn() }))
const good = {
  fajrStart: '6:30', fajrJamaat: '7:00', sunrise: '8:19', dhuhrStart: '12:11', dhuhrJamaat: '12:45',
  asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00',
}
const serve = (changes: object) => jest.mocked(getPrayerTimesByMonth).mockImplementation(async (year, month) =>
  upcomingDateKeys().filter(date => date.endsWith(`/${month}/${year}`)).map(date => ({ date, ...good, ...changes })) as never)

it('warns about gaps, opens the sync, and clears after a sync fixes them', async () => {
  serve({ asrJamaat: '' })
  const onSync = jest.fn()
  const { rerender } = render(<PrayerTimesCheck refreshKey={0} onSync={onSync} />)
  expect(await screen.findByRole('heading', { name: 'Prayer times need attention' })).toBeInTheDocument()
  expect(screen.getAllByText(/Asr jama'at is missing/)).toHaveLength(14)
  await userEvent.click(screen.getByRole('button', { name: 'Sync from spreadsheet' }))
  expect(onSync).toHaveBeenCalled()
  serve({})
  rerender(<PrayerTimesCheck refreshKey={1} onSync={onSync} />)
  expect(await screen.findByText(/complete for the next 14 days/)).toBeInTheDocument()
})

it('never reports a failed check as a gap or as complete', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.mocked(getPrayerTimesByMonth).mockRejectedValue(new Error('offline'))
  render(<PrayerTimesCheck refreshKey={0} onSync={jest.fn()} />)
  expect(await screen.findByText(/Couldn't check/)).toBeInTheDocument()
  serve({})
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.getByText(/complete/)).toBeInTheDocument())
})
