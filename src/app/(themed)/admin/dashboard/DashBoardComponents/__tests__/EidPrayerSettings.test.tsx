import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DEFAULT_EID_PRAYER } from '@/lib/eidPrayer'
import { saveEidPrayer } from '@/lib/firebase/eidPrayerSettings'
import EidPrayerSettings from '../EidPrayerSettings'

jest.mock('@/lib/firebase/eidPrayerSettings', () => ({
  subscribeEidPrayer: jest.fn(onChange => { onChange(jest.requireActual('@/lib/eidPrayer').DEFAULT_EID_PRAYER); return jest.fn() }),
  saveEidPrayer: jest.fn().mockResolvedValue(undefined),
}))

beforeEach(() => jest.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z') }))
afterEach(() => jest.useRealTimers())

it('asks for the day, says when it will show, and saves', async () => {
  const onSuccess = jest.fn()
  render(<EidPrayerSettings onSuccess={onSuccess} onError={jest.fn()} />)
  expect(screen.getByText('Nothing is shown.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('switch', { name: 'Announce the Eid prayer' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Choose the day')
  expect(screen.getByRole('button', { name: 'Save Eid prayer' })).toBeDisabled()

  fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2027-05-16' } })
  expect(screen.getByText(/announced on Saturday,? 15 May and until 9:00am on Sunday,? 16 May/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save Eid prayer' }))
  await waitFor(() => expect(onSuccess).toHaveBeenCalled())
  expect(saveEidPrayer).toHaveBeenCalledWith({ ...DEFAULT_EID_PRAYER, enabled: true, date: '2027-05-16' })
})

it('says so when the day is in the past', () => {
  render(<EidPrayerSettings onSuccess={jest.fn()} onError={jest.fn()} />)
  fireEvent.click(screen.getByRole('switch', { name: 'Announce the Eid prayer' }))
  fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-05-27' } })
  expect(screen.getByText(/This Eid has passed/)).toBeInTheDocument()
})
