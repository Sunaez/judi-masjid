'use client'

import { useEffect, useState } from 'react'
import { fetchSheet, type SheetTimes } from '@/lib/timetableSheet'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { monthOfDate, sameTime, type CellChange, type TimeKey } from '@/lib/timetableGrid'

interface SheetImportProps {
  /** The month being edited; ticked first. */
  month: string
  /** Months before this one are over and aren't offered. */
  firstMonth: string
  monthName: (month: string) => string
  loadMonths: (months: string[]) => Promise<void>
  valueOf: (date: string, key: TimeKey) => string
  onImport: (changes: CellChange[]) => void
  onCancel: () => void
}
interface MonthDifference { month: string; changes: CellChange[]; newDays: number; changedDays: number }

/** What the sheet has that the editor doesn't, by month. Blank cells in the sheet change nothing. */
function compare(sheet: SheetTimes, firstMonth: string, valueOf: SheetImportProps['valueOf']): MonthDifference[] {
  const months = new Map<string, MonthDifference>()
  const sortable = (date: string) => date.split('/').reverse().join('')
  for (const date of Object.keys(sheet.days).sort((a, b) => sortable(a).localeCompare(sortable(b)))) {
    const month = monthOfDate(date)
    if (month < firstMonth) continue
    const entry = months.get(month) ?? { month, changes: [], newDays: 0, changedDays: 0 }
    const changes = PRAYER_TIME_KEYS.map(key => ({ date, key, value: sheet.days[date][key] })).filter(({ key, value }) => value && !sameTime(value, valueOf(date, key)))
    if (changes.length > 0) {
      if (PRAYER_TIME_KEYS.some(key => valueOf(date, key))) entry.changedDays++
      else entry.newDays++
    }
    entry.changes.push(...changes)
    months.set(month, entry)
  }
  return [...months.values()]
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

export default function SheetImport({ month, firstMonth, monthName, loadMonths, valueOf, onImport, onCancel }: SheetImportProps) {
  const [result, setResult] = useState<{ months: MonthDifference[]; skipped: string[]; lastMonth: string | null } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [chosen, setChosen] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const sheet = await fetchSheet()
        await loadMonths([...new Set(Object.keys(sheet.days).map(monthOfDate))].filter(item => item >= firstMonth))
        if (cancelled) return
        const months = compare(sheet, firstMonth, valueOf)
        const different = months.filter(({ changes }) => changes.length > 0).map(item => item.month)
        setResult({ months, skipped: sheet.skipped, lastMonth: Object.keys(sheet.days).map(monthOfDate).sort().at(-1) ?? null })
        setChosen(different.includes(month) ? [month] : different.slice(0, 1))
      } catch (error) {
        console.error('Could not read the spreadsheet:', error)
        if (!cancelled) setFailed(true)
      }
    })()
    return () => { cancelled = true }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps -- compared once per read

  const changes = result?.months.filter(item => chosen.includes(item.month)).flatMap(item => item.changes) ?? []
  const nothingNew = result?.months.every(item => item.changes.length === 0)

  return (
    <div>
      {failed ? (
        <div role="alert" className="admin-empty">
          <strong>The spreadsheet could not be read</strong>
          Check your connection, and that the sheet is still published to the web. You can also copy the cells in the sheet and paste them into the editor.
          <div className="mt-4"><button type="button" className="aero-button aero-button-secondary" onClick={() => { setFailed(false); setAttempt(count => count + 1) }}>Try again</button></div>
        </div>
      ) : !result ? (
        <div className="admin-loading" role="status">Reading the spreadsheet...</div>
      ) : (
        <>
          {result.months.length === 0 ? (
            <div className="admin-empty">
              <strong>{result.lastMonth ? `The spreadsheet's times stop at ${monthName(result.lastMonth)}` : 'The spreadsheet has no times'}</strong>
              Only its first published tab is read, so new months need to be there. You can also copy cells from any sheet and paste them into the editor.
            </div>
          ) : (
            <>
              <p className="admin-editor-note">
                {nothingNew ? 'Everything in the spreadsheet is already here.' : 'Choose the months to bring in. They appear in the editor for you to check; nothing is saved until you press Save.'}
              </p>
              <ul className="admin-timetable-list">
                {result.months.map(({ month: item, changes: cells, newDays, changedDays }) => (
                  <li key={item} className="admin-timetable-row">
                    <label className="flex flex-1 items-center gap-4">
                      <input type="checkbox" className="h-5 w-5" disabled={cells.length === 0} checked={chosen.includes(item)}
                        onChange={event => setChosen(event.target.checked ? [...chosen, item] : chosen.filter(other => other !== item))} />
                      <strong className="text-sm">{monthName(item)}</strong>
                      <span className="ml-auto text-sm text-[var(--text-muted)]">
                        {cells.length === 0 ? 'Already the same' : [newDays && plural(newDays, 'new day'), changedDays && `${plural(changedDays, 'day')} with different times`].filter(Boolean).join(', ')}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.skipped.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-bold text-[var(--admin-danger)]">Rows that could not be read, so they are left out</p>
              <ul className="admin-problem-list">{result.skipped.map(line => <li key={line}>{line}</li>)}</ul>
            </div>
          )}
        </>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className="aero-button aero-button-secondary" onClick={onCancel}>{nothingNew ? 'Close' : 'Cancel'}</button>
        {!nothingNew && <button type="button" className="aero-button" disabled={changes.length === 0} onClick={() => onImport(changes)}>Bring in {changes.length > 0 ? plural(changes.length, 'time') : 'times'}</button>}
      </div>
    </div>
  )
}
