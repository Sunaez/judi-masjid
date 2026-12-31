import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AddMessage from '../AddMessage'

const mockSet = jest.fn()
const mockCommit = jest.fn().mockResolvedValue(undefined)
jest.mock('@/lib/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(() => ({})), doc: jest.fn(() => ({})), serverTimestamp: () => 'now',
  writeBatch: () => ({ set: mockSet, commit: mockCommit }),
}))

const props = { onClose: jest.fn(), setClosing: jest.fn(), onSuccess: jest.fn(), onError: jest.fn() }
beforeEach(() => jest.clearAllMocks())

it('saves the text of a custom message together with its conditions', async () => {
  const user = userEvent.setup()
  render(<AddMessage {...props} />)
  await user.click(screen.getByRole('radio', { name: 'Other' }))
  fireEvent.change(screen.getByLabelText('English text'), { target: { value: 'Community iftar\nSaturday, 6pm' } })
  await user.click(screen.getByRole('button', { name: 'Save Message' }))
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalled())
  expect(mockSet.mock.calls.map(call => call[1])).toEqual([
    { sourceType: 'other', other: { arabicText: '', englishText: 'Community iftar\nSaturday, 6pm' }, createdAt: 'now' },
    { type: 'normal' },
  ])
  expect(mockCommit).toHaveBeenCalledTimes(1)
})

it('will not save an empty message or a condition that could never match', async () => {
  const user = userEvent.setup()
  render(<AddMessage {...props} />)
  await user.click(screen.getByRole('radio', { name: 'Other' }))
  await user.click(screen.getByRole('button', { name: 'Save Message' }))
  await waitFor(() => expect(props.onError).toHaveBeenLastCalledWith('Add the message text first.'))
  fireEvent.change(screen.getByLabelText('English text'), { target: { value: 'Hello' } })
  await user.selectOptions(screen.getByRole('combobox'), 'day')
  await user.click(screen.getByRole('button', { name: 'Save Message' }))
  await waitFor(() => expect(props.onError).toHaveBeenLastCalledWith('Choose at least one day.'))
  expect(mockSet).not.toHaveBeenCalled()
})

it('records the last verse when a passage is filled in', async () => {
  global.fetch = jest.fn(async () => ({ json: async () => ({ data: [{ text: 'ar' }, { text: 'en' }] }) })) as unknown as typeof fetch
  const user = userEvent.setup()
  render(<AddMessage {...props} />)
  await user.selectOptions(screen.getAllByRole('combobox')[0], '1')
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2' } })
  await user.click(screen.getByRole('button', { name: '3' }))
  await user.click(screen.getByRole('button', { name: 'AutoFill' }))
  await waitFor(() => expect(screen.getByPlaceholderText('Enter English translation here')).toHaveValue('en.\nen.\nen.'))
  await user.click(screen.getByRole('button', { name: 'Save Message' }))
  await waitFor(() => expect(mockSet).toHaveBeenCalled())
  expect(mockSet.mock.calls[0][1].quran).toMatchObject({ surah: '1', startAyah: 2, endAyah: 4 })
})
