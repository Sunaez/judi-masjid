'use client'

import { MoonStar, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DEFAULT_EID_PRAYER, EID_NAMES, formatEidTime, isEidGreetingActive, validateEidPrayer, type EidPrayer } from '@/lib/eidPrayer'
import { saveEidPrayer, subscribeEidPrayer } from '@/lib/firebase/eidPrayerSettings'
import { recoveringSubscription } from '@/lib/recoveringSubscription'
import Switch from '../messages/Switch'
import SettingsCard, { type SettingsCardProps } from './SettingsCard'

const dayName = (date: string, offset = 0) => {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + offset)
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(day)
}

/** What visitors will see and when, so a wrong day is easy to notice before saving. */
function summary(prayer: EidPrayer): string {
  if (!prayer.enabled) return 'Nothing is shown.'
  // The three days of Eid are over.
  if (Date.now() > Date.parse(`${prayer.date}T12:00:00Z`) && !isEidGreetingActive(prayer)) return 'This Eid has passed, so nothing is shown.'
  return `The prayer is announced on ${dayName(prayer.date, -1)} and until ${formatEidTime(prayer.time)} on ${dayName(prayer.date)}. “Eid Mubarak” shows from the evening before until the end of ${dayName(prayer.date, 2)}.`
}

export default function EidPrayerSettings({ onSuccess, onError }: SettingsCardProps) {
  const [prayer, setPrayer] = useState<EidPrayer>(DEFAULT_EID_PRAYER)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const change = (changes: Partial<EidPrayer>) => setPrayer(current => ({ ...current, ...changes }))

  useEffect(() => recoveringSubscription<EidPrayer>(subscribeEidPrayer, next => {
    setPrayer(next)
    setLoading(false)
  }, error => {
    console.error('[EidPrayerSettings] Failed to load the Eid prayer:', error)
    onError('Failed to load the Eid prayer. Trying again by itself.')
  }), [onError])

  const problem = validateEidPrayer(prayer)

  const save = async () => {
    setSaving(true)
    try {
      await saveEidPrayer(prayer)
      onSuccess('Eid prayer saved')
    } catch (error) {
      console.error('[EidPrayerSettings] Failed to save the Eid prayer:', error)
      onError(error instanceof Error ? error.message : 'Failed to save the Eid prayer')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsCard Icon={MoonStar} title="Eid prayer" loading={loading}
      description="Set this once the day is confirmed. The website and display then announce it by themselves.">
      <Switch on={prayer.enabled} onChange={enabled => change({ enabled })} label="Announce the Eid prayer" showLabel />
      <div className="eid-fields">
        <label><span>Eid</span>
          <select value={prayer.name} disabled={saving} onChange={event => change({ name: event.target.value as EidPrayer['name'] })}>
            {EID_NAMES.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label><span>Day</span><input type="date" value={prayer.date} disabled={saving} onChange={event => change({ date: event.target.value })} /></label>
        <label><span>Time</span><input type="time" value={prayer.time} disabled={saving} onChange={event => change({ time: event.target.value })} /></label>
        <label><span>Place</span><input type="text" value={prayer.place} maxLength={60} disabled={saving} onChange={event => change({ place: event.target.value })} /></label>
      </div>
      {problem
        ? <p className="mt-4 text-sm font-medium text-[var(--status-error)]" role="alert">{problem}</p>
        : <p className="mt-4 text-sm text-[var(--text-muted)]">{summary(prayer)}</p>}
      <div className="admin-settings-actions">
        <button type="button" className="aero-button" onClick={() => void save()} disabled={saving || Boolean(problem)}>
          <Save size={18} aria-hidden="true" /> {saving ? 'Saving...' : 'Save Eid prayer'}
        </button>
      </div>
    </SettingsCard>
  )
}
