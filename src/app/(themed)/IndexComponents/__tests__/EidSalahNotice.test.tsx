import { act, render, screen } from '@testing-library/react'
import EidSalahNotice from '../EidSalahNotice'

const mockPrayer = { enabled: true, name: 'Eid al-Adha', date: '2026-05-27', time: '09:00', place: 'Summerfield Park' }
jest.mock('../../../display/context/PrayerTimesContext', () => ({ usePrayerTimesContext: () => ({ eidPrayer: mockPrayer }) }))

describe('EidSalahNotice', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  const open = (time: string) => {
    jest.setSystemTime(new Date(time))
    return render(<EidSalahNotice />)
  }
  const minute = () => act(() => { jest.advanceTimersByTime(60_000) })

  it('asks for no timer longer than a browser can wait, months ahead of Eid', () => {
    const setTimer = jest.spyOn(window, 'setTimeout')
    open('2026-01-10T12:00:00Z')
    minute()
    expect(screen.queryByText(/Eid al-Adha notice/)).not.toBeInTheDocument()
    for (const [, delay] of setTimer.mock.calls) expect(delay ?? 0).toBeLessThan(2 ** 31)
  })

  it('appears and goes by itself on a page left open', () => {
    const { unmount } = open('2026-05-25T22:59:30Z')
    expect(screen.queryByText(/Eid al-Adha notice/)).not.toBeInTheDocument()
    minute()
    expect(screen.getByText('Eid al-Adha Prayer will take place at Summerfield Park at 9:00am.')).toBeInTheDocument()
    expect(screen.getByTitle('Summerfield Park map')).toHaveAttribute('src', expect.stringContaining('/maps/embed'))
    unmount()

    open('2026-05-27T07:59:30Z')
    expect(screen.getByText(/Eid al-Adha notice/)).toBeInTheDocument()
    minute()
    expect(screen.queryByText(/Eid al-Adha notice/)).not.toBeInTheDocument()
  })
})
