'use client'

import { ArrowDown, ArrowUp, GalleryHorizontalEnd, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MAX_SLIDES, SLIDE_KEYS, SLIDE_KINDS, validateSlides, type DisplaySlide, type SlideKey } from '@/lib/displaySlides'
import { saveDisplaySlides, subscribeDisplaySlides } from '@/lib/firebase/displaySlides'
import { recoveringSubscription } from '@/lib/recoveringSubscription'
import Switch from '../messages/Switch'
import SettingsCard, { type SettingsCardProps } from './SettingsCard'

/** `id` keeps a row itself while it moves, as the same kind of slide can be in the list more than once. */
type Row = DisplaySlide & { id: number }

const sameSlides = (a: DisplaySlide[], b: DisplaySlide[]) =>
  a.length === b.length && a.every(({ key, enabled }, i) => key === b[i].key && enabled === b[i].enabled)

export default function DisplaySlidesSettings({ onSuccess, onError }: SettingsCardProps) {
  const [saved, setSaved] = useState<DisplaySlide[] | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [adding, setAdding] = useState<SlideKey>('message')
  const [saving, setSaving] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const nextId = useRef(0)
  const withId = (slide: DisplaySlide): Row => ({ ...slide, id: nextId.current++ })

  useEffect(() => recoveringSubscription<DisplaySlide[]>(subscribeDisplaySlides, slides => {
    setSaved(slides)
    setRows(slides.map(withId))
  }, error => {
    console.error('[DisplaySlidesSettings] Failed to load the slides:', error)
    onError('Failed to load the slides. Trying again by itself.')
  }), [onError])

  const problem = validateSlides(rows)
  const changed = saved !== null && !sameSlides(saved, rows)
  const copies = (key: SlideKey) => rows.filter(row => row.key === key)
  const nameOf = ({ id, key }: Row) =>
    `${SLIDE_KINDS[key].name}${copies(key).length > 1 ? ` ${copies(key).findIndex(row => row.id === id) + 1}` : ''}`

  const move = (row: Row, by: -1 | 1) => {
    const from = rows.indexOf(row)
    const next = [...rows]
    next.splice(from, 1)
    next.splice(from + by, 0, row)
    setRows(next)
    setAnnouncement(`${nameOf(row)} is now slide ${from + by + 1} of ${rows.length}`)
  }

  const add = () => {
    setRows([...rows, withId({ key: adding, enabled: true })])
    setAnnouncement(`${SLIDE_KINDS[adding].name} added as slide ${rows.length + 1}`)
  }

  const save = async () => {
    setSaving(true)
    try {
      await saveDisplaySlides(rows)
      onSuccess('Slides saved. The display follows within a few seconds.')
    } catch (error) {
      console.error('[DisplaySlidesSettings] Failed to save the slides:', error)
      onError(error instanceof Error ? error.message : 'Failed to save the slides')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsCard Icon={GalleryHorizontalEnd} title="Slides on the display" loading={saved === null}
      description="Switch slides on or off, put them in order, or show one more often. Each shows for 20 seconds.">
      <ol className="slide-list">
        {rows.map((row, i) => {
          const name = nameOf(row)
          return (
            <li key={row.id} data-off={!row.enabled || undefined}>
              <Switch on={row.enabled} label={`Show ${name}`}
                onChange={enabled => setRows(rows.map(other => other.id === row.id ? { ...other, enabled } : other))} />
              <p><strong>{name}</strong>{SLIDE_KINDS[row.key].note && <small>{SLIDE_KINDS[row.key].note}</small>}</p>
              <div>
                {/* One of each kind stays in the list, to be switched on again. */}
                {copies(row.key).length > 1 && (
                  <button type="button" aria-label={`Remove ${name}`} onClick={() => setRows(rows.filter(({ id }) => id !== row.id))}><Trash2 size={17} aria-hidden="true" /></button>
                )}
                <button type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(row, -1)}><ArrowUp size={17} aria-hidden="true" /></button>
                <button type="button" aria-label={`Move ${name} down`} disabled={i === rows.length - 1} onClick={() => move(row, 1)}><ArrowDown size={17} aria-hidden="true" /></button>
              </div>
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status">{announcement}</p>

      <div className="slide-add">
        <label><span>Add another slide</span>
          <select value={adding} onChange={event => setAdding(event.target.value as SlideKey)}>
            {SLIDE_KEYS.map(key => <option key={key} value={key}>{SLIDE_KINDS[key].name}</option>)}
          </select>
        </label>
        <button type="button" className="aero-button aero-button-secondary" onClick={add} disabled={rows.length >= MAX_SLIDES}><Plus size={18} aria-hidden="true" /> Add</button>
      </div>

      {problem && <p className="mt-4 text-sm font-medium text-[var(--status-error)]" role="alert">{problem}</p>}
      <div className="admin-settings-actions">
        <button type="button" className="aero-button" onClick={() => void save()} disabled={saving || !changed || Boolean(problem)}>
          <Save size={18} aria-hidden="true" /> {saving ? 'Saving...' : 'Save slides'}
        </button>
        {changed && <button type="button" className="aero-button aero-button-secondary" disabled={saving} onClick={() => setRows(saved.map(withId))}>Undo changes</button>}
      </div>
    </SettingsCard>
  )
}
