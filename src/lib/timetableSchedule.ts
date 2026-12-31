// Which timetable image is shown on which day. Each one covers a first and last day (London
// dates, YYYY-MM-DD), so the website changes over by itself at midnight. Shared by the admin
// upload form, the server and the public page.
import { getIslamicDateParts } from '@/lib/islamicDate'
import { mosqueDateKey } from '@/lib/mosqueClock'

export type TimetableKind = 'month' | 'ramadan' | 'custom'
export interface TimetablePeriod {
  kind: TimetableKind
  startDate: string
  endDate: string
}

const RAMADAN = 9
/** From this day of the month, a new upload is taken to be for next month. */
const NEXT_MONTH_FROM_DAY = 16
/** How long before Ramadan its timetable is offered in the admin. */
export const RAMADAN_OFFER_DAYS = 45
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const DAY_MS = 86_400_000

const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10)
export const addDays = (iso: string, days: number) => toIso(toTime(iso) + days * DAY_MS)

/** Today at the masjid, as YYYY-MM-DD. */
export const mosqueToday = (now: Date = new Date()) => mosqueDateKey(now).split('/').reverse().join('-')

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toTime(value)) && toIso(toTime(value)) === value
}

export const covers = (period: TimetablePeriod, day: string) => period.startDate <= day && day <= period.endDate
export const samePeriod = (a: TimetablePeriod, b: TimetablePeriod) => a.startDate === b.startDate && a.endDate === b.endDate

/** A new upload for `next` takes the place of `old`: the same days, or the same Ramadan with its dates adjusted. */
export const isReplacedBy = (old: TimetablePeriod, next: TimetablePeriod) =>
  samePeriod(old, next) || (old.kind === 'ramadan' && next.kind === 'ramadan' && old.startDate <= next.endDate && next.startDate <= old.endDate)

/** `month` is 1-12; 13 is January of the next year. */
export function monthPeriod(year: number, month: number): TimetablePeriod {
  return { kind: 'month', startDate: toIso(Date.UTC(year, month - 1, 1)), endDate: toIso(Date.UTC(year, month, 0)) }
}

/** The calendar month containing `day`, or `offset` months after it. */
export function monthOf(day: string, offset = 0): TimetablePeriod {
  const [year, month] = day.split('-').map(Number)
  return monthPeriod(year, month + offset)
}

const isRamadan = (iso: string) => getIslamicDateParts(new Date(toTime(iso) + DAY_MS / 2))?.month === RAMADAN

/** The Ramadan in progress on `day`, or the next one, by the calculated calendar the site uses. */
export function nextRamadan(day: string): TimetablePeriod {
  let start = day
  if (isRamadan(day)) {
    while (isRamadan(addDays(start, -1))) start = addDays(start, -1)
  } else {
    // Steps shorter than Ramadan can't jump over it.
    while (!isRamadan(start)) start = addDays(start, 20)
    while (isRamadan(addDays(start, -1))) start = addDays(start, -1)
  }
  let end = addDays(start, 28)
  while (isRamadan(addDays(end, 1))) end = addDays(end, 1)
  return { kind: 'ramadan', startDate: start, endDate: end }
}

