// The prayer times grid: reading typed times, moving, copying, pasting and filling.
// Pure functions: no React, no Firestore.
import type { RawPrayerTimes } from '@/app/FetchPrayerTimes'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'

export type TimeKey = keyof RawPrayerTimes
export type DayTimes = Record<TimeKey, string>
export interface CellChange {
  /** DD/MM/YYYY */
  date: string
  key: TimeKey
  value: string
}
export interface CellPosition { row: number; col: number }
export interface CellBlock { top: number; bottom: number; left: number; right: number }

export const blankDay = () => Object.fromEntries(PRAYER_TIME_KEYS.map(key => [key, ''])) as DayTimes

const AFTERNOON_KEYS: TimeKey[] = ['asrStart', 'asrJamaat', 'maghrib', 'ishaStart', 'ishaJamaat']
const DHUHR_KEYS: TimeKey[] = ['dhuhrStart', 'dhuhrJamaat']

/**
 * A typed or pasted time → "H:MM" (24-hour). "630" is 6:30, and "815" in Asr, Maghrib or Isha is
 * 20:15. Anything that isn't a time is returned as typed, so it can be marked rather than lost.
 */
export function parseQuickTime(text: string, key: TimeKey): string {
  const typed = text.trim()
  const match = typed.toLowerCase().replace(/\s+/g, '').match(/^(\d{1,2})(?:[:.](\d{2})(?::\d{2})?|(\d{2}))?([ap]m?)?$/)
  if (!match) return typed
  let hour = Number(match[1])
  const minutes = match[2] ?? match[3] ?? '00'
  if (hour > 23 || Number(minutes) > 59) return typed
  const suffix = match[4]?.[0]
  if (suffix) {
    if (hour > 12) return typed
    hour = (hour % 12) + (suffix === 'p' ? 12 : 0)
  } else if ((AFTERNOON_KEYS.includes(key) && hour >= 1 && hour < 12) || (DHUHR_KEYS.includes(key) && hour >= 1 && hour < 6)) {
    hour += 12
  }
  return `${hour}:${minutes}`
}

/** "06:30" and "6:30" are the same time. */
export const sameTime = (a: string, b: string) => a.replace(/^0(?=\d:)/, '') === b.replace(/^0(?=\d:)/, '')

/** Every date (DD/MM/YYYY) in a "YYYY-MM" month. */
export function monthDates(month: string): string[] {
  const [year, number] = month.split('-').map(Number)
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return Array.from({ length: days }, (_, index) => `${String(index + 1).padStart(2, '0')}/${String(number).padStart(2, '0')}/${year}`)
}

/** The "YYYY-MM" month of a DD/MM/YYYY date. */
export const monthOfDate = (date: string) => `${date.slice(6)}-${date.slice(3, 5)}`

export function shiftMonth(month: string, offset: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7)
}

// ---------- Moving ----------

export const blockOf = (a: CellPosition, b: CellPosition): CellBlock => ({
  top: Math.min(a.row, b.row), bottom: Math.max(a.row, b.row), left: Math.min(a.col, b.col), right: Math.max(a.col, b.col),
})

/** The next (or previous) cell, carrying on to the next row; null past either end of the grid. */
export function tabFrom({ row, col }: CellPosition, step: 1 | -1, rows: number, cols: number): CellPosition | null {
  const index = row * cols + col + step
  return index < 0 || index >= rows * cols ? null : { row: Math.floor(index / cols), col: index % cols }
}

/** Ctrl+arrow: to the end of the filled run, or on to the next filled cell, or to the edge. */
export function jumpFrom(from: CellPosition, rowStep: number, colStep: number, rows: number, cols: number, isFilled: (position: CellPosition) => boolean): CellPosition {
  const next = ({ row, col }: CellPosition): CellPosition | null => {
    const position = { row: row + rowStep, col: col + colStep }
    return position.row < 0 || position.row >= rows || position.col < 0 || position.col >= cols ? null : position
  }
  let here = from
  let ahead = next(here)
  const inRun = isFilled(here) && ahead !== null && isFilled(ahead)
  while (ahead) {
    if (inRun && !isFilled(ahead)) break
    here = ahead
    if (!inRun && isFilled(here)) break
    ahead = next(here)
  }
  return here
}

// ---------- Copy, paste, fill ----------

type ValueOf = (date: string, key: TimeKey) => string

/** Every cell of a block set to one value ('' clears it). */
export function setBlock({ top, bottom, left, right }: CellBlock, dates: string[], value: string): CellChange[] {
  return dates.slice(top, bottom + 1).flatMap(date =>
    PRAYER_TIME_KEYS.slice(left, right + 1).map(key => ({ date, key, value: parseQuickTime(value, key) })))
}

/** A block as spreadsheets copy it: tabs between columns, line breaks between rows. */
export function copyBlock({ top, bottom, left, right }: CellBlock, dates: string[], valueOf: ValueOf): string {
  return dates.slice(top, bottom + 1).map(date => PRAYER_TIME_KEYS.slice(left, right + 1).map(key => valueOf(date, key)).join('\t')).join('\n')
}

/** Rows below the block (down to `lastRow`) repeat it from its top. */
export function fillBelow({ top, bottom, left, right }: CellBlock, lastRow: number, dates: string[], valueOf: ValueOf): CellChange[] {
  const height = bottom - top + 1
  return dates.slice(bottom + 1, lastRow + 1).flatMap((date, index) =>
    PRAYER_TIME_KEYS.slice(left, right + 1).map(key => ({ date, key, value: valueOf(dates[top + (index % height)], key) })))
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

const isHeading = (line: string[]) => line.some(Boolean) && !line.some(cell => /\d/.test(cell))

export interface PastePlan {
  changes: CellChange[]
  /** The cells pasted into, when the block was placed at the chosen cell. */
  block: CellBlock | null
  /** Copied cells that had nowhere to go: past the last row or column, or a date not shown. */
  skipped: number
}

/**
 * Where each pasted cell goes. Normally the block starts at the selection's first cell, and headings
 * above it are left out. If its first column is dates, each row goes to its own date instead.
 * One copied cell fills the whole selection.
 */
export function planPaste(text: string, dates: string[], selection: CellBlock): PastePlan {
  const cells = parseClipboard(text)
  if (cells.length === 1 && cells[0].length === 1) {
    return { changes: setBlock(selection, dates, cells[0][0]), block: selection, skipped: 0 }
  }
  const plan: PastePlan = { changes: [], block: null, skipped: 0 }
  const byDate = cells.some(row => row.length > 1 && toDateKey(row[0]))
  if (!byDate) while (cells.length > 1 && isHeading(cells[0])) cells.shift()
  cells.forEach((line, offset) => {
    const date = byDate ? toDateKey(line[0]) : dates[selection.top + offset]
    if (byDate && !date) return
    const values = byDate ? line.slice(1) : line
    values.forEach((value, column) => {
      const key = PRAYER_TIME_KEYS[(byDate ? 0 : selection.left) + column]
      if (key && date && dates.includes(date)) plan.changes.push({ date, key, value: parseQuickTime(value, key) })
      else if (value) plan.skipped++
    })
  })
  if (!byDate) {
    plan.block = {
      top: selection.top, bottom: Math.min(dates.length, selection.top + cells.length) - 1,
      left: selection.left, right: Math.min(PRAYER_TIME_KEYS.length, selection.left + Math.max(...cells.map(line => line.length))) - 1,
    }
  }
  return plan
}
