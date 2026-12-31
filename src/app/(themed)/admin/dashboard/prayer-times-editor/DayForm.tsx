'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PRAYER_TIME_KEYS } from '@/lib/normalizePrayerTimes'
import { TIME_LABELS } from '@/lib/prayerTimeChecks'
import { parseQuickTime, type CellChange, type TimeKey } from '@/lib/timetableGrid'
import type { GridDay } from './TimesGrid'

interface DayFormProps {
  days: GridDay[]
  date: string
  onDate: (date: string) => void
  valueOf: (date: string, key: TimeKey) => string
  isUnsaved: (date: string, key: TimeKey) => boolean
  problemOf: (date: string, key: TimeKey) => string | undefined
  onChange: (changes: CellChange[]) => void
}

function TimeField({ label, value, problem, unsaved, onCommit }: { label: string; value: string; problem?: string; unsaved: boolean; onCommit: (text: string) => void }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <label data-unsaved={unsaved || undefined} data-problem={problem ? true : undefined}>
      <span>{label}{problem && <small>{problem}</small>}</span>
      <input type="text" inputMode="numeric" enterKeyHint="next" autoComplete="off" value={text ?? value} aria-invalid={problem ? true : undefined}
        onFocus={event => event.target.select()} onChange={event => setText(event.target.value)}
        onBlur={() => { if (text !== null) onCommit(text); setText(null) }} />
    </label>
  )
}

/** One day at a time, for phones, where a ten-column grid is too small to use. */
export default function DayForm({ days, date, onDate, valueOf, isUnsaved, problemOf, onChange }: DayFormProps) {
  const index = Math.max(0, days.findIndex(day => day.date === date))
  const day = days[index]
  return (
    <form className="day-form" onSubmit={event => {
      event.preventDefault()
      const fields = [...event.currentTarget.querySelectorAll('input')]
      const next = fields[fields.indexOf(document.activeElement as HTMLInputElement) + 1]
      if (next) next.focus()
      else (document.activeElement as HTMLElement | null)?.blur()
    }}>
      <div className="day-form-heading">
        <button type="button" className="admin-icon-button" disabled={index === 0} onClick={() => onDate(days[index - 1].date)} aria-label="Previous day"><ChevronLeft size={20} aria-hidden="true" /></button>
        <select aria-label="Day" value={day.date} onChange={event => onDate(event.target.value)}>
          {days.map(option => <option key={option.date} value={option.date}>{option.fullName}{option.isToday ? ' (today)' : ''}</option>)}
        </select>
        <button type="button" className="admin-icon-button" disabled={index === days.length - 1} onClick={() => onDate(days[index + 1].date)} aria-label="Next day"><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      {PRAYER_TIME_KEYS.map(key => (
        <TimeField key={`${day.date}-${key}`} label={TIME_LABELS[key]} value={valueOf(day.date, key)} problem={problemOf(day.date, key)} unsaved={isUnsaved(day.date, key)}
          onCommit={text => onChange([{ date: day.date, key, value: parseQuickTime(text, key) }])} />
      ))}
      <button type="submit" className="sr-only" tabIndex={-1}>Next time</button>
    </form>
  )
}
