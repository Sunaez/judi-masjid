'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { batchSavePrayerTimes, getPrayerTimesByMonth } from '@/lib/firebase/prayerTimes'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { hasAnyTime } from '@/lib/prayerTimeChecks'
import { DRAFT_KEY, readDraft, type Edits } from '@/lib/prayerTimesDraft'
import { blankDay, monthOfDate, sameTime, type CellChange, type DayTimes, type TimeKey } from '@/lib/timetableGrid'

type MonthTimes = Record<string, DayTimes>
interface Step { date: string; key: TimeKey; before: string; after: string }
export interface Conflict { date: string; key: TimeKey; mine: string; theirs: string }
const UNDO_STEPS = 200

/** Unsaved cells that differ from `days`; a cell that now matches needs no saving. */
function pruneEdits(edits: Edits, days: Record<string, MonthTimes>): Edits {
  const next: Edits = {}
  for (const [date, cells] of Object.entries(edits)) {
    const month = days[monthOfDate(date)]
    const kept = Object.entries(cells).filter(([key, edit]) => !month || !sameTime(edit.value, month[date]?.[key as TimeKey] ?? ''))
    if (kept.length > 0) next[date] = Object.fromEntries(kept)
  }
  return next
}

/**
 * Prayer times as saved, plus the changes not saved yet. Each change remembers the value it
 * replaced (`base`), which is how a change made by someone else in the meantime is noticed.
 */
