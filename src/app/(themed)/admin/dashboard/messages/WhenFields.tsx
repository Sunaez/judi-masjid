'use client'

import { Plus, X } from 'lucide-react'
import { LONGEST_PRAYER_MINUTES, newRule, type DraftRule, type MessageDraft } from '@/lib/messageDraft'
import { PRAYERS, WEATHER, WEEKDAYS } from '@/lib/messageRules'

const RULES: { type: DraftRule['type']; label: string }[] = [
  { type: 'day', label: 'Certain days' },
  { type: 'time', label: 'Certain times' },
  { type: 'prayer', label: 'Around a prayer' },
  { type: 'weather', label: 'In certain weather' },
]

function Choices({ label, options, chosen, onChange }: { label: string; options: { name: string; label: string }[]; chosen: string[]; onChange: (chosen: string[]) => void }) {
  // A saved value that is no longer offered stays visible, so it can be taken off.
  const all = [...options, ...chosen.filter(name => !options.some(option => option.name === name)).map(name => ({ name, label: name }))]
  return (
    <div className="message-choices" role="group" aria-label={label}>
      {all.map(({ name, label }) => (
        <button key={name} type="button" className="admin-choice" aria-pressed={chosen.includes(name)}
          onClick={() => onChange(chosen.includes(name) ? chosen.filter(item => item !== name) : [...chosen, name])}>{label}</button>
      ))}
    </div>
  )
}

const named = (names: string[], short = false) => names.map(name => ({ name, label: short ? name.slice(0, 3) : name }))
const replaceAt = <T,>(items: T[], index: number, change: Partial<T>) => items.map((item, i) => (i === index ? { ...item, ...change } : item))
const removeAt = <T,>(items: T[], index: number) => items.filter((_, i) => i !== index)

function RuleFields({ rule, onChange }: { rule: DraftRule; onChange: (rule: DraftRule) => void }) {
  switch (rule.type) {
    case 'day':
      return <Choices label="Days" options={named(WEEKDAYS, true)} chosen={rule.days} onChange={days => onChange({ ...rule, days })} />
    case 'weather':
      return <Choices label="Weather" options={WEATHER} chosen={rule.names} onChange={names => onChange({ ...rule, names })} />
    case 'time':
      return (
        <>
          {rule.times.map(({ from, to }, index) => (
            <div key={index} className="message-line">
              <label>From <input type="time" value={from} onChange={event => onChange({ ...rule, times: replaceAt(rule.times, index, { from: event.target.value }) })} /></label>
              <label>to <input type="time" value={to} onChange={event => onChange({ ...rule, times: replaceAt(rule.times, index, { to: event.target.value }) })} /></label>
              {from && to && to < from && <span className="message-hint">the next day</span>}
              {rule.times.length > 1 && <button type="button" className="message-remove" aria-label={`Remove time ${index + 1}`} onClick={() => onChange({ ...rule, times: removeAt(rule.times, index) })}><X size={16} aria-hidden="true" /></button>}
            </div>
          ))}
          <button type="button" className="fill-add" onClick={() => onChange({ ...rule, times: [...rule.times, { from: '', to: '' }] })}><Plus size={15} aria-hidden="true" /> Another time</button>
        </>
      )
    case 'prayer':
      return (
        <>
          {rule.groups.map((group, index) => {
            const set = (change: Partial<typeof group>) => onChange({ ...rule, groups: replaceAt(rule.groups, index, change) })
            return (
              <div key={index} className="message-line">
                <label><input type="number" min={1} max={LONGEST_PRAYER_MINUTES} inputMode="numeric" value={group.duration} onChange={event => set({ duration: event.target.value })} /> min</label>
                <select aria-label="Before or after" value={group.when} onChange={event => set({ when: event.target.value as typeof group.when })}>
                  <option value="before">before</option><option value="after">after</option><option value="both">before and after</option>
                </select>
                <Choices label="Prayers" options={named(PRAYERS)} chosen={group.names} onChange={names => set({ names })} />
                {rule.groups.length > 1 && <button type="button" className="message-remove" aria-label={`Remove prayer timing ${index + 1}`} onClick={() => onChange({ ...rule, groups: removeAt(rule.groups, index) })}><X size={16} aria-hidden="true" /></button>}
              </div>
            )
          })}
          <p className="message-hint">Counted from the jama’at time (the start time for Maghrib).</p>
          <button type="button" className="fill-add" onClick={() => onChange({ ...rule, groups: [...rule.groups, { when: 'before', duration: '10', names: [] }] })}><Plus size={15} aria-hidden="true" /> Another timing</button>
        </>
      )
  }
}

export default function WhenFields({ draft, onChange }: { draft: MessageDraft; onChange: (change: Partial<MessageDraft>) => void }) {
  const { rules, startDate, endDate } = draft
  const has = (type: DraftRule['type']) => rules.some(rule => rule.type === type)
  return (
    <>
      <div className="message-choices" role="group" aria-label="When it shows">
        <button type="button" className="admin-choice" aria-pressed={rules.length === 0} onClick={() => onChange({ rules: [] })}>Always</button>
        {RULES.map(({ type, label }) => (
          <button key={type} type="button" className="admin-choice" aria-pressed={has(type)}
            onClick={() => onChange({ rules: has(type) ? rules.filter(rule => rule.type !== type) : [...rules, newRule(type)] })}>{label}</button>
        ))}
      </div>
      {rules.map((rule, index) => (
        <div key={index} className="message-rule">
          <h3>{RULES.find(({ type }) => type === rule.type)?.label}</h3>
          <div><RuleFields rule={rule} onChange={next => onChange({ rules: rules.map((item, i) => (i === index ? next : item)) })} /></div>
        </div>
      ))}
      {rules.length > 0 && <p className="message-hint">{rules.length > 1 && <><strong>All {rules.length} must be true at the same time for it to show.</strong> </>}While it applies, it shows more often than messages without a rule.</p>}
      <div className="message-rule">
        <h3>Dates (optional)</h3>
        <div className="message-line">
          <label>First day <input type="date" value={startDate} max={endDate || undefined} onChange={event => onChange({ startDate: event.target.value })} /></label>
          <label>Last day <input type="date" value={endDate} min={startDate || undefined} onChange={event => onChange({ endDate: event.target.value })} /></label>
          {(startDate || endDate) && <button type="button" className="fill-add" onClick={() => onChange({ startDate: '', endDate: '' })}>Clear dates</button>}
        </div>
      </div>
    </>
  )
}
