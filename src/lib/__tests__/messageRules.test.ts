import type { ConditionData, MessageData } from '@/app/display/Components/Rotator/types'
import { describeRules, groupPrayers, isConditional, isMessageActive, isMessageDue, isShowable, londonDay, messageReference, rulesSentence, weatherMatches, type Moment } from '../messageRules'

const today = '2027-01-29' // a Friday
const moment: Moment = {
  minute: 13 * 60 + 5, weekday: 'Friday', today, weather: 'Clouds',
  prayerTimes: { fajrStart: '06:10', fajrJamaat: '07:00', sunrise: '07:50', dhuhrStart: '12:25', dhuhrJamaat: '13:00', asrStart: '14:20', asrJamaat: '14:45', maghrib: '16:40', ishaStart: '18:20', ishaJamaat: '19:00' },
}
const message = (extra: Partial<MessageData> = {}, ...conditions: ConditionData[]) => ({ sourceType: 'other' as const, other: { arabicText: '', englishText: 'Hello' }, ...extra, conditions })
const friday: ConditionData = { type: 'day', entries: ['Friday'] }

describe('when a message shows', () => {
  it('shows by default, as the messages saved before these settings do', () => {
    expect(isMessageDue(message(), moment)).toBe(true)
    expect(isMessageDue(message({}, { type: 'normal' }), moment)).toBe(true)
  })
  it('stays off when switched off, whatever its rules', () => {
    expect(isMessageDue(message({ enabled: false }, friday), moment)).toBe(false)
  })
  it('includes its first and last day and no others', () => {
    const dates = { startDate: '2027-02-01', endDate: '2027-02-13' }
    expect(['2027-01-31', '2027-02-01', '2027-02-13', '2027-02-14'].map(day => isMessageActive(dates, day))).toEqual([false, true, true, false])
  })
  it('changes day at midnight in London, in winter and summer', () => {
    expect(londonDay(new Date('2027-01-31T23:59:00Z'))).toBe('2027-01-31')
    expect(londonDay(new Date('2027-07-31T23:00:00Z'))).toBe('2027-08-01')
  })
  it('carries on past midnight around a prayer', () => {
    const rule = message({}, { type: 'prayer', entries: [{ name: 'Isha', when: 'after', duration: 90 }, { name: 'Fajr', when: 'before', duration: 30 }] })
    const summer = { ...moment, prayerTimes: { ...moment.prayerTimes!, ishaJamaat: '23:15', fajrJamaat: '00:20' } }
    const due = (...times: number[]) => times.map(minute => isMessageDue(rule, { ...summer, minute }))
    expect(due(23 * 60 + 14, 23 * 60 + 15, 0, 45, 46)).toEqual([false, true, true, true, false])
    const before = message({}, { type: 'prayer', entries: [{ name: 'Fajr', when: 'before', duration: 30 }] })
    expect([23 * 60 + 49, 23 * 60 + 50, 20, 21].map(minute => isMessageDue(before, { ...summer, minute }))).toEqual([false, true, true, false])
  })
  it("goes by Jumu'ah for a rule about Dhuhr on a Friday", () => {
    const rule = message({}, { type: 'prayer', entries: [{ name: 'Dhuhr', when: 'after', duration: 10 }] })
    const atJumuah = { ...moment, minute: 12 * 60 + 50 }
    expect(isMessageDue(rule, { ...atJumuah, jumuahTime: '12:45' })).toBe(true)
    expect(isMessageDue(rule, { ...moment, jumuahTime: '12:45' })).toBe(false)
    expect(isMessageDue(rule, atJumuah)).toBe(false)
  })
  it('needs every rule to match', () => {
    expect(isMessageDue(message({}, friday, { type: 'time', entries: [{ from: '13:00', to: '14:00' }] }), moment)).toBe(true)
    expect(isMessageDue(message({}, friday, { type: 'time', entries: [{ from: '18:00', to: '19:00' }] }), moment)).toBe(false)
  })
  describe('with a day, a time, a prayer and the weather', () => {
    const rules: ConditionData[] = [
      friday,
      { type: 'time', entries: [{ from: '13:00', to: '14:00' }] },
      { type: 'prayer', entries: [{ name: 'Dhuhr', when: 'after', duration: 10 }] },
      { type: 'weather', entries: [{ weather: 'Cloudy' }] },
    ]
    const all = message({}, ...rules), always = message()
    const showingAt = (now: Moment) => [all, always].filter(item => isMessageDue(item, now))
    it('shows when all four are true, alongside the rest', () => {
      expect(showingAt(moment)).toEqual([all, always])
    })
    it.each<[string, Partial<Moment>]>([
      ['day', { weekday: 'Thursday' }],
      ['time', { minute: 12 * 60 + 59, prayerTimes: { ...moment.prayerTimes!, dhuhrJamaat: '12:55' } }],
      ['prayer', { minute: 13 * 60 + 30 }],
      ['weather', { weather: 'Rain' }],
    ])('stays off when only the %s is wrong', (_, change) => {
      expect(showingAt({ ...moment, ...change })).toEqual([always])
    })
  })
  it('counts from the jama’at time', () => {
    const after = (duration: number): ConditionData => ({ type: 'prayer', entries: [{ name: 'Dhuhr', when: 'after', duration }] })
    expect(isMessageDue(message({}, after(5)), moment)).toBe(true)
    expect(isMessageDue(message({}, after(4)), moment)).toBe(false)
  })
  it('never shows a message with unreadable rules', () => {
    const broken = message({}, { type: 'time', entries: null } as unknown as ConditionData)
    expect(isMessageDue(broken, moment)).toBe(false)
    expect(isShowable(broken)).toBe(false)
  })
})

