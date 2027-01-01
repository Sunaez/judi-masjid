import { act, render, screen } from '@testing-library/react'
import { subscribeSlideshowSettings } from '@/lib/firebase/slideshowSettings'

jest.mock('@/lib/firebase', () => ({ db: {}, auth: null }))
jest.mock('firebase/firestore', () => ({ doc: jest.fn(), onSnapshot: jest.fn(), setDoc: jest.fn(), serverTimestamp: jest.fn() }))
jest.mock('@/lib/firebase/slideshowSettings', () => ({
  ...jest.requireActual('@/lib/firebase/slideshowSettings'),
  subscribeSlideshowSettings: jest.fn(() => jest.fn()),
}))

const KEY = 'judi.display.slideshow.v1'
const shown = () => screen.getByTestId('setting').textContent

it('uses the last known setting at once, follows changes, and reconnects after an error', async () => {
  jest.useFakeTimers()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  window.localStorage.setItem(KEY, JSON.stringify({ active: true, startTime: '12:00', endTime: '13:00' }))
  const { useSlideshowSettings } = await import('../useSlideshowSettings')
  function Setting() {
    const { active, startTime, endTime } = useSlideshowSettings()
    return <p data-testid="setting">{active ? `${startTime}-${endTime}` : 'off'}</p>
  }

  render(<Setting />)
  expect(shown()).toBe('12:00-13:00') // before Firebase has answered
  await act(async () => { await jest.advanceTimersByTimeAsync(0) })
  const calls = jest.mocked(subscribeSlideshowSettings).mock.calls
  expect(calls).toHaveLength(1)

  act(() => { calls[0][0]({ active: false, startTime: null, endTime: null }) })
  expect(shown()).toBe('off')
  expect(JSON.parse(window.localStorage.getItem(KEY)!)).toMatchObject({ active: false })

  act(() => { calls[0][1]!({ message: 'permission denied', code: 'permission-denied' } as never) })
  act(() => { jest.advanceTimersByTime(60_000) })
  expect(calls.length).toBeGreaterThan(1)
  jest.useRealTimers()
})
