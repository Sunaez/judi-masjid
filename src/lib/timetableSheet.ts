// Reads the masjid's Google Sheet (published as CSV) for the prayer times editor. Nothing is saved
// here: the editor shows what differs and the admin decides.
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { hasAnyTime, isRealDateKey } from '@/lib/prayerTimeChecks'
import { parseQuickTime, type DayTimes } from '@/lib/timetableGrid'

export const SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQfoFEcprp-CYQjw40GrjdNWToUSvv10TjQzpw30vPkpLdwLz5NSeKKhNlsseeAkWR5wBAZLnzNpDcq/pub?output=csv'

export interface SheetTimes {
  /** By date (DD/MM/YYYY). Days with no times are left out. */
  days: Record<string, DayTimes>
  /** Rows that could not be read, e.g. `Row 12: "32/01/2027" is not a date (use DD/MM/YYYY)`. */
  skipped: string[]
}

/** Columns: date, then the ten times in the editor's order. The first row is headings. */
export function parseSheet(csv: string): SheetTimes {
  const sheet: SheetTimes = { days: {}, skipped: [] }
  csv.split(/\r?\n/).slice(1).forEach((line, index) => {
    const row = line.split(',').map(cell => cell.trim().replace(/^"(.*)"$/, '$1'))
    if (row.every(cell => !cell)) return // A blank line isn't a mistake
    const rowNumber = index + 2 // As numbered in the spreadsheet, after the header
    const date = row[0].replace(/^(\d)\//, '0$1/').replace(/\/(\d)\//, '/0$1/')
    if (row.length <= PRAYER_TIME_KEYS.length) sheet.skipped.push(`Row ${rowNumber}: some columns are missing`)
    else if (!isRealDateKey(date)) sheet.skipped.push(`Row ${rowNumber}: "${row[0]}" is not a date (use DD/MM/YYYY)`)
    else {
      const times = Object.fromEntries(PRAYER_TIME_KEYS.map((key, column) => [key, parseQuickTime(row[column + 1], key)])) as DayTimes
      if (hasAnyTime(times)) sheet.days[date] = times
    }
  })
  return sheet
}

export async function fetchSheet(): Promise<SheetTimes> {
  const response = await fetch(SHEET_CSV_URL, { cache: 'no-store' })
  if (!response.ok) throw new Error(`The spreadsheet could not be read (status ${response.status})`)
  return parseSheet(await response.text())
}
