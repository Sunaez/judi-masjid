// Pasting into, and filling out, the prayer times grid. Pure functions: no React, no Firestore.
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'

type TimeKey = keyof RawPrayerTimes
export interface GridEdit {
  /** Position in the list of dates given to planPaste. */
  row: number
  key: TimeKey
  value: string
}
export interface PastePlan {
  edits: GridEdit[]
  /** Copied cells that had nowhere to go: past the last row or column, or a date not shown. */
  skipped: number
}

/** Copied spreadsheet cells as rows of cells. Blank cells are kept, so later ones stay on their own row. */
export function parseClipboard(text: string): string[][] {
  // Spreadsheets end the copied block with one line break; it isn't another (blank) row.
  return text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(line => line.split('\t').map(cell => cell.trim()))
}

/** "1/2/2027" or "01/02/2027" → "01/02/2027"; anything else → null. */
function toDateKey(cell: string): string | null {
  const match = cell.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return match ? `${match[1].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[3]}` : null
}

/**
 * Where each pasted cell goes. Normally the block starts at the chosen cell. If its first column
 * is dates, each row goes to its own date instead, and rows without a date (headings) are ignored.
 */
export function planPaste(text: string, dates: string[], startRow: number, startKey: TimeKey): PastePlan {
  const cells = parseClipboard(text)
  const plan: PastePlan = { edits: [], skipped: 0 }
  const byDate = cells.some(row => row.length > 1 && toDateKey(row[0]))
  cells.forEach((line, offset) => {
    const date = byDate ? toDateKey(line[0]) : null
    if (byDate && !date) return
    const row = byDate ? dates.indexOf(date!) : startRow + offset
    const values = byDate ? line.slice(1) : line
    const firstColumn = byDate ? 0 : PRAYER_TIME_KEYS.indexOf(startKey)
    values.forEach((value, column) => {
      const key = PRAYER_TIME_KEYS[firstColumn + column]
      if (key && row >= 0 && row < dates.length) plan.edits.push({ row, key, value })
      else if (value) plan.skipped++
    })
  })
  return plan
}

const toUtc = (key: string) => { const [day, month, year] = key.split('/').map(Number); return Date.UTC(year, month - 1, day) }
const toKey = (time: number) => {
  const date = new Date(time)
  return `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`
}
const DAY_MS = 86_400_000

/** The next calendar day (DD/MM/YYYY). */
export const nextDateKey = (key: string) => toKey(toUtc(key) + DAY_MS)

/**
 * Dates to offer as blank rows in a year: every missing day from today (or 1 January) until
 * `extraDays` after the last stored day.
 */
export function blankDates(year: number, storedDates: string[], today: string, extraDays = 31): string[] {
  const stored = new Set(storedDates)
  const start = Math.max(Date.UTC(year, 0, 1), toUtc(today))
  const lastStored = Math.max(start - DAY_MS, ...storedDates.map(toUtc))
  const end = Math.min(Date.UTC(year, 11, 31), lastStored + extraDays * DAY_MS)
  const dates: string[] = []
  for (let time = start; time <= end; time += DAY_MS) if (!stored.has(toKey(time))) dates.push(toKey(time))
  return dates
}
