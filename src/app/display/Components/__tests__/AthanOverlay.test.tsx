import React from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import AthanOverlay from '../AthanOverlay'
import PrayerTimeline from '../PrayerTimeline'

const times = {
  fajrStart: '6:35', fajrJamaat: '7:00', sunrise: '8:19', dhuhrStart: '12:11', dhuhrJamaat: '12:45',
  asrStart: '13:47', asrJamaat: '14:30', maghrib: '16:03', ishaStart: '17:33', ishaJamaat: '18:00',
}
let mockContext: Record<string, unknown>
let mockSignal = 0
jest.mock('../../context/PrayerTimesContext', () => ({ usePrayerTimesContext: () => mockContext }))
jest.mock('../../context/DebugContext', () => ({ useDebugContext: () => ({ athanTestSignal: mockSignal, ramadanPreviewActive: false }) }))
jest.mock('@/app/hooks/useJumuahTimes', () => ({ useJumuahTimes: () => ({ winter: '12:45', summer: '13:30' }) }))
jest.mock('../../ThemeProvider', () => ({ IndicatorLight: () => null }))
jest.mock('gsap', () => ({ __esModule: true, default: { to: jest.fn() } }))
jest.mock('motion/react', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useReducedMotion: () => true,
  motion: { div: ({ initial: _i, animate: _a, exit: _e, transition: _t, ...props }: Record<string, unknown>) => <div {...props} /> },
}))

const overlay = () => document.querySelector('[data-display-busy="athan"]')
const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms) })
beforeEach(() => {
  jest.useFakeTimers()
  mockSignal = 0
  mockContext = { prayerTimes: times, isLoading: false, isRamadan: false, isDayMissing: false }
  Element.prototype.scrollTo = jest.fn() as never
})
afterEach(() => { cleanup(); jest.useRealTimers() })

it('counts down for a minute, announces for two, then leaves', () => {
  jest.setSystemTime(new Date('2026-12-31T13:45:59.400Z'))
  render(<AthanOverlay />)
  expect(overlay()).toBeNull()
  advance(600)
  expect(overlay()).toHaveTextContent('Time until Asr athan')
  advance(1_000)
  expect(screen.getByText('00 hours, 00 minutes, 59 seconds')).toBeInTheDocument()
  advance(1_000)
  expect(screen.getByText('00 hours, 00 minutes, 58 seconds')).toBeInTheDocument()
  advance(58_000)
  expect(screen.getByRole('status')).toHaveTextContent("It is now time for Asr athanJama'at at 14:30")
  advance(119_000)
  expect(screen.getByRole('status')).toBeInTheDocument()
  advance(1_000)
  expect(overlay()).toBeNull()
})

it("ends before the full-screen jama'at countdown starts", () => {
  jest.setSystemTime(new Date('2026-12-31T13:47:59Z'))
  mockContext.prayerTimes = { ...times, asrJamaat: '13:49' }
  render(<AthanOverlay />)
  expect(screen.getByRole('status')).toBeInTheDocument()
  advance(1_000)
  expect(overlay()).toBeNull()
})

it('carries on from the right point after a reload', () => {
  jest.setSystemTime(new Date('2026-12-31T13:48:30Z'))
  render(<AthanOverlay />)
  expect(screen.getByRole('status')).toBeInTheDocument()
  advance(30_000)
  expect(overlay()).toBeNull()
})

it('skips a prayer with no start time', () => {
  jest.setSystemTime(new Date('2026-12-31T13:47:00Z'))
  mockContext.prayerTimes = { ...times, asrStart: null }
  render(<AthanOverlay />)
  expect(overlay()).toBeNull()
})

it('previews both stages with key 8, even with no times', () => {
  jest.setSystemTime(new Date('2026-12-31T10:00:00Z'))
  mockContext.prayerTimes = null
  const { rerender } = render(<AthanOverlay />)
  mockSignal = 1
  rerender(<div><AthanOverlay key="same" /></div>)
  expect(overlay()).toBeNull() // a remount never replays an old signal
  cleanup()
  const view = render(<AthanOverlay />)
  mockSignal = 2
  // memo: force a new element through a prop change
  view.rerender(React.createElement(AthanOverlay as React.ComponentType<{ n: number }>, { n: 1 }))
  expect(overlay()).toHaveTextContent('Time until Test athan')
  advance(10_000)
  expect(screen.getByRole('status')).toHaveTextContent('It is now time for Test athan')
  advance(10_000)
  expect(overlay()).toBeNull()
})

describe('PrayerTimeline with missing times', () => {
  it('leaves off the missing prayer and counts down to the next one', () => {
    jest.setSystemTime(new Date('2026-12-31T14:00:00Z'))
    mockContext.prayerTimes = { ...times, asrJamaat: null }
    render(<PrayerTimeline connectionFailed={false} />)
    expect(screen.queryByAltText('Asr')).not.toBeInTheDocument()
    expect(screen.getByAltText('Isha')).toBeInTheDocument()
    expect(screen.getByText(/Time until/)).toHaveTextContent('Time until Maghrib')
  })

  it('says so when there are no times for the day', () => {
    mockContext = { ...mockContext, prayerTimes: null, isDayMissing: true }
    render(<PrayerTimeline connectionFailed />)
    expect(screen.getByRole('status')).toHaveTextContent('No prayer times for today')
  })
})
