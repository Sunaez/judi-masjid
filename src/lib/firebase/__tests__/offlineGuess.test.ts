import { getDocs, onSnapshot } from 'firebase/firestore'
import { subscribeDisplaySlides } from '../displaySlides'
import { subscribeDonationSettings } from '../donationSettings'
import { subscribeEidPrayer } from '../eidPrayerSettings'
import { subscribeJumuahTimes } from '../jumuahSettings'
import { subscribeMessages } from '../messages'
import { subscribeSlideshowSettings } from '../slideshowSettings'
import { getTimetables } from '../timetableStorage'

jest.mock('../../firebase', () => ({ db: {}, auth: {} }))
jest.mock('../../refreshPublicPages', () => ({ refreshPublicPages: jest.fn() }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(), doc: jest.fn(), getDocs: jest.fn(), onSnapshot: jest.fn(() => jest.fn()), orderBy: jest.fn(), query: jest.fn(),
}))

/** What Firestore reports when it has nothing saved on the device: `fromCache` while offline. */
const nothing = (fromCache: boolean) => ({ exists: () => false, data: () => undefined, empty: true, docs: [], metadata: { fromCache } })
const answer = (snapshot: unknown) => (jest.mocked(onSnapshot).mock.lastCall as unknown as [unknown, (value: unknown) => void])[1](snapshot)

describe.each([
  ["Jumu'ah times", subscribeJumuahTimes],
  ['donation settings', subscribeDonationSettings],
  ['slideshow settings', subscribeSlideshowSettings],
  ['messages', subscribeMessages],
  ['slides', subscribeDisplaySlides],
  ['Eid prayer', subscribeEidPrayer],
])('%s', (_name, subscribe) => {
  it('are not replaced by defaults while offline, only when the server says there are none', async () => {
    const onChange = jest.fn()
    const onError = jest.fn()
    ;(subscribe as (next: jest.Mock, fail: jest.Mock) => void)(onChange, onError)

    answer(nothing(true))
    await Promise.resolve()
    expect(onChange).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledTimes(1)

    answer(nothing(false))
    await Promise.resolve()
    await Promise.resolve()
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

it('does not report "no timetables" while offline', async () => {
  jest.mocked(getDocs).mockResolvedValueOnce(nothing(true) as never)
  await expect(getTimetables()).rejects.toThrow('offline')
  jest.mocked(getDocs).mockResolvedValueOnce(nothing(false) as never)
  await expect(getTimetables()).resolves.toEqual([])
})
