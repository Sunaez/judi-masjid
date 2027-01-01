// When a display message shows, and how it is described in words. Shared by the display, the
// website's verse of the day and the admin, so the admin's wording can't drift from what happens.
import type { ConditionData, MessageData, PrayerEntry } from '@/app/display/Components/Rotator/types'
import { isValidCondition, isValidMessage } from '@/app/display/Components/Rotator/validation'
import { mosqueParts } from '@/lib/mosqueClock'
import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { formatVerseReference } from '@/lib/quranSurahs'

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']

/** The choices offered, with OpenWeather's own names for each (it says "Clouds", never "Cloudy"). */
export const WEATHER: { name: string; label: string; reported: string[]; words: string }[] = [
  { name: 'Rain', label: 'Rain', reported: ['Rain'], words: 'it rains' },
  { name: 'Drizzle', label: 'Drizzle', reported: ['Drizzle'], words: 'it drizzles' },
  { name: 'Snow', label: 'Snow or sleet', reported: ['Snow'], words: 'it snows' },
  { name: 'Thunder', label: 'Thunder', reported: ['Thunderstorm'], words: 'there is thunder' },
  { name: 'Fog', label: 'Fog or mist', reported: ['Fog', 'Mist', 'Haze'], words: 'it is foggy' },
  { name: 'Clear', label: 'Clear sky', reported: ['Clear'], words: 'the sky is clear' },
  { name: 'Cloudy', label: 'Cloudy', reported: ['Clouds'], words: 'it is cloudy' },
]

export function weatherMatches(rule: string, current: string | null): boolean {
  if (!current) return false
  return rule === current || Boolean(WEATHER.find(({ name }) => name === rule)?.reported.includes(current))
}

