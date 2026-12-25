import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import SyncPrayerTimes from '../SyncPrayerTimes'
import { syncFromCSV } from '@/lib/firebase/prayerTimes'

jest.mock('@/lib/firebase/prayerTimes', () => ({ syncFromCSV: jest.fn(), getTodayDateString: () => '25/12/2026' }))
beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-25T12:00:00Z')))
afterEach(() => jest.useRealTimers())

async function sync(result: object) {
  jest.mocked(syncFromCSV).mockResolvedValue({ success: 31, failed: 0, problems: [], skipped: [], lastDate: '31/12/2027', ...result })
  const props = { onClose: jest.fn(), setClosing: jest.fn(), onSuccess: jest.fn(), onError: jest.fn() }
  render(<SyncPrayerTimes {...props} />)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Start Sync/ })) })
  act(() => { jest.advanceTimersByTime(5_000) })
  return props
}

it('closes itself after a clean sync', async () => {
  const props = await sync({})
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(props.onClose).toHaveBeenCalled()
})

it('stays open, and closable, with a report of what to fix', async () => {
  const props = await sync({
    failed: 1, lastDate: '31/12/2026', skipped: ['Row 6: some columns are missing'],
    problems: [{ date: '27/12/2026', messages: ["Asr jama'at is missing"] }],
  })
  const report = screen.getByRole('alert')
  expect(report).toHaveTextContent("The spreadsheet's prayer times stop on Thursday 31 December 2026")
  expect(report).toHaveTextContent("Sunday 27 December 2026: Asr jama'at is missing")
  expect(report).toHaveTextContent('Row 6: some columns are missing. This row was not saved.')
  expect(props.onClose).not.toHaveBeenCalled()
  expect(props.setClosing).toHaveBeenLastCalledWith(false)
  expect(props.onSuccess).toHaveBeenCalled()
})
