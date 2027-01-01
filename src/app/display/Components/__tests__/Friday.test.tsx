// On Fridays every part of the display goes by the Jumu'ah time, in Dhuhr's place.
import { render, screen } from '@testing-library/react'
import PostPrayerTableOverlay from '../PostPrayerTableOverlay'
import PrayerOverlay from '../PrayerOverlay'
import PrayerTimeline from '../PrayerTimeline'
import PrayerTable from '../Rotator/Specials/PrayerTable'

const mockContext = {
  prayerTimes: {
    fajrStart: '06:10', fajrJamaat: '07:00', sunrise: '07:50', dhuhrStart: '12:25', dhuhrJamaat: '13:15',
    asrStart: '14:20', asrJamaat: '14:45', maghrib: '16:40', ishaStart: '18:20', ishaJamaat: '19:00',
  },
  jumuahTimes: { winter: '12:45', summer: '13:30' }, isLoading: false, isRamadan: false,
}
jest.mock('../../context/PrayerTimesContext', () => ({ usePrayerTimesContext: () => mockContext }))
jest.mock('../../context/DebugContext', () => ({ useDebugContext: () => ({ prayerOverlayTestSignal: 0, postPrayerTableTestSignal: 0 }) }))
jest.mock('gsap', () => ({ gsap: { context: () => ({ revert: jest.fn() }) } }))
jest.mock('../TimeUntil', () => ({ __esModule: true, default: () => null }))

beforeAll(() => { Element.prototype.scrollTo = jest.fn() })
beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())
/** 29 January 2027 is a Friday. */
const at = (time: string, day = '29') => jest.setSystemTime(new Date(`2027-01-${day}T${time}Z`))

it('puts Jumu’ah on the timeline and in the coming prayers', () => {
  at('10:00:00')
  render(<><PrayerTimeline /><PrayerTable displayDuration={20_000} /></>)
  expect(screen.getAllByText("Jumu'ah")).toHaveLength(2)
  expect(screen.getAllByText('12:45')).toHaveLength(2)
  expect(screen.queryByText('Dhuhr')).not.toBeInTheDocument()
  expect(screen.queryByText('13:15')).not.toBeInTheDocument()
})

it('counts down to Jumu’ah, and not again at the Dhuhr time', () => {
  at('12:44:30')
  const { unmount } = render(<PrayerOverlay />)
  expect(screen.getByRole('timer')).toHaveAccessibleName("Jumu'ah starts in 30 seconds")
  unmount()
  at('13:14:30')
  render(<PrayerOverlay />)
  expect(screen.queryByRole('timer')).not.toBeInTheDocument()
})

it('does not call Jumu’ah completed while the khutbah may still be going on', () => {
  at('12:48:00')
  render(<PostPrayerTableOverlay />)
  expect(screen.getByRole('heading')).toHaveTextContent("Jumu'ah Has Started")
})

it('keeps to Dhuhr on any other day', () => {
  at('13:14:30', '28')
  render(<><PrayerTimeline /><PrayerOverlay /></>)
  expect(screen.getByText('13:15')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveAccessibleName('Dhuhr starts in 30 seconds')
})