/** "February 2027 timetable", "Ramadan 2027 timetable" or "1 Feb to 14 Feb 2027 timetable". */
export function periodName(period: TimetablePeriod): string {
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(toTime(iso)))
  if (period.kind === 'ramadan') return `Ramadan ${period.startDate.slice(0, 4)}`
  if (period.kind === 'month') return format(period.startDate, { month: 'long', year: 'numeric' })
  return `${format(period.startDate, { day: 'numeric', month: 'short' })} to ${format(period.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

/** Days between `day` and the period; 0 while it is running. */
const distance = (period: TimetablePeriod, day: string) =>
  covers(period, day) ? 0 : Math.min(Math.abs(toTime(period.startDate) - toTime(day)), Math.abs(toTime(period.endDate) - toTime(day)))

/**
 * The period a file name or label mentions: "Feb 2027.jpg", "02-2027.jpg", "R-2027.jpg",
 * "Ramadan.png". Without a year, the nearest one to `today` is used, or null if `today` is not
 * given. Full dates (as in "WhatsApp Image 2026-12-28 at 18.22") say when a file was made, not
 * what it is for, so they are ignored.
 */
export function periodFromText(text: string, today?: string): TimetablePeriod | null {
  const words = text.toLowerCase()
    .replace(/\.(jpe?g|png)$/, '')
    .replace(/\d{4}[-_. ]\d{1,2}[-_. ]\d{1,2}(?!\d)|(?<!\d)\d{1,2}[-_. ]\d{1,2}[-_. ]\d{4}|\d{8,}/g, ' ')
  const year = Number(words.match(/(?<!\d)(20\d{2})(?!\d)/)?.[1]) || null
  const pick = (forYear: (year: number) => TimetablePeriod): TimetablePeriod | null => {
    if (year) return forYear(year)
    if (!today) return null
    const thisYear = Number(today.slice(0, 4))
    return [thisYear - 1, thisYear, thisYear + 1].map(forYear).sort((a, b) => distance(a, today) - distance(b, today))[0]
  }

  if (/ramad[ah]+n|ramzan/.test(words) || /^\s*r[-_ ]?20\d{2}\s*$/.test(words)) return pick(y => nextRamadan(`${y}-01-01`))
  const name = words.match(/(?<![a-z])(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)([a-z]*)/g)
    ?.map(word => MONTHS.findIndex(month => month.startsWith(word) || (word === 'sept' && month === 'september')))
    .find(index => index >= 0)
  if (name !== undefined) return pick(y => monthPeriod(y, name + 1))
  const numeric = words.match(/(?<!\d)(0?[1-9]|1[0-2])[-_. ](20\d{2})(?!\d)/) ?? words.match(/(?<!\d)(20\d{2})[-_. ](0?[1-9]|1[0-2])(?!\d)/)
  if (!numeric) return null
  const [a, b] = [Number(numeric[1]), Number(numeric[2])]
  return a > 12 ? monthPeriod(a, b) : monthPeriod(b, a)
}

/** The period a new upload is most likely for. `taken` are the periods that already have one. */
export function guessPeriod(fileName: string, today: string, taken: TimetablePeriod[]): TimetablePeriod {
  const named = periodFromText(fileName, today)
  if (named) return named
  const thisMonth = monthOf(today)
  const nextMonth = monthOf(today, 1)
  const late = Number(today.slice(8)) >= NEXT_MONTH_FROM_DAY
  const [likely, other] = late ? [nextMonth, thisMonth] : [thisMonth, nextMonth]
  const has = (period: TimetablePeriod) => taken.some(existing => samePeriod(existing, period))
  return has(likely) && !has(other) ? other : likely
}

export interface ScheduleFields {
  kind?: unknown
  startDate?: unknown
  endDate?: unknown
  label?: unknown
  originalName?: unknown
}

/** A saved timetable's days. Uploads from before scheduling are read from their label or file name. */
export function periodOf(record: ScheduleFields): TimetablePeriod | null {
  if (isIsoDate(record.startDate) && isIsoDate(record.endDate)) {
    const kind = record.kind === 'ramadan' || record.kind === 'custom' ? record.kind : 'month'
    return { kind, startDate: record.startDate, endDate: record.endDate }
  }
  for (const text of [record.label, record.originalName]) {
    const period = typeof text === 'string' ? periodFromText(text) : null
    if (period) return period
  }
  return null
}

const PRIORITY: Record<TimetableKind, number> = { ramadan: 0, custom: 1, month: 2 }

/**
 * What visitors see on `day`: the Ramadan timetable during Ramadan (with the month's as `also`),
 * otherwise the month's. `timetables` are newest first, so a re-upload wins. Never another month's.
 */
export function pickTimetables<T extends TimetablePeriod>(timetables: T[], day: string): { main: T | null; also: T | null } {
  const current = timetables.filter(timetable => covers(timetable, day)).sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind])
  const main = current[0] ?? null
  const also = main?.kind === 'ramadan' ? current.find(timetable => timetable.kind !== 'ramadan') ?? null : null
  return { main, also }
}
