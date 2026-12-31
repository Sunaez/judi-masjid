'use client'

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type Ref } from 'react'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { TIME_LABELS } from '@/lib/prayerTimeChecks'
import {
  blockOf, copyBlock, fillBelow, jumpFrom, parseQuickTime, planPaste, setBlock, tabFrom, type CellChange, type CellPosition, type TimeKey,
} from '@/lib/timetableGrid'

export interface GridDay {
  date: string
  /** "Mon 1" */
  name: string
  fullName: string
  hijri: string | null
  isToday: boolean
  isFriday: boolean
}
export interface TimesGridHandle {
  /** Finishes the cell being typed in. */
  commit: () => void
  goTo: (date: string, key: TimeKey) => void
}
interface TimesGridProps {
  days: GridDay[]
  valueOf: (date: string, key: TimeKey) => string
  isUnsaved: (date: string, key: TimeKey) => boolean
  problemOf: (date: string, key: TimeKey) => string | undefined
  onChange: (changes: CellChange[]) => void
  onPasted: (count: number, skipped: number) => void
  onUndo: () => void
  onRedo: () => void
  onActive: (date: string, key: TimeKey) => void
  ref?: Ref<TimesGridHandle>
}

const COLS = PRAYER_TIME_KEYS.length
const GROUPS = [['Fajr', 2], ['Sunrise', 1], ['Dhuhr', 2], ['Asr', 2], ['Maghrib', 1], ['Isha', 2]] as const
const PAGE_ROWS = 7
/** `caret`: editing inside the text (F2 or double-click), so the arrow keys move the caret. */
interface Draft { text: string; caret: boolean }

/**
 * One month of times that works like a spreadsheet. Only the active cell is a text box, with its
 * text selected: typing replaces it, and paste, touch keyboards and screen readers work as usual.
 */
