import React from 'react'
import { act, render, screen } from '@testing-library/react'
import PrayerTimeTable from '../PrayerTimeTable'

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt, ...props }: any) => <img alt={alt} {...props} />,
}))

jest.mock('motion/react', () => {
  const React = require('react')
  return {
    motion: new Proxy(
      {},
      {
        get: (_target, tag) =>
          ({ children, ...props }: any) => React.createElement(tag as string, props, children),
      }
    ),
  }
})


const basePrayerTimes = {
  fajrStart: '05:00',
  fajrJamaat: '05:30',
  sunrise: '06:45',
  dhuhrStart: '12:15',
  dhuhrJamaat: '13:00',
  asrStart: '15:30',
  asrJamaat: '16:15',
  maghrib: '18:20',
  ishaStart: '20:00',
  ishaJamaat: '21:10',
}

let mockIsRamadan = false
let mockError: string | null = null
let mockTimes: Record<string, string | null> | null = basePrayerTimes
let mockDayMissing = false
let mockTimesDate = '18/02/2026'
let mockTimetables: object[] = []
const february = { kind: 'month', startDate: '2026-02-01', endDate: '2026-02-28', label: 'February 2026', fileName: 'February 2026 Timetable.jpg', version: 'abc123' }
const ramadan = { kind: 'ramadan', startDate: '2026-02-18', endDate: '2026-03-19', label: 'Ramadan 2026 timetable', fileName: 'R.jpg', version: 'ram1' }
const march = { kind: 'month', startDate: '2026-03-01', endDate: '2026-03-31', label: 'March 2026', fileName: 'March.jpg', version: 'mar1' }

jest.mock('../../../display/context/PrayerTimesContext', () => ({
  usePrayerTimesContext: () => ({
    prayerTimes: mockTimes,
    isDayMissing: mockDayMissing,
    timesDate: mockTimesDate,
    jumuahTimes: { winter: '12:45', summer: '13:30' },
    timetables: mockTimetables,
    isLoading: false,
    error: mockError,
    isRamadan: mockIsRamadan,
    isRamadanPeriod: mockIsRamadan,
    isFirstTenRamadanDays: false,
    isLastTenRamadanDays: false,
    currentMinutes: 720,
    isDowntime: false,
  }),
}))