export function useTimesEditor() {
  const [saved, setSavedState] = useState<Record<string, MonthTimes>>({})
  const [edits, setEditsState] = useState<Edits>({})
  const [restoredDays, setRestoredDays] = useState(0)
  // Refs hold the latest values, so several changes in one event build on each other.
  const savedRef = useRef(saved)
  const editsRef = useRef(edits)
  const undoSteps = useRef<Step[][]>([])
  const redoSteps = useRef<Step[][]>([])

  const setEdits = useCallback((next: Edits) => {
    editsRef.current = next
    setEditsState(next)
    // Kept in the browser, so closing the tab or losing the connection doesn't lose the work.
    try {
      if (Object.keys(next).length > 0) localStorage.setItem(DRAFT_KEY, JSON.stringify(next))
      else localStorage.removeItem(DRAFT_KEY)
    } catch { /* Storage is full or blocked: editing still works. */ }
  }, [])

  const setSaved = useCallback((next: Record<string, MonthTimes>) => {
    savedRef.current = next
    setSavedState(next)
  }, [])

  useEffect(() => {
    const draft = readDraft()
    if (Object.keys(draft).length === 0) return
    setEdits(draft)
    setRestoredDays(Object.keys(draft).length)
  }, [setEdits])

  /** Reads months ("YYYY-MM") that aren't loaded yet, or all of them again with `fresh`. */
  const loadMonths = useCallback(async (months: string[], fresh = false) => {
    const wanted = [...new Set(months)].filter(month => fresh || !savedRef.current[month])
    if (wanted.length === 0) return
    const loaded = await Promise.all(wanted.map(async month => {
      const days = await getPrayerTimesByMonth(...(month.split('-') as [string, string]))
      return [month, Object.fromEntries(days.map(day => [day.date, {
        ...blankDay(),
        ...Object.fromEntries(PRAYER_TIME_KEYS.flatMap(key => (typeof day[key] === 'string' ? [[key, day[key].trim()]] : []))),
      }]))] as const
    }))
    setSaved({ ...savedRef.current, ...Object.fromEntries(loaded) })
    setEdits(pruneEdits(editsRef.current, savedRef.current))
  }, [setSaved, setEdits])

  const savedValue = useCallback((date: string, key: TimeKey) => savedRef.current[monthOfDate(date)]?.[date]?.[key] ?? '', [])
  const valueOf = useCallback((date: string, key: TimeKey) => editsRef.current[date]?.[key]?.value ?? savedValue(date, key), [savedValue])
  const timesOf = useCallback(
    (date: string) => Object.fromEntries(PRAYER_TIME_KEYS.map(key => [key, valueOf(date, key)])) as DayTimes,
    [valueOf]
  )

  const apply = useCallback((changes: CellChange[]) => {
    const next = { ...editsRef.current }
    for (const { date, key, value } of changes) {
      const cells = { ...next[date] }
      const base = savedValue(date, key)
      if (sameTime(value, base)) delete cells[key]
      else cells[key] = { value, base: cells[key]?.base ?? base }
      if (Object.keys(cells).length > 0) next[date] = cells
      else delete next[date]
    }
    setEdits(next)
  }, [savedValue, setEdits])

  /** Makes the changes as one undo step. Returns how many cells are different. */
  const change = useCallback((changes: CellChange[]) => {
    const steps = changes
      .map(({ date, key, value }) => ({ date, key, before: valueOf(date, key), after: value }))
      .filter(({ before, after }) => !sameTime(before, after))
    if (steps.length === 0) return 0
    undoSteps.current = [...undoSteps.current, steps].slice(-UNDO_STEPS)
    redoSteps.current = []
    apply(steps.map(({ date, key, after }) => ({ date, key, value: after })))
    return steps.length
  }, [apply, valueOf])

  /** Undoes (or redoes) one step and returns its first cell, so it can be shown; null if there is none. */
  const travel = useCallback((from: typeof undoSteps, to: typeof undoSteps, side: 'before' | 'after') => {
    const steps = from.current.at(-1)
    if (!steps) return null
    from.current = from.current.slice(0, -1)
    to.current = [...to.current, steps]
    apply(steps.map(step => ({ date: step.date, key: step.key, value: step[side] })))
    return { date: steps[0].date, key: steps[0].key }
  }, [apply])
  const undo = useCallback(() => travel(undoSteps, redoSteps, 'before'), [travel])
  const redo = useCallback(() => travel(redoSteps, undoSteps, 'after'), [travel])

  const discard = useCallback(() => {
    undoSteps.current = []
    redoSteps.current = []
    setRestoredDays(0)
    setEdits({})
  }, [setEdits])

  /**
   * Saves the changed days. Reads them again first: other people's changes to other cells are kept,
   * and if the same cell was changed the conflicts are returned and nothing is saved, unless `force`.
   */
  const save = useCallback(async (force = false): Promise<{ conflicts: Conflict[]; days: number }> => {
    await loadMonths(Object.keys(editsRef.current).map(monthOfDate), true)
    const sent = editsRef.current
    const dates = Object.keys(sent)
    const conflicts = dates.flatMap(date => (Object.entries(sent[date]) as [TimeKey, { value: string; base: string }][]).flatMap(([key, { value, base }]) =>
      sameTime(savedValue(date, key), base) ? [] : [{ date, key, mine: value, theirs: savedValue(date, key) }]))
    if (conflicts.length > 0 && !force) return { conflicts, days: 0 }

    const days = dates.map(date => ({ date, times: timesOf(date) }))
    const filled = days.filter(({ times }) => hasAnyTime(times))
    // A day with every time cleared is removed.
    const cleared = days.filter(({ times }) => !hasAnyTime(times)).map(({ date }) => date)
    if (dates.length > 0) await batchSavePrayerTimes(filled, cleared)

    const next = { ...savedRef.current }
    for (const { date, times } of days) {
      const month = monthOfDate(date)
      next[month] = { ...next[month], [date]: times }
      if (cleared.includes(date)) delete next[month][date]
    }
    setSaved(next)
    // Anything typed while saving is still unsaved, now on top of what was just saved.
    const rest = Object.fromEntries(Object.entries(editsRef.current).map(([date, cells]) =>
      [date, Object.fromEntries(Object.entries(cells).map(([key, edit]) => [key, { ...edit, base: savedValue(date, key as TimeKey) }]))]))
    setEdits(pruneEdits(rest, next))
    setRestoredDays(0)
    return { conflicts: [], days: dates.length }
  }, [loadMonths, savedValue, setEdits, setSaved, timesOf])

  return { saved, edits, restoredDays, loadMonths, valueOf, savedValue, timesOf, change, undo, redo, discard, save }
}
