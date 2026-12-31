'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { Copy, Ellipsis, MessageSquarePlus, Pencil, Play, Search, Trash2 } from 'lucide-react'
import { useDueMessages } from '@/app/display/Components/Rotator/Conditions'
import { useWeather } from '@/app/hooks/useWeather'
import { deleteMessage, setMessageEnabled, subscribeMessages, type SavedMessage } from '@/lib/firebase/messages'
import { getPrayerTimesByDate, getTodayDateString } from '@/lib/firebase/prayerTimes'
import { conditionalFirst, describeRules, isShowable, KIND_NAMES, londonDay, messageReference, messageText, rulesSentence } from '@/lib/messageRules'
import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { tidyVerseText } from '@/lib/quranSurahs'
import { recoveringSubscription } from '@/lib/recoveringSubscription'
import AdminDialog from '../../AdminComponents/AdminDialog'
import NavBar from '../../AdminComponents/NavBar'
import Notification from '../DashBoardComponents/Notification'
import { MESSAGES_PATH } from './MessageForm'
import Switch from './Switch'
import TvPreview from './TvPreview'

type Status = 'now' | 'paused' | 'scheduled' | 'off' | 'ended' | 'broken'
const STATUS_NAMES: Record<Status, string> = { now: 'Showing now', paused: 'Paused for now', scheduled: 'Scheduled', off: 'Off', ended: 'Ended', broken: 'Can’t be shown: edit and save it' }
const FILTERS: { name: string; statuses: Status[] | null }[] = [
  { name: 'All', statuses: null },
  { name: 'Showing now', statuses: ['now'] },
  { name: 'Scheduled', statuses: ['scheduled', 'paused'] },
  { name: 'Off', statuses: ['off', 'ended', 'broken'] },
]
const PRAYER_REFRESH_MS = 15 * 60_000

function useTodaysTimes(): PrayerTimes | null {
  const [times, setTimes] = useState<PrayerTimes | null>(null)
  useEffect(() => {
    let stopped = false
    const load = () => getPrayerTimesByDate(getTodayDateString()).then(
      found => { if (!stopped) setTimes(found) },
      error => console.error('Could not load today’s times:', error),
    )
    void load()
    const timer = setInterval(load, PRAYER_REFRESH_MS)
    return () => { stopped = true; clearInterval(timer) }
  }, [])
  return times
}

/** Plain letters only, so "quran", "Qur’an" and "al-kahf", "Al Kahf" find each other. */
const searchable = (text: string) => text.normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase()