describe('PrayerTimeTable', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-02-18T12:00:00'))
    mockIsRamadan = false
    mockTimesDate = '18/02/2026'
    mockTimetables = []
    mockError = null
    mockTimes = basePrayerTimes
    mockDayMissing = false
    global.fetch = jest.fn(() => Promise.resolve({ ok: true })) as unknown as typeof fetch
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('offers the bundled monthly file to view and download when nothing is published', () => {
    render(<PrayerTimeTable />)

    const downloadLink = screen.getByText(/Download February 2026 timetable/i).closest('a')
    expect(downloadLink).toHaveAttribute('href', '/Timetables/02-2026.jpg')
    expect(downloadLink).toHaveAttribute('download', '02-2026.jpg')
    expect(screen.getByRole('button', { name: /View timetable/i })).toBeInTheDocument()
    expect(screen.queryByText('Ramadan Mubarak')).not.toBeInTheDocument()
  })

  it('hides the timetable buttons when this month has no bundled file', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false })) as unknown as typeof fetch
    render(<PrayerTimeTable />)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByText(/Download February/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /View timetable/i })).not.toBeInTheDocument()
  })

  it('links to /timetable for the published timetable, old upload or new', () => {
    mockTimetables = [february]
    render(<PrayerTimeTable />)
    const download = screen.getByText(/Download February 2026$/).closest('a')
    expect(download).toHaveAttribute('href', '/timetable?v=abc123&download=1')
    expect(download).toHaveAttribute('download', 'February 2026 Timetable.jpg')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('previews the timetable in a dialog with a full-size link', async () => {
    mockTimetables = [february]
    render(<PrayerTimeTable />)
    await act(async () => { screen.getByRole('button', { name: /View timetable/i }).click() })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByAltText('February 2026')).toHaveAttribute('src', '/timetable?v=abc123')
    expect(screen.getByRole('link', { name: /Open full size/i })).toHaveAttribute('href', '/timetable?v=abc123')
  })

  it("still offers the timetable when today's times fail to load", () => {
    mockError = 'offline'
    mockTimes = null
    mockTimetables = [february]
    render(<PrayerTimeTable />)
    expect(screen.getByText('Failed to load prayer times')).toBeInTheDocument()
    expect(screen.getByText(/Download February 2026$/).closest('a')).toHaveAttribute('href', '/timetable?v=abc123&download=1')
  })

  it('keeps showing loaded times when a refresh fails', () => {
    mockError = 'offline'
    render(<PrayerTimeTable />)
    expect(screen.queryByText('Failed to load prayer times')).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Asr/ })).toHaveTextContent('16:15')
  })

  it('shows a dash for one missing time and keeps the rest', () => {
    mockTimes = { ...basePrayerTimes, asrJamaat: null }
    render(<PrayerTimeTable />)
    const asr = screen.getByRole('row', { name: /Asr/ })
    expect(asr).toHaveTextContent('15:30')
    expect(asr).toHaveTextContent('—')
    expect(asr).not.toHaveClass('prayer-row-muted')
    expect(screen.getByRole('row', { name: /Maghrib/ })).toHaveTextContent('18:20')
    expect(screen.getByText(/Some of today's times are not available yet/)).toBeInTheDocument()
  })

  it('says when today has no times at all', () => {
    mockError = 'No prayer times found'
    mockTimes = null
    mockDayMissing = true
    render(<PrayerTimeTable />)
    expect(screen.getByText('No prayer times for today yet')).toBeInTheDocument()
  })

  it('shows the Ramadan banner and the timetable image once, with a single download link', () => {
    mockIsRamadan = true
    render(<PrayerTimeTable />)

    expect(screen.getByText('Ramadan Mubarak')).toBeInTheDocument()
    const downloads = screen.getAllByRole('link').filter(link => link.hasAttribute('download'))
    expect(downloads).toHaveLength(1)
    expect(downloads[0]).toHaveAttribute('href', '/Timetables/R-2026.jpg')
    expect(screen.getByAltText('Ramadan 2026 timetable')).toHaveAttribute('src', '/Timetables/R-2026.jpg')
  })

  it('changes to the next month at midnight on a page left open', () => {
    jest.setSystemTime(new Date('2026-02-28T23:58:00Z'))
    mockTimesDate = '28/02/2026'
    mockTimetables = [march, february]
    render(<PrayerTimeTable />)
    expect(screen.getByText('Download February 2026')).toBeInTheDocument()
    act(() => { jest.advanceTimersByTime(3 * 60_000) })
    expect(screen.getByText('Download March 2026').closest('a')).toHaveAttribute('href', '/timetable?v=mar1&download=1')
    expect(screen.queryByText('Download February 2026')).not.toBeInTheDocument()
  })

  it('never shows another month when this one has no timetable', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false })) as unknown as typeof fetch
    mockTimetables = [march]
    render(<PrayerTimeTable />)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByText(/Download/)).not.toBeInTheDocument()
  })

  it("puts the Ramadan timetable first in Ramadan, with the month's as a second link", () => {
    mockIsRamadan = true
    mockTimetables = [february, ramadan]
    render(<PrayerTimeTable />)
    expect(screen.getByText('Download Ramadan 2026 timetable').closest('a')).toHaveAttribute('href', '/timetable?v=ram1&download=1')
    expect(screen.getByAltText('Ramadan 2026 timetable')).toHaveAttribute('src', '/timetable?v=ram1')
    expect(screen.getByRole('link', { name: /Also see the February 2026/ })).toHaveAttribute('href', '/timetable?v=abc123')
  })

  it("does not call a month's timetable the Ramadan one", () => {
    mockIsRamadan = true
    mockTimetables = [february]
    render(<PrayerTimeTable />)
    expect(screen.getByText('Ramadan Mubarak')).toBeInTheDocument()
    expect(screen.queryByText(/The Ramadan timetable is below/)).not.toBeInTheDocument()
  })

  it('shows the Gregorian and Islamic date of the times shown', () => {
    mockTimesDate = '20/12/2026'
    render(<PrayerTimeTable />)
    expect(screen.getByText('Sunday 20 December 2026')).toHaveAttribute('datetime', '2026-12-20')
    expect(screen.getByText('11 Rajab 1448')).toBeInTheDocument()
  })

  it('lists sunrise without a jama\'at and the Jumu\'ah time', () => {
    render(<PrayerTimeTable />)
    const sunrise = screen.getByRole('row', { name: /Sunrise/ })
    expect(sunrise).toHaveTextContent('06:45')
    expect(sunrise).toHaveClass('prayer-row-muted')
    const jumuah = screen.getByRole('row', { name: /Jumu'ah/ })
    expect(jumuah).toHaveTextContent('Fridays')
    expect(jumuah).toHaveTextContent('12:45')
  })

  it("shows Jumu'ah in place of Dhuhr on a Friday", () => {
    mockTimesDate = '20/02/2026'
    render(<PrayerTimeTable />)
    const jumuah = screen.getByRole('row', { name: /Jumu'ah/ })
    expect(jumuah).toHaveTextContent('Today')
    expect(jumuah).toHaveTextContent('12:15')
    expect(jumuah).toHaveClass('prayer-row-friday')
    expect(screen.getAllByRole('rowheader').map(cell => cell.textContent)).toEqual([
      'Fajr', 'Sunrise', expect.stringContaining("Jumu'ah"), 'Asr', 'Maghrib', 'Isha',
    ])
  })

  it('highlights the next jama\'at after mount', () => {
    // 12:00 on 18 Feb: Dhuhr jama'at at 13:00 is next.
    render(<PrayerTimeTable />)
    const dhuhr = screen.getByRole('row', { name: /Dhuhr/ })
    expect(dhuhr).toHaveAttribute('aria-current', 'time')
    expect(screen.getAllByRole('row').filter(row => row.getAttribute('aria-current'))).toHaveLength(1)
  })

  it('highlights nothing after Isha (the table stays on today)', () => {
    jest.setSystemTime(new Date('2026-02-18T22:00:00'))
    render(<PrayerTimeTable />)
    expect(screen.getAllByRole('row').filter(row => row.getAttribute('aria-current'))).toHaveLength(0)
    expect(screen.getByText('Wednesday 18 February 2026')).toBeInTheDocument()
  })
})
