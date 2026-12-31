import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deleteMessage, saveMessage, setMessageEnabled, subscribeMessages, type SavedMessage } from '@/lib/firebase/messages'
import { newDraft } from '@/lib/messageDraft'
import MessagesPage from '../page'
import MessageForm from '../MessageForm'

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('../../../AdminComponents/NavBar', () => ({ __esModule: true, default: () => null }))
jest.mock('@/app/hooks/useWeather', () => ({ useWeather: () => ({ weather: { condition: 'Rain' } }) }))
jest.mock('@/lib/firebase/prayerTimes', () => ({ getPrayerTimesByDate: jest.fn(async () => null), getTodayDateString: () => '29/01/2027' }))
jest.mock('@/lib/firebase/messages', () => ({ subscribeMessages: jest.fn(), saveMessage: jest.fn(async () => 'id'), setMessageEnabled: jest.fn(async () => {}), deleteMessage: jest.fn() }))

const announcement = (id: string, englishText: string, extra: Partial<SavedMessage> = {}): SavedMessage => ({ id, sourceType: 'other', other: { arabicText: '', englishText }, conditions: [], ...extra })
const messages = [
  announcement('a', 'Community iftar'),
  announcement('b', 'Old notice', { endDate: '2020-01-01' }),
  announcement('c', 'Resting', { enabled: false }),
  announcement('d', 'Snow warning', { conditions: [{ type: 'weather', entries: [{ weather: 'Snow' }] }] }),
  { id: 'e', sourceType: 'quran', quran: { surah: '18', startAyah: 10, endAyah: '', arabicText: '', englishText: 'When the youths' }, conditions: [{ type: 'weather', entries: [{ weather: 'Rain' }] }] } as SavedMessage,
]

beforeAll(() => { global.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver })
beforeEach(() => {
  jest.clearAllMocks()
  localStorage.clear()
  jest.mocked(subscribeMessages).mockImplementation(onChange => { onChange(messages); return jest.fn() })
})
const rows = () => within(screen.getByRole('main')).queryAllByRole('listitem').map(row => within(row).getByRole('link').textContent)

describe('the list', () => {
  it('sorts messages into showing now, scheduled and off, and finds them by surah name', async () => {
    const user = userEvent.setup()
    render(<MessagesPage />)
    expect(rows()).toHaveLength(5)
    await user.click(screen.getByRole('button', { name: /^Showing now/ }))
    // Its rain rule matches, so the ones without a rule wait.
    expect(rows()).toEqual(['Qur’anAl-Kahf 18:10When the youths'])
    expect(screen.getByText(/the 1 without one is paused/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Scheduled/ }))
    expect(rows()).toEqual(['AnnouncementCommunity iftar', 'AnnouncementSnow warning'])
    expect(screen.getByText('Paused for now')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Off/ }))
    expect(rows()).toHaveLength(2)
    expect(screen.getByText('Ended')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^All/ }))
    await user.type(screen.getByRole('searchbox'), 'al kahf')
    expect(rows()).toHaveLength(1)
  })

  it('switches a message off, and says so if that fails', async () => {
    const user = userEvent.setup()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    render(<MessagesPage />)
    await user.click(screen.getByRole('switch', { name: 'Show Community iftar' }))
    expect(setMessageEnabled).toHaveBeenCalledWith('a', false)
    jest.mocked(setMessageEnabled).mockRejectedValueOnce(new Error('No connection'))
    await user.click(screen.getByRole('switch', { name: 'Show Resting' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection')
  })

  it('deletes with an undo', async () => {
    const user = userEvent.setup()
    const restore = jest.fn(async () => {})
    jest.mocked(deleteMessage).mockResolvedValue(restore)
    render(<MessagesPage />)
    await user.click(screen.getByRole('button', { name: 'More for Community iftar' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    expect(deleteMessage).toHaveBeenCalledWith('a')
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(restore).toHaveBeenCalled()
    expect(await screen.findByText('The message is back')).toBeInTheDocument()
  })
})

describe('the form', () => {
  const open = () => render(<MessageForm id={null} draftKey="new" initial={newDraft()} />)
  const save = () => screen.getAllByRole('button', { name: 'Save' })[0]

  it('saves an announcement with its rules and dates in one go', async () => {
    const user = userEvent.setup()
    open()
    await user.click(save())
    expect(screen.getByRole('alert')).toHaveTextContent('Write the announcement.')
    fireEvent.change(screen.getByLabelText('Announcement'), { target: { value: 'Iftar\nSaturday' } })
    await user.click(screen.getByRole('button', { name: 'Certain days' }))
    await user.click(screen.getByRole('button', { name: 'Fri' }))
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2999-02-13' } })
    expect(screen.getByText('Shows on Fridays, until 13 Feb 2999')).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/dashboard/messages?saved=1'))
    expect(jest.mocked(saveMessage).mock.calls[0]).toEqual([null, expect.objectContaining({
      sourceType: 'other', other: { arabicText: '', englishText: 'Iftar\nSaturday' }, conditions: [{ type: 'day', entries: ['Friday'] }], enabled: true, endDate: '2999-02-13',
    })])
    expect(localStorage.getItem('message-drafts')).toBe('{}')
  })

  it('keeps unsaved work when the page is left, and can discard it', async () => {
    const user = userEvent.setup()
    const first = open()
    fireEvent.change(screen.getByLabelText('Announcement'), { target: { value: 'Half written' } })
    first.unmount()
    open()
    expect(screen.getByLabelText('Announcement')).toHaveValue('Half written')
    await user.click(screen.getByRole('button', { name: 'Discard them' }))
    expect(screen.getByLabelText('Announcement')).toHaveValue('')
  })

  it('stays open with the work kept when saving fails', async () => {
    const user = userEvent.setup()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.mocked(saveMessage).mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'not-found' }))
    open()
    fireEvent.change(screen.getByLabelText('Announcement'), { target: { value: 'Hello' } })
    await user.click(save())
    expect(await screen.findByText(/deleted while you were editing/)).toBeInTheDocument()
    expect(mockPush).not.toHaveBeenCalled()
    expect(localStorage.getItem('message-drafts')).toContain('Hello')
  })

  it('fills in a passage, and never leaves text under the wrong reference', async () => {
    const user = userEvent.setup()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    global.fetch = jest.fn(async (url: string) => (url.includes(':3/') ? { ok: false, status: 500 } : { ok: true, json: async () => ({ data: [{ text: 'آية' }, { text: 'A verse' }] }) })) as unknown as typeof fetch
    AbortSignal.timeout ??= () => new AbortController().signal
    open()
    await user.click(screen.getByRole('button', { name: 'Qur’an' }))
    await user.selectOptions(screen.getByLabelText('Surah'), '1')
    fireEvent.change(screen.getByLabelText('Ayah'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('To (optional)'), { target: { value: '2' } })
    await waitFor(() => expect(screen.getByLabelText('English')).toHaveValue('A verse.\nA verse.'), { timeout: 2000 })
    expect(fetch).toHaveBeenCalledTimes(2)
    fireEvent.change(screen.getByLabelText('To (optional)'), { target: { value: '3' } })
    expect(await screen.findByText(/could not be loaded/, undefined, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.getByLabelText('English')).toHaveValue('')
    await act(async () => {})
  })
})