it('counts a rule as a condition, but not dates or every day', () => {
  const everyDay: ConditionData = { type: 'day', entries: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] }
  expect([message({}, friday), message({}, { type: 'weather', entries: [{ weather: 'Cloudy' }] })].map(isConditional)).toEqual([true, true])
  expect([message(), message({}, { type: 'normal' }), message({ endDate: '2027-02-13' }), message({}, everyDay)].map(isConditional)).toEqual([false, false, false, false])
})

it('knows the names the weather service uses', () => {
  expect(weatherMatches('Cloudy', 'Clouds')).toBe(true)
  expect(weatherMatches('Thunder', 'Thunderstorm')).toBe(true)
  expect(weatherMatches('Fog', 'Mist')).toBe(true)
  expect(weatherMatches('Rain', 'Clouds')).toBe(false)
  expect(weatherMatches('Rain', null)).toBe(false)
})

describe('in words', () => {
  const every = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(name => ({ name, when: 'after' as const, duration: 5 }))
  it.each<[string, string, ReturnType<typeof message>]>([
    ['Always', 'Shows always', message({}, { type: 'normal' })],
    ['Fridays, 13:00 to 14:00, until 13 Feb', 'Shows on Fridays, 13:00 to 14:00, until 13 Feb', message({ endDate: '2027-02-13' }, friday, { type: 'time', entries: [{ from: '13:00', to: '14:00' }] })],
    ['When it rains', 'Shows when it rains', message({}, { type: 'weather', entries: [{ weather: 'Rain' }] })],
    ['5 min after every prayer', 'Shows for 5 min after every prayer', message({}, { type: 'prayer', entries: every })],
    ['10 min after Fajr and 10 min before and after Dhuhr', 'Shows for 10 min after Fajr and 10 min before and after Dhuhr',
      message({}, { type: 'prayer', entries: [{ name: 'Fajr', when: 'after', duration: 10 }, { name: 'Dhuhr', when: 'both', duration: 10 }] })],
    ['20 Dec 2026 to 13 Feb', 'Shows from 20 Dec 2026 to 13 Feb', message({ startDate: '2026-12-20', endDate: '2027-02-13' })],
    ['Never (no days chosen)', 'Never shows (no days chosen)', message({ endDate: '2027-02-13' }, { type: 'day', entries: [] })],
  ])('%s', (rules, sentence, value) => {
    expect(describeRules(value, today)).toBe(rules)
    expect(rulesSentence(value, today)).toBe(sentence)
  })
  it('puts prayers with the same timing together', () => {
    expect(groupPrayers(every)).toEqual([{ when: 'after', duration: 5, names: ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] }])
  })
  it('names where the words are from', () => {
    expect(messageReference({ sourceType: 'quran', quran: { surah: '81', startAyah: 26, endAyah: 29, arabicText: '', englishText: '' } })).toBe('At-Takwir 81:26-29')
    expect(messageReference({ sourceType: 'hadith', hadith: { author: ' Sahih al-Bukhari', number: 1032, authenticity: 'Sahih', arabicText: '', englishText: '' } })).toBe('Sahih al-Bukhari 1032')
    expect(messageReference(message())).toBe('')
  })
})
