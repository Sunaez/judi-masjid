import { DEFAULT_EID_PRAYER, eidMapUrl, formatEidTime, isEidGreetingActive, isEidPrayerNoticeActive, normalizeEidPrayer, validateEidPrayer, type EidPrayer } from '../eidPrayer'

const eid: EidPrayer = { enabled: true, name: 'Eid al-Adha', date: '2026-05-27', time: '09:00', place: 'Summerfield Park' }
const at = (time: string) => Date.parse(time)

it('announces the prayer from the start of the day before until it begins', () => {
  expect(isEidPrayerNoticeActive(eid, at('2026-05-25T23:59:59+01:00'))).toBe(false)
  expect(isEidPrayerNoticeActive(eid, at('2026-05-26T00:00:00+01:00'))).toBe(true)
  expect(isEidPrayerNoticeActive(eid, at('2026-05-27T08:59:59+01:00'))).toBe(true)
  expect(isEidPrayerNoticeActive(eid, at('2026-05-27T09:00:00+01:00'))).toBe(false)
})

it('greets from the evening before to the end of the third day', () => {
  expect(isEidGreetingActive(eid, at('2026-05-26T17:59:59+01:00'))).toBe(false)
  expect(isEidGreetingActive(eid, at('2026-05-26T18:00:00+01:00'))).toBe(true)
  expect(isEidGreetingActive(eid, at('2026-05-29T23:59:59+01:00'))).toBe(true)
  expect(isEidGreetingActive(eid, at('2026-05-30T00:00:00+01:00'))).toBe(false)
})

it('goes by London time in winter too', () => {
  expect(isEidPrayerNoticeActive({ ...eid, date: '2030-02-05' }, at('2030-02-05T08:59:59Z'))).toBe(true)
  expect(isEidPrayerNoticeActive({ ...eid, date: '2030-02-05' }, at('2030-02-05T09:00:00Z'))).toBe(false)
})

it('shows nothing while switched off or not set', () => {
  for (const prayer of [{ ...eid, enabled: false }, DEFAULT_EID_PRAYER]) {
    expect(isEidPrayerNoticeActive(prayer, at('2026-05-26T12:00:00+01:00'))).toBe(false)
    expect(isEidGreetingActive(prayer, at('2026-05-27T12:00:00+01:00'))).toBe(false)
  }
})

it('never announces something unreadable', () => {
  expect(normalizeEidPrayer(eid)).toEqual(eid)
  for (const broken of [null, {}, { ...eid, date: '2026-02-31' }, { ...eid, time: '9am' }, { ...eid, place: ' ' }]) {
    expect(normalizeEidPrayer(broken).enabled).toBe(false)
  }
})

it('needs a day only when switched on', () => {
  expect(validateEidPrayer({ ...eid, date: '' })).toMatch(/day/)
  expect(validateEidPrayer(DEFAULT_EID_PRAYER)).toBeNull()
})

it('writes the time as people say it', () => {
  expect(['09:00', '00:15', '12:30', '13:05'].map(formatEidTime)).toEqual(['9:00am', '12:15am', '12:30pm', '1:05pm'])
})

it('maps the exact park, and looks up any other place safely', () => {
  expect(eidMapUrl('summerfield park ')).toContain('/maps/embed?pb=')
  expect(eidMapUrl('Edgbaston & Co')).toBe('https://www.google.com/maps?q=Edgbaston%20%26%20Co%2C%20Birmingham&output=embed')
})