/** Today at the masjid, as YYYY-MM-DD. */
export function londonDay(now: Date = new Date()): string {
  const { year, month, day } = mosqueParts(now)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Switched on, and between its first and last day. */
export function isMessageActive(message: Pick<MessageData, 'enabled' | 'startDate' | 'endDate'>, today: string): boolean {
  return message.enabled !== false && !(message.startDate && today < message.startDate) && !(message.endDate && today > message.endDate)
}

export interface Moment {
  /** Minutes since midnight, the weekday and the date, all in London. */
  minute: number
  weekday: string
  today: string
  prayerTimes: PrayerTimes | null
  /** The Jumu'ah jama'at when it is Friday: a rule about Dhuhr then goes by it. */
  jumuahTime?: string | null
  weather: string | null
}

const MINUTES_PER_DAY = 24 * 60
const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function conditionMatches(condition: ConditionData, { minute, weekday, prayerTimes, jumuahTime, weather }: Moment): boolean {
  if (!isValidCondition(condition)) return false
  switch (condition.type) {
    case 'normal':
      return true
    case 'time':
      return condition.entries.some(({ from, to }) => {
        const [start, end] = [toMinutes(from), toMinutes(to)]
        // An end before the start runs past midnight.
        return start <= end ? minute >= start && minute <= end : minute >= start || minute <= end
      })
    case 'prayer':
      return condition.entries.some(({ name, when, duration }) => {
        // Maghrib has no separate jama'at time.
        const prayer = name.toLowerCase()
        const time = (prayer === 'dhuhr' && jumuahTime) || prayerTimes?.[(prayer === 'maghrib' ? 'maghrib' : `${prayer}Jamaat`) as keyof PrayerTimes]
        if (!time) return false
        // Either way round the clock, so "60 min after Isha" carries on past midnight.
        const since = (minute - toMinutes(time) + MINUTES_PER_DAY) % MINUTES_PER_DAY
        const until = (MINUTES_PER_DAY - since) % MINUTES_PER_DAY
        return (when !== 'after' && until <= duration) || (when !== 'before' && since <= duration)
      })
    case 'weather':
      return condition.entries.some(entry => weatherMatches(entry.weather, weather))
    case 'day':
      return condition.entries.includes(weekday)
  }
}

type Message = MessageData & { conditions: ConditionData[] }

/** Whether the display may show it at this moment: every rule has to match. */
export function isMessageDue(message: Message, moment: Moment): boolean {
  return isMessageActive(message, moment.today) &&
    Array.isArray(message.conditions) && message.conditions.every(condition => conditionMatches(condition, moment))
}

/**
 * Has a day, time, prayer or weather rule, so it shows more often than the normal messages while it
 * is due. Its first and last days don't count: a notice that runs for a month is a normal message.
 */
export const isConditional = ({ conditions }: { conditions: ConditionData[] }) =>
  conditions.some(condition => condition.type !== 'normal' && !(condition.type === 'day' && WEEKDAYS.every(day => condition.entries.includes(day))))

/** False for a message the display skips because something in it is missing or unreadable. */
export const isShowable = (message: Message) => isValidMessage(message) && message.conditions.every(isValidCondition)

// ---------- In words ----------

export const KIND_NAMES = { other: 'Announcement', quran: 'Qur’an', hadith: 'Hadith' }

export function messageText(message: MessageData): { arabic: string; english: string } {
  const content = message[message.sourceType]
  const read = (text: unknown) => (typeof text === 'string' ? text.trim() : '')
  return { arabic: read(content?.arabicText), english: read(content?.englishText) }
}

/** "Al-Hijr 15:49" or "Sahih al-Bukhari 1032"; nothing for an announcement. */
export function messageReference({ sourceType, quran, hadith }: MessageData): string {
  if (sourceType === 'quran' && quran?.surah) return formatVerseReference(quran.surah, quran.startAyah, quran.endAyah)
  if (sourceType === 'hadith' && hadith) return [hadith.author?.trim(), hadith.number].filter(Boolean).join(' ')
  return ''
}

const list = (items: string[], word = 'and') => new Intl.ListFormat('en-GB', { type: word === 'and' ? 'conjunction' : 'disjunction' }).format(items)

function shortDate(iso: string, today: string) {
  const year = iso.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`))
}

const WHEN = { before: 'before', after: 'after', both: 'before and after' }

export interface PrayerGroup { when: PrayerEntry['when']; duration: number; names: string[] }

/** One saved entry per prayer, put together where the timing is the same. */
export function groupPrayers(entries: PrayerEntry[]): PrayerGroup[] {
  const groups: PrayerGroup[] = []
  for (const { when, duration, name } of entries) {
    const group = groups.find(item => item.when === when && item.duration === duration)
    if (group) group.names.push(name)
    else groups.push({ when, duration, names: [name] })
  }
  return groups
}

function describeCondition(condition: ConditionData): string {
  if (condition.type === 'normal') return ''
  const nothing = { day: 'days', time: 'times', prayer: 'prayers', weather: 'weather' }
  if (!condition.entries?.length) return `never (no ${nothing[condition.type]} chosen)`
  switch (condition.type) {
    case 'day': {
      const days = WEEKDAYS.filter(day => condition.entries.includes(day))
      return days.length === 7 ? 'every day' : `${list(days.map(day => `${day}s`))}`
    }
    case 'time':
      return list(condition.entries.map(({ from, to }) => `${from} to ${to}`))
    case 'prayer':
      return list(groupPrayers(condition.entries).map(({ when, duration, names }) =>
        `${duration} min ${WHEN[when]} ${PRAYERS.every(prayer => names.includes(prayer)) ? 'every prayer' : list(names)}`))
    case 'weather':
      return `when ${list(condition.entries.map(entry => WEATHER.find(({ name }) => name === entry.weather)?.words ?? `the weather is ${entry.weather}`), 'or')}`
  }
}

/** The rules in plain words: "Always", "Fridays, 13:00 to 14:00", "When it rains, until 13 Feb". */
export function describeRules({ conditions, startDate, endDate }: Pick<Message, 'conditions' | 'startDate' | 'endDate'>, today: string): string {
  const parts = conditions.map(describeCondition).filter(Boolean)
  if (startDate && startDate === endDate) parts.push(`on ${shortDate(startDate, today)}`)
  else if (startDate && endDate) parts.push(`${shortDate(startDate, today)} to ${shortDate(endDate, today)}`)
  else if (startDate) parts.push(`from ${shortDate(startDate, today)}`)
  else if (endDate) parts.push(`until ${shortDate(endDate, today)}`)
  if (parts.length === 0) return 'Always'
  const text = parts.find(part => part.startsWith('never')) ?? parts.join(', ')
  return text[0].toUpperCase() + text.slice(1)
}

/** The same as a sentence: "Shows on Fridays, 13:00 to 14:00". */
export function rulesSentence(message: Parameters<typeof describeRules>[0], today: string): string {
  const rules = describeRules(message, today)
  if (rules.startsWith('Never')) return rules.replace('Never', 'Never shows')
  if (/^\w+day/.test(rules)) return `Shows on ${rules}`
  if (/^\d+ min /.test(rules)) return `Shows for ${rules}`
  if (/^\d/.test(rules)) return `Shows from ${rules}`
  return `Shows ${rules[0].toLowerCase()}${rules.slice(1)}`
}