export default function TimesGrid({ days, valueOf, isUnsaved, problemOf, onChange, onPasted, onUndo, onRedo, onActive, ref }: TimesGridProps) {
  const dates = days.map(day => day.date)
  // Opens on the first empty time, where typing is most likely to continue.
  const [active, setActive] = useState<CellPosition>(() => {
    for (const [row, date] of dates.entries()) {
      const col = PRAYER_TIME_KEYS.findIndex(key => !valueOf(date, key))
      if (col >= 0) return { row, col }
    }
    return { row: Math.max(0, days.findIndex(day => day.isToday)), col: 0 }
  })
  const [extent, setExtent] = useState(active)
  const [draft, setDraftState] = useState<Draft | null>(null)
  const [fillTo, setFillToState] = useState<number | null>(null)
  const draftRef = useRef<Draft | null>(null)
  const fillToRef = useRef<number | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const table = useRef<HTMLTableElement>(null)
  const wantFocus = useRef(false)
  const dragging = useRef<'select' | 'fill' | null>(null)
  /** Where a run of Tabs began, so Enter goes to the start of the next row. */
  const tabStart = useRef<number | null>(null)
  /** Escape was pressed: the next Tab leaves the grid. */
  const leaving = useRef(false)

  const activeDate = dates[active.row]
  const activeKey = PRAYER_TIME_KEYS[active.col]
  const activeValue = valueOf(activeDate, activeKey)
  const block = blockOf(active, extent)
  const setDraft = (next: Draft | null) => { draftRef.current = next; setDraftState(next) }
  const setFillTo = (next: number | null) => { fillToRef.current = next; setFillToState(next) }

  const commit = () => {
    const typed = draftRef.current
    if (!typed) return
    setDraft(null)
    onChange([{ date: activeDate, key: activeKey, value: parseQuickTime(typed.text, activeKey) }])
  }

  const go = ({ row, col }: CellPosition, extend = false) => {
    commit()
    const next = { row: Math.min(Math.max(row, 0), dates.length - 1), col: Math.min(Math.max(col, 0), COLS - 1) }
    wantFocus.current = true
    setExtent(next)
    if (!extend) setActive(next)
  }

  useImperativeHandle(ref, () => ({
    commit,
    goTo: (date, key) => { tabStart.current = null; go({ row: dates.indexOf(date), col: PRAYER_TIME_KEYS.indexOf(key) }) },
  }))

  useEffect(() => { onActive(activeDate, activeKey) }, [activeDate, activeKey, onActive])

  // Keep the keyboard in the active cell, with its text selected unless it is being edited.
  useLayoutEffect(() => {
    const element = input.current
    if (!element || !(wantFocus.current || document.activeElement === element)) return
    wantFocus.current = false
    element.focus()
    if (!draftRef.current) element.select()
    else if (draftRef.current.caret) element.setSelectionRange(element.value.length, element.value.length)
  }, [active, draft === null, draft?.caret, activeValue]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    table.current?.querySelector(`[data-cell="${extent.row}-${extent.col}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [extent])

  const fillDown = (lastRow: number) => {
    commit()
    onChange(fillBelow(block, lastRow, dates, valueOf))
    if (lastRow > block.bottom) {
      setActive({ row: block.top, col: block.left })
      setExtent({ row: lastRow, col: block.right })
      wantFocus.current = true
    }
  }

  // Latest version for the window listener, which is added once.
  const endDrag = useRef(() => {})
  useEffect(() => {
    endDrag.current = () => {
      if (dragging.current === 'fill' && fillToRef.current !== null) fillDown(fillToRef.current)
      dragging.current = null
      setFillTo(null)
    }
  })
  useEffect(() => {
    const onMouseUp = () => { if (dragging.current) endDrag.current() }
    window.addEventListener('mouseup', onMouseUp)
    return () => window.removeEventListener('mouseup', onMouseUp)
  }, [])

  // ---------- Keyboard ----------
  const onKeyDown = (event: KeyboardEvent) => {
    const { key, shiftKey } = event
    if (event.nativeEvent.isComposing || event.altKey || ['Shift', 'Control', 'Meta'].includes(key)) return
    const mod = event.ctrlKey || event.metaKey
    const inText = draftRef.current !== null
    const caret = draftRef.current?.caret ?? false
    const isLeaving = leaving.current
    leaving.current = false
    const from = shiftKey ? extent : active
    const handled = () => event.preventDefault()
    const move = (position: CellPosition) => { handled(); tabStart.current = null; go(position, shiftKey) }
    const step = (rowStep: number, colStep: number) => {
      if (caret && !mod) return
      if (mod) commit()
      move(mod
        ? jumpFrom(from, rowStep, colStep, dates.length, COLS, ({ row, col }) => valueOf(dates[row], PRAYER_TIME_KEYS[col]) !== '')
        : { row: from.row + rowStep, col: from.col + colStep })
    }

    switch (key) {
      case 'ArrowUp': return step(-1, 0)
      case 'ArrowDown': return step(1, 0)
      case 'ArrowLeft': return step(0, -1)
      case 'ArrowRight': return step(0, 1)
      case 'PageUp': return move({ row: from.row - PAGE_ROWS, col: from.col })
      case 'PageDown': return move({ row: from.row + PAGE_ROWS, col: from.col })
      case 'Home': return caret ? undefined : move({ row: mod ? 0 : from.row, col: 0 })
      case 'End': return caret ? undefined : move({ row: mod ? dates.length - 1 : from.row, col: COLS - 1 })
      case 'Tab': {
        const next = isLeaving ? null : tabFrom(active, shiftKey ? -1 : 1, dates.length, COLS)
        if (!next) return // Leaves the grid
        handled()
        tabStart.current ??= active.col
        return go(next)
      }
      case 'Enter': {
        handled()
        if (mod) {
          const value = draftRef.current?.text ?? activeValue
          setDraft(null)
          return onChange(setBlock(block, dates, value))
        }
        const col = tabStart.current ?? active.col
        tabStart.current = null
        return go({ row: active.row + (shiftKey ? -1 : 1), col })
      }
      case 'Escape':
        handled()
        if (inText) return setDraft(null)
        leaving.current = true
        return setExtent(active)
      case 'F2':
        handled()
        return setDraft({ text: draftRef.current?.text ?? activeValue, caret: true })
      case 'Delete':
      case 'Backspace':
        if (inText) return
        handled()
        return onChange(setBlock(block, dates, ''))
    }
    if (!mod) return
    const letter = key.toLowerCase()
    if (letter === 'd') {
      handled()
      commit()
      // One row selected: copy the row above, as in Excel. Otherwise the first row fills the rest.
      const top = block.top === block.bottom ? block.top - 1 : block.top
      if (top >= 0) onChange(fillBelow({ ...block, top, bottom: top }, block.bottom, dates, valueOf))
    } else if (!inText && letter === 'a') {
      handled()
      setActive({ row: 0, col: 0 })
      setExtent({ row: dates.length - 1, col: COLS - 1 })
      wantFocus.current = true
    } else if (!inText && letter === 'z') {
      handled()
      if (shiftKey) onRedo()
      else onUndo()
    } else if (!inText && letter === 'y') {
      handled()
      onRedo()
    }
  }

  // ---------- Clipboard ----------
  const onCopy = (event: ClipboardEvent) => {
    if (draftRef.current) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', copyBlock(block, dates, valueOf))
    if (event.type === 'cut') onChange(setBlock(block, dates, ''))
  }
  const onPaste = (event: ClipboardEvent) => {
    if (draftRef.current?.caret) return
    event.preventDefault()
    setDraft(null)
    const { changes, block: pasted, skipped } = planPaste(event.clipboardData.getData('text'), dates, block)
    onChange(changes)
    if (pasted) {
      setActive({ row: pasted.top, col: pasted.left })
      setExtent({ row: pasted.bottom, col: pasted.right })
      wantFocus.current = true
    }
    onPasted(changes.length, skipped)
  }

  // ---------- Mouse ----------
  const onCellMouseDown = (event: MouseEvent, position: CellPosition) => {
    if (event.button !== 0) return
    tabStart.current = null
    leaving.current = false
    if (event.target === input.current && draftRef.current) {
      setDraft({ ...draftRef.current, caret: true })
      return
    }
    event.preventDefault()
    dragging.current = 'select'
    go(position, event.shiftKey)
    input.current?.focus()
  }
  const onCellMouseEnter = (event: MouseEvent, position: CellPosition) => {
    if (event.buttons !== 1) return
    if (dragging.current === 'select') setExtent(position)
    else if (dragging.current === 'fill') setFillTo(Math.max(position.row, block.bottom))
  }

  const isOneCell = block.top === block.bottom && block.left === block.right
  return (
    <div className="times-grid-scroll">
      <table ref={table} className="times-grid" aria-label="Prayer times" onKeyDown={onKeyDown}>
        <thead>
          <tr>
            <th scope="col" rowSpan={2} className="times-grid-date">Date</th>
            {GROUPS.map(([name, span]) => <th key={name} scope="colgroup" colSpan={span} data-group-start>{name}</th>)}
          </tr>
          <tr>
            {PRAYER_TIME_KEYS.map((key, col) => (
              <th key={key} scope="col" data-group-start={!key.endsWith('Jamaat') || undefined} data-active={col >= block.left && col <= block.right || undefined}>
                <span className="sr-only">{TIME_LABELS[key]}</span>
                <span aria-hidden="true">{key.endsWith('Jamaat') ? "Jama'at" : 'Begins'}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day, row) => (
            <tr key={day.date} data-friday={day.isFriday || undefined} data-today={day.isToday || undefined}>
              <th scope="row" className="times-grid-date" data-active={row >= block.top && row <= block.bottom || undefined}>
                <span className="sr-only">{day.fullName}{day.isToday && ', today'}</span>
                <span aria-hidden="true">{day.name}</span>
                {day.hijri && <small>{day.hijri}</small>}
              </th>
              {PRAYER_TIME_KEYS.map((key, col) => {
                const isActive = row === active.row && col === active.col
                const value = valueOf(day.date, key)
                const problem = problemOf(day.date, key)
                const inBlock = row >= block.top && row <= block.bottom && col >= block.left && col <= block.right
                const inFill = fillTo !== null && row > block.bottom && row <= fillTo && col >= block.left && col <= block.right
                return (
                  <td key={key} data-cell={`${row}-${col}`} data-group-start={!key.endsWith('Jamaat') || undefined} data-active={isActive || undefined}
                    data-selected={(inBlock && !isOneCell) || inFill || undefined} data-unsaved={isUnsaved(day.date, key) || undefined}
                    data-problem={problem ? true : undefined} title={problem}
                    onMouseDown={event => onCellMouseDown(event, { row, col })} onMouseEnter={event => onCellMouseEnter(event, { row, col })}
                    onDoubleClick={() => { if (!draftRef.current) { wantFocus.current = true; setDraft({ text: value, caret: true }) } }}>
                    {isActive ? (
                      <input ref={input} type="text" inputMode="numeric" autoComplete="off" spellCheck={false} aria-label={`${TIME_LABELS[key]}, ${day.fullName}`}
                        aria-invalid={problem ? true : undefined} value={draft?.text ?? value} onChange={event => setDraft({ text: event.target.value, caret: draftRef.current?.caret ?? false })}
                        onBlur={commit} onCopy={onCopy} onCut={onCopy} onPaste={onPaste} />
                    ) : value}
                    {row === block.bottom && col === block.right && !draft && (
                      <span className="times-grid-handle" aria-hidden="true" title="Drag down to fill"
                        onMouseDown={event => { event.preventDefault(); event.stopPropagation(); dragging.current = 'fill' }} />
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
