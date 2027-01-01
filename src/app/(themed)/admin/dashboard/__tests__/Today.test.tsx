import React from 'react'
import { act, render, screen, within } from '@testing-library/react'
import TodayPage from '../page'
import AdminShell from '../../AdminComponents/AdminShell'
import { getPrayerTimesByDate } from '@/lib/firebase/prayerTimes'
import { subscribeMessages } from '@/lib/firebase/messages'
import { subscribeSlideshowSettings } from '@/lib/firebase/slideshowSettings'
import { getTimetables } from '@/lib/firebase/timetableStorage'

let mockPath = '/admin/dashboard'
jest.mock('next/navigation', () => ({ usePathname: () => mockPath, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }) }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: jest.fn() }) }))
jest.mock('@/lib/firebase', () => ({ auth: {}, db: {} }))
jest.mock('firebase/auth', () => ({ onIdTokenChanged: () => jest.fn(), signOut: jest.fn() }))
jest.mock('firebase/firestore', () => ({ ...jest.requireActual('firebase/firestore'), doc: jest.fn(), onSnapshot: jest.fn(() => jest.fn()) }))
jest.mock('@/app/hooks/useWeather', () => ({ useWeather: () => ({ weather: null }) }))
jest.mock('@/app/hooks/useJumuahTimes', () => ({ useJumuahTimes: () => ({ winter: '12:45', summer: '13:30' }) }))
jest.mock('@/lib/firebase/prayerTimes', () => ({ getPrayerTimesByDate: jest.fn() }))
jest.mock('@/lib/firebase/messages', () => ({ subscribeMessages: jest.fn() }))
jest.mock('@/lib/firebase/slideshowSettings', () => ({ ...jest.requireActual('@/lib/firebase/slideshowSettings'), subscribeSlideshowSettings: jest.fn() }))
jest.mock('@/lib/firebase/timetableStorage', () => ({ getTimetables: jest.fn(), timetableSrc: () => '/image.jpg' }))

const times = { fajrStart: '06:30', fajrJamaat: '07:00', sunrise: '08:19', dhuhrStart: '12:11', dhuhrJamaat: '13:00', asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00' }
const say = (id: string, englishText: string, conditions: object[] = []) => ({ id, sourceType: 'other', other: { arabicText: '', englishText }, conditions })
const january = { id: 'jan', label: 'January 2027 timetable', archived: false, kind: 'month', startDate: '2027-01-01', endDate: '2027-01-31' }
const february = { id: 'feb', label: 'February 2027 timetable', archived: false, kind: 'month', startDate: '2027-02-01', endDate: '2027-02-28' }

async function open(now: string) {
  jest.useFakeTimers({ now: new Date(now) })
  await act(async () => { render(<TodayPage />) })
}
const card = (name: string) => within(screen.getByRole('region', { name }))

beforeEach(() => {
  jest.clearAllMocks()
  localStorage.clear()
  jest.mocked(getPrayerTimesByDate).mockResolvedValue(times)
  jest.mocked(getTimetables).mockResolvedValue([february, january] as never)
  jest.mocked(subscribeMessages).mockImplementation(onChange => { onChange([say('a', 'Always here'), say('f', 'Friday only', [{ type: 'day', entries: ['Friday'] }])] as never); return jest.fn() })
  jest.mocked(subscribeSlideshowSettings).mockImplementation(onChange => { onChange({ active: false, startTime: null, endTime: null }); return jest.fn() })
})
afterEach(() => jest.useRealTimers())

it("shows today's times, the next prayer, the live timetable and the messages", async () => {
  await open('2027-01-07T12:30:00Z')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Thursday 7 January 2027')
  expect(card('Prayer times').getByRole('row', { name: /Dhuhr/ })).toHaveTextContent('DhuhrNext12:1113:00')
  expect(card('Prayer times').getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/dashboard/prayer-times-editor?today')
  expect(card('On the TV now').getByRole('listitem')).toHaveTextContent('Always here')
  expect(card('Timetable on the website').getByText('January 2027 timetable')).toBeInTheDocument()
  expect(card('Timetable on the website').getByText('Next: February 2027 timetable, from 1 February')).toBeInTheDocument()
})

it("shows Jumu'ah and the Friday message first on a Friday", async () => {
  await open('2027-01-08T11:00:00Z')
  expect(card('Prayer times').getByRole('row', { name: /Jumu'ah/ })).toHaveTextContent("Jumu'ahNext12:1112:45")
  expect(card('On the TV now').getAllByRole('listitem').map(item => item.textContent)).toEqual(['Announcement Friday only', 'Announcement Always here'])
  expect(card('On the TV now').getByText(/1 with a rule, then a random one of the 1 without/)).toBeInTheDocument()
})

it('says when the TV shows the slideshow or the night screen instead of messages', async () => {
  await open('2027-01-07T23:00:00Z')
  expect(card('On the TV now').getByText(/night screen is on/)).toBeInTheDocument()
  expect(card('On the TV now').queryByRole('listitem')).not.toBeInTheDocument()
})

it('puts the slideshow first, as the TV does', async () => {
  jest.mocked(subscribeSlideshowSettings).mockImplementation(onChange => { onChange({ active: true, startTime: '20:00', endTime: '23:30' }); return jest.fn() })
  await open('2027-01-07T23:00:00Z')
  expect(card('On the TV now').getByText(/slideshow is on until 23:30/)).toBeInTheDocument()
})

it('moves on to the new day at midnight', async () => {
  await open('2027-01-31T23:59:30Z')
  await act(async () => { await jest.advanceTimersByTimeAsync(31_000) })
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Monday 1 February 2027')
  expect(getPrayerTimesByDate).toHaveBeenLastCalledWith('01/02/2027')
  expect(card('Timetable on the website').getByText('Until 28 February', { exact: false })).toBeInTheDocument()
})

it('stays calm without times, and links to days not saved yet', async () => {
  jest.mocked(getPrayerTimesByDate).mockResolvedValue(null)
  localStorage.setItem('prayer-times-draft', JSON.stringify({ '01/02/2027': { maghrib: { value: '16:50', base: '' } } }))
  await open('2027-01-07T12:30:00Z')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: '1 day not saved yet' })).toHaveAttribute('href', '/admin/dashboard/prayer-times-editor')
})

it.each([['/admin/dashboard', 'Today'], ['/admin/dashboard/messages/new', 'Messages'], ['/admin/dashboard/settings', 'Settings']])('marks the page in the menu: %s', (path, label) => {
  mockPath = path
  render(<AdminShell><p>Page</p></AdminShell>)
  const links = within(screen.getByRole('navigation', { name: 'Admin pages' })).getAllByRole('link')
  expect(links.map(link => link.textContent)).toEqual(['Today', 'Prayer times', 'Timetables', 'Messages', 'Settings'])
  expect(links.filter(link => link.hasAttribute('aria-current')).map(link => link.textContent)).toEqual([label])
})
