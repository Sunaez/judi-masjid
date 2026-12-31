'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Save } from 'lucide-react'
import type { AnimationType } from '@/app/display/Components/Rotator/types'
import { saveMessage } from '@/lib/firebase/messages'
import { checkDraft, keepDraftFor, readDraftFor, toMessage, type Look, type MessageDraft } from '@/lib/messageDraft'
import { KIND_NAMES, londonDay, rulesSentence } from '@/lib/messageRules'
import Notification from '../DashBoardComponents/Notification'
import ContentFields from './ContentFields'
import Switch from './Switch'
import TvPreview from './TvPreview'
import WhenFields from './WhenFields'

export const MESSAGES_PATH = '/admin/dashboard/messages'
const KINDS = ['other', 'quran', 'hadith'] as const
const ANIMATIONS: { value: AnimationType; label: string }[] = [
  { value: 'fade', label: 'Fade in' }, { value: 'slide', label: 'Slide in' }, { value: 'zoom', label: 'Zoom in' }, { value: 'bounce', label: 'Bounce in' },
]

function LookFields({ language, look, onChange }: { language: 'Arabic' | 'English'; look: Look; onChange: (look: Look) => void }) {
  return (
    <div className="message-rule">
      <h3>{language}</h3>
      <div className="message-line">
        <select aria-label={`${language} animation`} value={look.animation} onChange={event => onChange({ ...look, animation: event.target.value as AnimationType })}>
          {ANIMATIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          <option value="word-appear">{language === 'Arabic' ? 'Word by word' : 'Letter by letter'}</option>
        </select>
        <label className="message-speed">over <input type="range" aria-label={`${language} animation length`} min={100} max={Math.max(2000, look.duration)} step={50} value={look.duration}
          aria-valuetext={`${look.duration / 1000} seconds`} onChange={event => onChange({ ...look, duration: Number(event.target.value) })} /> {(look.duration / 1000).toFixed(2).replace(/0$/, '')} s</label>
      </div>
    </div>
  )
}

/** Add or change one message. `initial` is what is saved now, or a starting point for a new one. */
export default function MessageForm({ id, draftKey, initial }: { id: string | null; draftKey: string; initial: MessageDraft }) {
  const router = useRouter()
  const [restored, setRestored] = useState(() => readDraftFor(draftKey) !== null)
  const [draft, setDraft] = useState(() => readDraftFor(draftKey) ?? initial)
  const [showProblems, setShowProblems] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const problemsRef = useRef<HTMLDivElement>(null)
  const done = useRef(false)

  const today = londonDay()
  const message = useMemo(() => toMessage(draft), [draft])
  const texts = draft[draft.kind]
  const problems = checkDraft(draft, today)
  const sentence = rulesSentence(message, today)
  const isChanged = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial])

  useEffect(() => {
    if (!done.current) keepDraftFor(draftKey, isChanged ? draft : null)
  }, [draftKey, draft, isChanged])

  const change = (part: Partial<MessageDraft>) => setDraft(current => ({ ...current, ...part }))

  const save = async () => {
    if (saving) return
    setError(null)
    if (problems.length > 0) {
      setShowProblems(true)
      requestAnimationFrame(() => problemsRef.current?.focus())
      return
    }
    setSaving(true)
    try {
      await saveMessage(id, message)
      done.current = true
      keepDraftFor(draftKey, null)
      router.push(`${MESSAGES_PATH}?saved=1`)
    } catch (failure) {
      console.error('Could not save the message:', failure)
      const { code, message: detail } = failure as { code?: string; message?: string }
      setError(code === 'not-found' ? 'This message was deleted while you were editing it. Use Duplicate on another one, or add it again.' : detail || 'The message could not be saved. Try again.')
      setSaving(false)
    }
  }
  const saveRef = useRef(save)
  useEffect(() => { saveRef.current = save })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const saveButton = <button type="button" className="aero-button" onClick={() => void save()} disabled={saving}><Save size={18} aria-hidden="true" /> {saving ? 'Saving…' : 'Save'}</button>

  return (
    <main id="admin-main" tabIndex={-1} className="admin-main message-editor">
      <div className="editor-heading">
        <div>
          <Link href={MESSAGES_PATH} className="message-back"><ArrowLeft size={16} aria-hidden="true" /> All messages</Link>
          <h1>{id ? 'Edit message' : 'New message'}</h1>
        </div>
      </div>
      {restored && isChanged && (
        <div className="editor-restored" role="status">
          <span>These are changes you had not saved.</span>
          <button type="button" onClick={() => { setDraft(initial); setRestored(false) }}>Discard them</button>
        </div>
      )}
      {showProblems && problems.length > 0 && (
        <div ref={problemsRef} tabIndex={-1} role="alert" className="message-problems">
          <strong>Before it can be saved:</strong>
          <ul>{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
        </div>
      )}
      <div className="message-columns">
        <aside className="message-side">
          <TvPreview message={message} />
          <p className="message-sentence" aria-live="polite">{draft.enabled ? sentence : <><span>Switched off. When it is on, it</span> {sentence[0].toLowerCase()}{sentence.slice(1)}</>}</p>
          <div className="message-save-side">{saveButton}</div>
        </aside>
        <div className="message-sections">
          <section aria-labelledby="message-what">
            <h2 id="message-what">What</h2>
            <div className="message-choices" role="group" aria-label="Kind of message">
              {KINDS.map(kind => <button key={kind} type="button" className="admin-choice" aria-pressed={draft.kind === kind} onClick={() => change({ kind })}>{KIND_NAMES[kind]}</button>)}
            </div>
            <ContentFields draft={draft} update={setDraft} />
          </section>
          <section aria-labelledby="message-when">
            <h2 id="message-when">When</h2>
            <Switch on={draft.enabled} onChange={enabled => change({ enabled })} label="Show this message" showLabel />
            <WhenFields draft={draft} onChange={change} />
          </section>
          <section aria-labelledby="message-look">
            <h2 id="message-look">Animation</h2>
            {!texts.arabic.trim() && !texts.english.trim() && <p className="message-hint">Write the message first, then choose how it appears.</p>}
            {texts.english.trim() && <LookFields language="English" look={draft.look.english} onChange={english => change({ look: { ...draft.look, english } })} />}
            {texts.arabic.trim() && <LookFields language="Arabic" look={draft.look.arabic} onChange={arabic => change({ look: { ...draft.look, arabic } })} />}
          </section>
          <div className="message-save-below">{saveButton}</div>
        </div>
      </div>
      {error && <Notification type="error" message={error} onDone={() => setError(null)} />}
    </main>
  )
}
