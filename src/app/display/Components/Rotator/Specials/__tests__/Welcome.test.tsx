import React from 'react'
import { render, screen } from '@testing-library/react'
import Welcome from '../Welcome'

jest.mock('gsap', () => ({
  gsap: {
    context: (cb: () => void) => {
      cb()
      return { revert: jest.fn() }
    },
    timeline: () => ({
      from: jest.fn().mockReturnThis(),
      fromTo: jest.fn().mockReturnThis(),
      to: jest.fn().mockReturnThis(),
    }),
  },
}))

jest.mock('@/lib/firebase/jumuahSettings', () => ({ subscribeJumuahTimes: jest.fn(() => jest.fn()) }))

describe('Display Welcome special', () => {
  it('shows the provided festive greeting', () => {
    render(<Welcome displayDuration={20000} greetingText="Eid Mubarak" />)
    expect(screen.getByText(/Eid Mubarak/i)).toBeInTheDocument()
  })

  it('hides the festive line when no greeting is provided', () => {
    render(<Welcome displayDuration={20000} />)
    expect(screen.queryByText(/Eid Mubarak/i)).not.toBeInTheDocument()
  })
})

describe("Display Welcome Jumu'ah time", () => {
  afterEach(() => jest.useRealTimers())

  it('shows the winter time in December', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-20T12:00:00Z'))
    render(<Welcome displayDuration={20000} />)
    expect(screen.getByText(/Jummah time is at/)).toHaveTextContent('12:45')
  })

  it('shows the summer time in July', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-14T12:00:00Z'))
    render(<Welcome displayDuration={20000} />)
    expect(screen.getByText(/Jummah time is at/)).toHaveTextContent('13:30')
  })
})
