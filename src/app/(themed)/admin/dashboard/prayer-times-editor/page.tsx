'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, FileSpreadsheet, Redo2, Save, Undo2, Wand2 } from 'lucide-react'
import { getIslamicDateParts } from '@/lib/islamicDate'
import { mosqueDateKey, mosqueNoonForKey } from '@/lib/mosqueClock'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { findJumps, findTimeProblems, hasAnyTime, TIME_LABELS, type DateProblems, type TimeProblem } from '@/lib/prayerTimeChecks'
import { monthDates, monthOfDate, shiftMonth, type CellChange, type TimeKey } from '@/lib/timetableGrid'
import AdminDialog from '../../AdminComponents/AdminDialog'
import { useNow } from '../useTodaysTimes'
import Notification from '../DashBoardComponents/Notification'
import DayForm from './DayForm'
import FillJamaat from './FillJamaat'
import SheetImport from './SheetImport'
import TimesGrid, { type GridDay, type TimesGridHandle } from './TimesGrid'
import { useTimesEditor, type Conflict } from './useTimesEditor'

const MAX_LISTED = 10
const RAMADAN_MONTH = 9
const PHONE = '(max-width: 699px)'
const MONTH_NAMES = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(Date.UTC(2027, month, 1)))
const monthName = (month: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`))
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const sortable = (date: string) => date.split('/').reverse().join('')
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'Europe/London' }).format(mosqueNoonForKey(date))

function describeDay(date: string, today: string): GridDay {
  const weekday = format(date, { weekday: 'short' })
  const hijri = getIslamicDateParts(mosqueNoonForKey(date))
  return {
    date,
    name: `${weekday} ${Number(date.slice(0, 2))}`,
    fullName: format(date, { weekday: 'long', day: 'numeric', month: 'long' }),
    hijri: hijri?.month === RAMADAN_MONTH ? `Ram ${hijri.day}` : null,
    isToday: date === today,
    isFriday: weekday === 'Fri',
  }
}

/** One line for a day; several missing times are counted instead of listed. */
function summarise(problems: TimeProblem[]): string[] {
  const missing = problems.filter(({ message }) => message.endsWith('is missing'))
  if (missing.length <= 2) return problems.map(({ message }) => message)
  return [`${missing.length} times are missing`, ...problems.filter(problem => !missing.includes(problem)).map(({ message }) => message)]
}

function useIsPhone() {
  const [isPhone, setIsPhone] = useState(false)
  useEffect(() => {
    const query = window.matchMedia?.(PHONE)
    if (!query) return
    const update = () => setIsPhone(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return isPhone
}

type Dialog = { kind: 'jamaat' } | { kind: 'sheet' } | { kind: 'discard' } | { kind: 'check'; problems: DateProblems[] } | { kind: 'conflicts'; conflicts: Conflict[] }

export default function PrayerTimesEditorPage() {
  const editor = useTimesEditor()
  const { saved, edits, restoredDays, loadMonths, valueOf, savedValue, timesOf, change, undo, redo, discard, save } = editor
  const today = mosqueDateKey(useNow())
  // The month most likely to need work: next month from the 16th, as for timetable images.
  const [month, setMonth] = useState(() => shiftMonth(monthOfDate(today), Number(today.slice(0, 2)) > 15 ? 1 : 0))
  const [failedMonth, setFailedMonth] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [active, setActive] = useState<{ date: string; key: TimeKey } | null>(null)
  const isPhone = useIsPhone()
  const grid = useRef<TimesGridHandle>(null)
  /** A cell to show once its month is on screen (after undo). */
  const pending = useRef<{ date: string; key: TimeKey } | null>(null)

  const unsavedDates = Object.keys(edits)
  const unsavedMonths = new Set(unsavedDates.map(monthOfDate))
  const isLoaded = Boolean(saved[month])
  const [year, monthNumber] = month.split('-').map(Number)

  // The month before is needed too: its last days are compared with the 1st, and its jama'at times carry on.
  const needed = [...new Set([month, ...unsavedMonths].flatMap(item => [shiftMonth(item, -1), item]))].sort().join()
  const load = useCallback(async () => {
    setFailedMonth(null)
    try {
      await loadMonths(needed.split(','))
    } catch {
      setFailedMonth(month)
    }
  }, [loadMonths, needed, month])
  useEffect(() => { void load() }, [load])

  // The rest of the year follows, for the marks on the tabs. Without it the tabs just have no marks.
  useEffect(() => {
    if (!isLoaded) return
    loadMonths(MONTH_NAMES.map((_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)).catch(() => {})
  }, [isLoaded, loadMonths, year])

  /** How many days of a month still need a time, from today on; null until it is loaded. */
  const missingDays = useMemo(() => Object.fromEntries(MONTH_NAMES.map((_, index) => {
    const item = `${year}-${String(index + 1).padStart(2, '0')}`
    if (!saved[item]) return [item, null]
    const dates = monthDates(item)
    const timesIn = (date: string) => PRAYER_TIME_KEYS.filter(key => edits[date]?.[key]?.value ?? saved[item][date]?.[key]).length
    const isMissing = (date: string) => timesIn(date) < PRAYER_TIME_KEYS.length
    const coming = dates.filter(date => sortable(date) >= sortable(today))
    // A past month is only marked when it is complete; there is nothing left to do in it.
    if (coming.length === 0) return [item, dates.some(isMissing) ? null : { missing: 0, isEmpty: false }]
    return [item, { missing: coming.filter(isMissing).length, isEmpty: !dates.some(timesIn) }]
  })) as Record<string, { missing: number; isEmpty: boolean } | null>, [saved, edits, year, today])

  useEffect(() => {
    if (unsavedDates.length === 0) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsavedDates.length])

  const days = useMemo(() => monthDates(month).map(date => describeDay(date, today)), [month, today])

  // Every doubtful time in the loaded months, by date. Empty days are not marked.
  const problems = useMemo(() => {
    const dates = [...new Set([...Object.values(saved).flatMap(Object.keys), ...Object.keys(edits)])].sort((a, b) => sortable(a).localeCompare(sortable(b)))
    const filled = dates.map(date => ({ date, times: timesOf(date) })).filter(({ times }) => hasAnyTime(times))
    const jumps = findJumps(filled)
    return new Map(filled.map(({ date, times }) => [date, [...findTimeProblems(times), ...(jumps.get(date) ?? [])]]))
  }, [saved, edits, timesOf])

  const problemOf = (date: string, key: TimeKey) => {
    const messages = (problems.get(date) ?? [])
      .filter(({ fields }) => fields.includes(key))
      // A day still being filled in has gaps; those are listed on Save instead.
      .filter(({ message }) => !(edits[date] && message.endsWith('is missing')))
      .map(({ message }) => message)
    return messages.length > 0 ? messages.join('. ') : undefined
  }
  const isUnsaved = (date: string, key: TimeKey) => Boolean(edits[date]?.[key])
  const toCheck = isLoaded ? days.flatMap(({ date }) => PRAYER_TIME_KEYS.filter(key => problemOf(date, key)).map(key => ({ date, key }))) : []

  // ---------- Actions ----------
  const show = (cell: { date: string; key: TimeKey }) => {
    if (monthOfDate(cell.date) === month && grid.current) grid.current.goTo(cell.date, cell.key)
    else {
      pending.current = cell
      setMonth(monthOfDate(cell.date))
    }
    setActive(cell)
  }
  useEffect(() => {
    if (!pending.current || !isLoaded) return
    grid.current?.goTo(pending.current.date, pending.current.key)
    pending.current = null
  }, [month, isLoaded])

  // "Edit" on the Today page opens this month, at today.
  const showToday = useRef(() => show({ date: today, key: 'fajrStart' }))
  useEffect(() => { if (new URLSearchParams(window.location.search).has('today')) showToday.current() }, [])

  const onActive = useCallback((date: string, key: TimeKey) => setActive(current => (current?.date === date && current.key === key ? current : { date, key })), [])

  const travel = (step: () => { date: string; key: TimeKey } | null) => {
    grid.current?.commit()
    const cell = step()
    if (cell) show(cell)
  }

  const nextToCheck = () => {
    const position = (cell: { date: string; key: TimeKey }) => sortable(cell.date) + PRAYER_TIME_KEYS.indexOf(cell.key)
    show(toCheck.find(cell => active && position(cell) > position(active)) ?? toCheck[0])
  }

  const onPasted = (count: number, skipped: number) => {
    // What was pasted can be seen; only what couldn't be needs saying.
    if (skipped > 0) setToast({ type: 'error', message: `Pasted ${plural(count, 'time')}. ${skipped} did not fit in this month, so they were left out.` })
  }

  const handleSave = async ({ checked = false, force = false } = {}) => {
    if (saving) return
    grid.current?.commit()
    // On a phone, a time is taken when its box loses focus.
    if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.day-form')) document.activeElement.blur()
    // A commit just above changes the times without a render, so save on the next one.
    saveRequest.current = { checked, force }
    requestSave(count => count + 1)
  }
  const saveRequest = useRef<{ checked: boolean; force: boolean } | null>(null)
  const [saveCount, requestSave] = useState(0)

  const runSave = async ({ checked, force }: { checked: boolean; force: boolean }) => {
    if (unsavedDates.length === 0) return
    setToast(null)
    if (!checked) {
      const doubtful = [...unsavedDates].sort((a, b) => sortable(a).localeCompare(sortable(b))).flatMap(date => {
        const messages = hasAnyTime(timesOf(date))
          ? summarise(problems.get(date) ?? [])
          : ['every time is blank, so this day will be removed']
        return messages.length > 0 ? [{ date, messages }] : []
      })
      if (doubtful.length > 0) {
        setDialog({ kind: 'check', problems: doubtful })
        return
      }
    }
    setSaving(true)
    try {
      const { conflicts, days: count } = await save(force)
      if (conflicts.length > 0) setDialog({ kind: 'conflicts', conflicts })
      else setToast({ type: 'success', message: count > 0 ? `Saved ${plural(count, 'day')}` : 'These times were already saved' })
    } catch (error) {
      console.error('Error saving prayer times:', error)
      setToast({ type: 'error', message: 'The times could not be saved. They are kept here; check your connection and try again.' })
    } finally {
      setSaving(false)
    }
  }
  useEffect(() => {
    const request = saveRequest.current
    saveRequest.current = null
    if (request) void runSave(request)
  }, [saveCount]) // eslint-disable-line react-hooks/exhaustive-deps

  const latestSave = useRef(handleSave)
  useEffect(() => { latestSave.current = handleSave })
  const hasDialog = dialog !== null
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 's') return
      event.preventDefault()
      if (!hasDialog) void latestSave.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasDialog])

  const activeDate = active && monthOfDate(active.date) === month ? active.date : days.find(day => day.isToday)?.date ?? days[0].date
  const activeProblem = active && isLoaded && monthOfDate(active.date) === month ? problemOf(active.date, active.key) : undefined
  const activeEdit = active ? edits[active.date]?.[active.key] : undefined
  const previousTime = (key: TimeKey) => [...monthDates(shiftMonth(month, -1))].reverse().map(date => valueOf(date, key)).find(Boolean) ?? ''
  const closeDialog = () => setDialog(null)
  const openDialog = (next: Dialog) => { setToast(null); setDialog(next) }

  return (
    <>
      <main id="admin-main" tabIndex={-1} className="admin-main admin-editor">
        <div className="editor-heading">
          <h1>{monthName(month)}</h1>
          <div className="editor-tools">
            <button type="button" onClick={() => travel(undo)} aria-label="Undo" title="Undo (Ctrl+Z)"><Undo2 size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => travel(redo)} aria-label="Redo" title="Redo (Ctrl+Y)"><Redo2 size={18} aria-hidden="true" /></button>
            <button type="button" disabled={!isLoaded} onClick={() => openDialog({ kind: 'jamaat' })}><Wand2 size={17} aria-hidden="true" /> Fill jama&apos;at</button>
            <button type="button" disabled={!isLoaded} onClick={() => openDialog({ kind: 'sheet' })}><FileSpreadsheet size={17} aria-hidden="true" /> Google Sheet</button>
            <button type="button" className="aero-button" disabled={saving || unsavedDates.length === 0} title="Save (Ctrl+S)" onClick={() => handleSave()}>
              <Save size={17} aria-hidden="true" /> {saving ? 'Saving...' : unsavedDates.length > 0 ? `Save (${plural(unsavedDates.length, 'day')})` : 'Saved'}
            </button>
          </div>
        </div>

        <nav className="month-tabs" aria-label="Month">
          <button type="button" onClick={() => setMonth(shiftMonth(month, -12))} aria-label={`Go to ${year - 1}`}><ChevronLeft size={18} aria-hidden="true" /></button>
          <strong>{year}</strong>
          <button type="button" onClick={() => setMonth(shiftMonth(month, 12))} aria-label={`Go to ${year + 1}`}><ChevronRight size={18} aria-hidden="true" /></button>
          <div>
            {MONTH_NAMES.map((name, index) => {
              const item = `${year}-${String(index + 1).padStart(2, '0')}`
              const unsaved = unsavedMonths.has(item)
              const mark = missingDays[item]
              const state = !mark ? '' : mark.missing === 0 ? ', complete' : mark.isEmpty ? ', empty' : `, ${plural(mark.missing, 'day')} to fill in`
              return (
                <button key={item} type="button" aria-current={index + 1 === monthNumber ? 'true' : undefined} data-unsaved={unsaved || undefined}
                  aria-label={`${monthName(item)}${state}${unsaved ? ', unsaved changes' : ''}`} onClick={() => setMonth(item)}>
                  <span>{name}{mark && <small>{mark.missing === 0 ? '✓' : mark.isEmpty ? '–' : mark.missing}</small>}</span>
                </button>
              )
            })}
          </div>
        </nav>

        {restoredDays > 0 && unsavedDates.length > 0 && (
          <p className="editor-restored" role="status">
            {plural(unsavedDates.length, 'day')} you had not saved {unsavedDates.length === 1 ? 'is' : 'are'} back, from last time ({[...unsavedMonths].sort().map(monthName).join(', ')}).
            <button type="button" onClick={() => setDialog({ kind: 'discard' })}>Discard</button>
          </p>
        )}

        {isLoaded ? (
          isPhone ? (
            <DayForm days={days} date={activeDate} onDate={date => setActive({ date, key: 'fajrStart' })} valueOf={valueOf} isUnsaved={isUnsaved} problemOf={problemOf} onChange={change} />
          ) : (
            <TimesGrid key={month} ref={grid} days={days} valueOf={valueOf} isUnsaved={isUnsaved} problemOf={problemOf} onChange={change} onPasted={onPasted}
              onUndo={() => travel(undo)} onRedo={() => travel(redo)} onActive={onActive} />
          )
        ) : failedMonth === month ? (
          <div className="admin-empty" role="alert">
            <strong>{monthName(month)} could not be loaded</strong>
            Check your connection.
            <div className="mt-4"><button type="button" className="aero-button aero-button-secondary" onClick={() => void load()}>Try again</button></div>
          </div>
        ) : (
          <div className="admin-loading" role="status">Loading {monthName(month)}...</div>
        )}

        {isLoaded && (
          <div className="editor-status">
            {!isPhone && (
              <p role="status" data-problem={activeProblem ? true : undefined}>
                {activeProblem ?? (activeEdit ? `Not saved yet. ${activeEdit.base ? `Was ${activeEdit.base}.` : 'Was empty.'}` : 'Type 630 for 6:30. In Asr, Maghrib and Isha, 815 becomes 20:15.')}
              </p>
            )}
            {toCheck.length > 0 && <button type="button" onClick={nextToCheck}>{plural(toCheck.length, 'time')} to check: show next</button>}
          </div>
        )}
        {!isPhone && (
          <details className="editor-keys">
            <summary>Keyboard shortcuts</summary>
            <dl>
              <div><dt>Arrows, Tab, Enter</dt><dd>Move. After Tabs, Enter starts the next row</dd></div>
              <div><dt>F2 or double-click</dt><dd>Edit part of a time. Esc cancels</dd></div>
              <div><dt>Shift + arrows, or drag</dt><dd>Select several</dd></div>
              <div><dt>Ctrl + C, X, V</dt><dd>Copy, cut and paste, also with Excel and Google Sheets</dd></div>
              <div><dt>Ctrl + D, or drag the corner</dt><dd>Fill down</dd></div>
              <div><dt>Ctrl + Enter</dt><dd>Put one time in every selected cell</dd></div>
              <div><dt>Ctrl + Z, Ctrl + Y</dt><dd>Undo and redo</dd></div>
              <div><dt>Ctrl + arrows, Home, End</dt><dd>Jump to the edge</dd></div>
              <div><dt>Ctrl + S</dt><dd>Save</dd></div>
              <div><dt>Esc, then Tab</dt><dd>Leave the table</dd></div>
            </dl>
            <p>On a Mac, use Cmd instead of Ctrl.</p>
          </details>
        )}
      </main>

      {dialog?.kind === 'jamaat' && (
        <AdminDialog open onClose={closeDialog} title={`Fill jama'at times for ${monthName(month)}`} description="Empty columns start with last month's time. You can undo this.">
          <FillJamaat dates={days.map(day => day.date)} valueOf={valueOf} previousTime={previousTime} onCancel={closeDialog}
            onFill={(changes: CellChange[], daysWithoutStart) => {
              const count = change(changes)
              closeDialog()
              if (daysWithoutStart > 0) setToast({ type: 'error', message: `Filled ${plural(count, 'time')}. ${plural(daysWithoutStart, 'day')} had no start time to work from, so some were left empty.` })
              else if (count === 0) setToast({ type: 'success', message: 'Those times were already there' })
            }} />
        </AdminDialog>
      )}
      {dialog?.kind === 'sheet' && (
        <AdminDialog open onClose={closeDialog} title="Bring in times from the Google Sheet">
          <SheetImport month={month} firstMonth={monthOfDate(today)} monthName={monthName} loadMonths={loadMonths} valueOf={valueOf} onCancel={closeDialog}
            onImport={changes => {
              const count = change(changes)
              closeDialog()
              setMonth(monthOfDate(changes[0].date))
              setToast({ type: 'success', message: `Brought in ${plural(count, 'time')}. Check them, then press Save.` })
            }} />
        </AdminDialog>
      )}
      {dialog?.kind === 'discard' && (
        <AdminDialog open onClose={closeDialog} title="Discard unsaved times?" description={`Your changes to ${plural(unsavedDates.length, 'day')} will be lost. The saved times stay as they are.`}>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" data-autofocus className="aero-button aero-button-secondary" onClick={closeDialog}>Keep them</button>
            <button type="button" className="admin-danger-button" onClick={() => { discard(); closeDialog() }}>Discard</button>
          </div>
        </AdminDialog>
      )}
      {dialog?.kind === 'check' && (
        <AdminDialog open onClose={closeDialog} title="Check these times" description="Times that are missing or unreadable are left off the website and display.">
          <ul className="admin-problem-list">
            {dialog.problems.slice(0, MAX_LISTED).map(({ date, messages }) => <li key={date}>{format(date, { weekday: 'short', day: 'numeric', month: 'long' })}: {messages.join('; ')}</li>)}
            {dialog.problems.length > MAX_LISTED && <li>and {plural(dialog.problems.length - MAX_LISTED, 'more day')}</li>}
          </ul>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" data-autofocus className="aero-button aero-button-secondary" onClick={closeDialog}>Go back and fix</button>
            <button type="button" className="aero-button" onClick={() => { closeDialog(); void handleSave({ checked: true }) }}>Save anyway</button>
          </div>
        </AdminDialog>
      )}
      {dialog?.kind === 'conflicts' && (
        <AdminDialog open onClose={closeDialog} title="Someone else changed these times" description="They were changed after you opened this page. Nothing has been saved yet.">
          <ul className="admin-problem-list">
            {dialog.conflicts.slice(0, MAX_LISTED).map(({ date, key, mine, theirs }) => (
              <li key={`${date}-${key}`}>{format(date, { day: 'numeric', month: 'long' })}, {TIME_LABELS[key]}: yours {mine || 'blank'}, theirs {theirs || 'blank'}</li>
            ))}
            {dialog.conflicts.length > MAX_LISTED && <li>and {plural(dialog.conflicts.length - MAX_LISTED, 'more time')}</li>}
          </ul>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" className="aero-button aero-button-secondary" onClick={() => {
              change(dialog.conflicts.map(({ date, key }) => ({ date, key, value: savedValue(date, key) })))
              closeDialog()
              void handleSave({ checked: true })
            }}>Keep theirs</button>
            <button type="button" className="aero-button" onClick={() => { closeDialog(); void handleSave({ checked: true, force: true }) }}>Use mine</button>
          </div>
        </AdminDialog>
      )}
      {toast && <Notification type={toast.type} message={toast.message} onDone={() => setToast(null)} />}
    </>
  )
}