export default function MessagesPage() {
  const router = useRouter()
  const [messages, setMessages] = useState<SavedMessage[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(FILTERS[0])
  const [previewing, setPreviewing] = useState<SavedMessage | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'delete'; message: string; undo?: () => Promise<void> } | null>(null)

  useEffect(() => recoveringSubscription<SavedMessage[]>(subscribeMessages, next => { setMessages(next); setFailed(false) }, error => {
    console.error('Could not load the messages:', error)
    setFailed(true)
  }), [])

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('saved')) return
    setToast({ type: 'success', message: 'Message saved' })
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  // The display's own check, so "Showing now" is what the TV would pick from at this minute.
  const all = useMemo(() => messages ?? [], [messages])
  const due = useDueMessages(all, useTodaysTimes(), useWeather().weather?.condition ?? null)
  const today = londonDay()
  const rows = useMemo(() => {
    const dueNow = new Set(due.map(({ id }) => id))
    const now = new Set(conditionalFirst(due).map(({ id }) => id))
    return all.map(message => {
      const status: Status = !isShowable(message) ? 'broken'
        : message.enabled === false ? 'off'
        : message.endDate && message.endDate < today ? 'ended'
        : now.has(message.id) ? 'now'
        : dueNow.has(message.id) ? 'paused' : 'scheduled'
      const { arabic, english: original } = messageText(message)
      const english = message.sourceType === 'quran' ? tidyVerseText(original) : original
      const kind = KIND_NAMES[message.sourceType] ?? 'Message'
      const reference = status === 'broken' ? '' : messageReference(message)
      const rule = status === 'broken' ? '' : describeRules(message, today)
      return { message, status, kind, reference, rule, text: (english || arabic).replace(/\s+/g, ' '), name: reference || (english || arabic).slice(0, 60) || kind, words: searchable([kind, reference, rule, english, arabic].join(' ')) }
    })
  }, [all, due, today])

  const wanted = searchable(search)
  const found = rows.filter(({ words }) => words.includes(wanted))
  const shown = found.filter(({ status }) => !filter.statuses || filter.statuses.includes(status))

  const paused = rows.filter(({ status }) => status === 'paused').length

  const report = (error: unknown, fallback: string) => {
    console.error(fallback, error)
    setToast({ type: 'error', message: (error as Error).message || fallback })
  }
  const toggle = (message: SavedMessage, enabled: boolean) => setMessageEnabled(message.id, enabled).catch(error => report(error, 'The message could not be changed.'))
  const remove = async (message: SavedMessage, name: string) => {
    try {
      const undo = await deleteMessage(message.id)
      setToast({ type: 'delete', message: `Deleted: ${name}`, undo })
    } catch (error) {
      report(error, 'The message could not be deleted.')
    }
  }
  const undo = async (restore: () => Promise<void>) => {
    try {
      await restore()
      setToast({ type: 'success', message: 'The message is back' })
    } catch (error) {
      report(error, 'The message could not be put back.')
    }
  }

  return (
    <>
      <NavBar />
      <main id="admin-main" tabIndex={-1} className="admin-main admin-editor">
        <div className="editor-heading">
          <h1>Messages</h1>
          <Link href={`${MESSAGES_PATH}/new`} className="aero-button"><MessageSquarePlus size={18} aria-hidden="true" /> New message</Link>
        </div>
        <div className="message-tools">
          <label className="message-search"><Search size={17} aria-hidden="true" /><span className="sr-only">Search messages</span>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search" />
          </label>
          <div className="message-choices" role="group" aria-label="Which messages">
            {FILTERS.map(option => (
              <button key={option.name} type="button" className="admin-choice" aria-pressed={filter === option} onClick={() => setFilter(option)}>
                {option.name} <span className="message-count">{found.filter(({ status }) => !option.statuses || option.statuses.includes(status)).length}</span>
              </button>
            ))}
          </div>
        </div>
        {paused > 0 && <p className="message-paused" role="status">A message with a rule is showing, so the {paused} without one {paused === 1 ? 'is' : 'are'} paused until it finishes.</p>}
        {failed && <p role="alert" className="message-problems">The messages could not be loaded. Trying again by itself.</p>}
        {!messages && !failed && <div className="admin-loading" role="status">Loading messages…</div>}
        {messages && shown.length === 0 && (
          <div className="admin-empty">
            <strong>{messages.length === 0 ? 'No messages yet' : 'No messages match'}</strong>
            {messages.length === 0 ? 'Add an announcement, a verse or a hadith for the display.' : <button type="button" className="aero-button aero-button-secondary" onClick={() => { setSearch(''); setFilter(FILTERS[0]) }}>Show all</button>}
          </div>
        )}
        {shown.length > 0 && (
          <ul className="message-list">
            {shown.map(({ message, status, kind, reference, rule, text, name }) => (
              <li key={message.id} data-status={status}>
                <Switch on={message.enabled !== false} onChange={on => void toggle(message, on)} label={`Show ${name}`} />
                <Link href={`${MESSAGES_PATH}/${message.id}`} className="message-name" dir="auto">
                  <span className="message-kind">{kind}</span>{reference && <strong>{reference}</strong>}<span className="message-text">{text}</span>
                </Link>
                <span className="message-when">{rule}<small>{STATUS_NAMES[status]}</small></span>
                <Menu as="div" className="message-menu">
                  <MenuButton className="message-menu-button" aria-label={`More for ${name}`}><Ellipsis size={19} aria-hidden="true" /></MenuButton>
                  <MenuItems className="public-theme message-menu-items" anchor={{ to: 'bottom end', gap: 4, padding: 8 }} modal={false}>
                    <MenuItem><Link href={`${MESSAGES_PATH}/${message.id}`}><Pencil size={16} aria-hidden="true" /> Edit</Link></MenuItem>
                    <MenuItem><button type="button" onClick={() => setPreviewing(message)}><Play size={16} aria-hidden="true" /> Preview</button></MenuItem>
                    <MenuItem><button type="button" onClick={() => router.push(`${MESSAGES_PATH}/new?from=${message.id}`)}><Copy size={16} aria-hidden="true" /> Duplicate</button></MenuItem>
                    <MenuItem><button type="button" data-danger onClick={() => void remove(message, name)}><Trash2 size={16} aria-hidden="true" /> Delete</button></MenuItem>
                  </MenuItems>
                </Menu>
              </li>
            ))}
          </ul>
        )}
      </main>
      {previewing && (
        <AdminDialog open wide onClose={() => setPreviewing(null)} title="Preview" description={rulesSentence(previewing, today)}>
          <TvPreview message={previewing} autoPlay />
        </AdminDialog>
      )}
      {toast && <Notification key={toast.message} type={toast.type} message={toast.message} onDone={() => setToast(null)}
        action={toast.undo && { label: 'Undo', onClick: () => void undo(toast.undo!) }} duration={toast.undo ? 12_000 : undefined} />}
    </>
  )
}
