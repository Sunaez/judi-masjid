import { act, render, screen } from '@testing-library/react'
import type { DisplaySlide, SlideKey } from '@/lib/displaySlides'
import { DEFAULT_EID_PRAYER } from '@/lib/eidPrayer'
import Rotator from '..'

let mockSlides: DisplaySlide[] = []
let mockMessages: unknown[] = []
const WEATHER = { temp: 7, condition: 'Clouds', iconCode: '04d' }
let mockWeather: typeof WEATHER | null = null
jest.mock('@/app/hooks/useDisplaySlides', () => ({ useDisplaySlides: () => mockSlides }))
jest.mock('@/app/hooks/useWeather', () => ({ useWeather: () => ({ weather: mockWeather }) }))
jest.mock('../Messages', () => ({ __esModule: true, default: () => mockMessages }))
const mockContext = {
  prayerTimes: { fajrJamaat: '06:15', dhuhrJamaat: '13:15', asrJamaat: '15:00', maghrib: '17:05', ishaJamaat: '19:30' },
  jumuahTimes: { winter: '12:45', summer: '13:30' }, isRamadan: false, eidPrayer: DEFAULT_EID_PRAYER,
}
jest.mock('@/app/display/context/PrayerTimesContext', () => ({ usePrayerTimesContext: () => mockContext }))
jest.mock('@/app/display/context/DebugContext', () => ({ useDebugContext: () => ({ rotatorAdvanceSignal: 0, donationGoalPreviewSignal: 0 }) }))
jest.mock('gsap', () => ({ gsap: {
  context: (run: () => void) => { run(); return { revert: jest.fn() } },
  timeline: () => { const timeline = { from: () => timeline, to: () => timeline, set: () => timeline }; return timeline },
} }))
// Each slide says its name; `mounts` counts how often it started.
const mockMounts: string[] = []
function mockSlide(name: string) {
  const { useEffect } = jest.requireActual<typeof import('react')>('react')
  function Slide() {
    useEffect(() => { mockMounts.push(name) }, [])
    return <p data-testid="slide">{name}</p>
  }
  return { __esModule: true, default: Slide }
}
jest.mock('../Specials/Welcome', () => mockSlide('welcome'))
jest.mock('../Specials/DateTimeWeather', () => mockSlide('date-time-weather'))
jest.mock('../Specials/Donation', () => mockSlide('donation'))
jest.mock('../Specials/Feedback', () => mockSlide('feedback'))
jest.mock('../Specials/EidPrayer', () => mockSlide('eid-prayer'))
jest.mock('../Specials/PrayerTable', () => mockSlide('prayer-table'))
jest.mock('../Specials/Taraweh', () => mockSlide('taraweh'))
jest.mock('../MessageView', () => ({ __esModule: true, default: ({ message, playKey }: { message: { id: string }; playKey: number }) => <p data-testid="slide" data-play={playKey}>{message.id}</p> }))

const on = (...keys: SlideKey[]) => keys.map(key => ({ key, enabled: true }))
const message = (id: string) => ({ id, sourceType: 'other', other: {}, conditions: [] })
const shown = () => screen.getByTestId('slide').textContent
const next = () => { act(() => { jest.advanceTimersByTime(20_000) }); return shown() }

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2027-01-05T10:00:00Z') })
  mockMounts.length = 0
  mockMessages = []
  mockWeather = null
})
afterEach(() => jest.useRealTimers())

it('shows the slides in the admin’s order, leaving out those that are off', () => {
  mockSlides = [...on('donation', 'prayer-table'), { key: 'feedback', enabled: false }, ...on('welcome')]
  render(<Rotator />)
  expect([shown(), next(), next(), next()]).toEqual(['donation', 'prayer-table', 'welcome', 'donation'])
})

it('gives each copy of the message slide the next message', () => {
  mockSlides = on('message', 'welcome', 'message')
  mockMessages = [message('one'), message('two'), message('three')]
  render(<Rotator />)
  expect([shown(), next(), next(), next(), next()]).toEqual(['one', 'welcome', 'two', 'three', 'welcome'])
})

it('starts the same slide again when it is the only one', () => {
  mockSlides = on('donation')
  render(<Rotator />)
  next(); next()
  expect(mockMounts).toEqual(['donation', 'donation', 'donation'])
})

it('passes over slides with nothing to show, and welcomes people when there is nothing else', () => {
  mockSlides = on('message', 'weather-message')
  const { rerender } = render(<Rotator />)
  expect([shown(), next()]).toEqual(['welcome', 'welcome'])
  // A message comes in.
  mockMessages = [message('one')]
  rerender(<Rotator />)
  expect([shown(), next()]).toEqual(['one', 'one'])
})

it('moves on from the prayer table when the last prayer has passed', () => {
  jest.setSystemTime(new Date('2027-01-05T19:31:00Z'))
  mockSlides = on('prayer-table', 'feedback')
  render(<Rotator />)
  expect([shown(), next()]).toEqual(['feedback', 'feedback'])
})

it('leaves out the weather slide until the weather is known', () => {
  mockSlides = on('date-time-weather', 'welcome', 'feedback')
  const { rerender } = render(<Rotator />)
  expect([shown(), next(), next()]).toEqual(['welcome', 'feedback', 'welcome'])
  mockWeather = WEATHER
  rerender(<Rotator />)
  expect([next(), next()]).toEqual(['feedback', 'date-time-weather'])
})

it('starts over with the new slides when the admin changes them', () => {
  mockSlides = on('welcome', 'donation', 'feedback')
  const { rerender } = render(<Rotator />)
  expect(next()).toBe('donation')
  mockWeather = WEATHER
  mockSlides = on('date-time-weather', 'welcome')
  rerender(<Rotator />)
  expect([shown(), next()]).toEqual(['date-time-weather', 'welcome'])
})
