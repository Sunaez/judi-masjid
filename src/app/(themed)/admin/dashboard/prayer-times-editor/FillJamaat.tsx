'use client'

import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { addMinutesToTime } from '@/lib/prayerTimeUtils'
import { parseQuickTime, type CellChange, type TimeKey } from '@/lib/timetableGrid'

const PRAYERS = [
  { name: 'Fajr', start: 'fajrStart', key: 'fajrJamaat' },
  { name: 'Dhuhr', start: 'dhuhrStart', key: 'dhuhrJamaat' },
  { name: 'Asr', start: 'asrStart', key: 'asrJamaat' },
  { name: 'Isha', start: 'ishaStart', key: 'ishaJamaat' },
] as const
type Mode = 'leave' | 'times' | 'same' | 'after'
interface Rule { mode: Mode; times: { from: number; time: string }[]; minutes: number }

interface FillJamaatProps {
  dates: string[]
  valueOf: (date: string, key: TimeKey) => string
  /** The last jama'at time before this month: usually still right. */
  previousTime: (key: TimeKey) => string
  onFill: (changes: CellChange[], daysWithoutStart: number) => void
  onCancel: () => void
}

const isTime = (value: string) => /^\d{1,2}:\d{2}$/.test(value)

export default function FillJamaat({ dates, valueOf, previousTime, onFill, onCancel }: FillJamaatProps) {
  const [rules, setRules] = useState<Record<string, Rule>>(() => Object.fromEntries(PRAYERS.map(({ key }) => [key, {
    mode: dates.every(date => valueOf(date, key)) ? 'leave' : 'times',
    times: [{ from: 1, time: previousTime(key) }],
    minutes: 15,
  } satisfies Rule])))
  const [error, setError] = useState<string | null>(null)
  const update = (key: string, change: Partial<Rule>) => setRules(current => ({ ...current, [key]: { ...current[key], ...change } }))
  const setTime = (key: string, index: number, change: Partial<Rule['times'][number]>) =>
    update(key, { times: rules[key].times.map((row, at) => (at === index ? { ...row, ...change } : row)) })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const changes: CellChange[] = []
    const withoutStart = new Set<string>()
    for (const { name, start, key } of PRAYERS) {
      const { mode, times, minutes } = rules[key]
      if (mode === 'leave') continue
      if (mode === 'times') {
        const rows = times.map(({ from, time }) => ({ from, time: parseQuickTime(time, key) })).sort((a, b) => a.from - b.from)
        if (rows.some(({ time }) => !isTime(time))) {
          setError(`Enter a time for ${name}, or choose "Leave as it is".`)
          return
        }
        dates.forEach((date, index) => {
          const row = rows.filter(({ from }) => from <= index + 1).at(-1)
          if (row) changes.push({ date, key, value: row.time })
        })
        continue
      }
      for (const date of dates) {
        const begins = parseQuickTime(valueOf(date, start), start)
        if (isTime(begins)) changes.push({ date, key, value: mode === 'same' ? begins : addMinutesToTime(begins, minutes).replace(/^0(?=\d:)/, '') })
        else withoutStart.add(date)
      }
    }
    onFill(changes, withoutStart.size)
  }

  return (
    <form onSubmit={submit}>
      {PRAYERS.map(({ name, key }) => {
        const { mode, times, minutes } = rules[key]
        return (
          <fieldset key={key} className="fill-rule">
            <legend>{name}</legend>
            <select aria-label={`How to fill ${name}`} value={mode} onChange={event => update(key, { mode: event.target.value as Mode })}>
              <option value="times">Set time</option>
              <option value="same">Same as start</option>
              <option value="after">Minutes after start</option>
              <option value="leave">Leave as it is</option>
            </select>
            {mode === 'after' && (
              <label><input type="number" min={0} max={180} required value={minutes} onChange={event => update(key, { minutes: Number(event.target.value) })} aria-label={`${name} minutes after start`} /> minutes after start</label>
            )}
            {mode === 'times' && (
              <div className="fill-times">
                {times.map((row, index) => (
                  <div key={index}>
                    <input type="text" inputMode="numeric" value={row.time} placeholder="18:30" aria-label={`${name} jama'at time${index ? ` ${index + 1}` : ''}`}
                      onChange={event => setTime(key, index, { time: event.target.value })} onBlur={() => setTime(key, index, { time: parseQuickTime(row.time, key) })} />
                    <span>from day</span>
                    <input type="number" min={1} max={dates.length} required value={row.from} aria-label={`${name} from day${index ? ` ${index + 1}` : ''}`} onChange={event => setTime(key, index, { from: Number(event.target.value) })} />
                    {index > 0 && <button type="button" onClick={() => update(key, { times: times.filter((_, at) => at !== index) })} aria-label={`Remove ${name} time ${index + 1}`}><X size={16} aria-hidden="true" /></button>}
                  </div>
                ))}
                <button type="button" className="fill-add" onClick={() => update(key, { times: [...times, { from: Math.min(dates.length, (times.at(-1)?.from ?? 1) + 15), time: '' }] })}>
                  <Plus size={15} aria-hidden="true" /> Changes during the month
                </button>
              </div>
            )}
          </fieldset>
        )
      })}
      {error && <p role="alert" className="mt-4 text-sm font-bold text-[var(--admin-danger)]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className="aero-button aero-button-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="aero-button">Fill the month</button>
      </div>
    </form>
  )
}
