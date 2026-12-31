'use client'

import { useEffect, useRef, useState } from 'react'
import { checkVerses, type MessageDraft } from '@/lib/messageDraft'
import { SURAH_LIST } from '@/lib/quranSurahs'
import { fetchVerses, MAX_VERSES } from '@/lib/quranText'

type Update = (change: (draft: MessageDraft) => MessageDraft) => void
type Verses = MessageDraft['quran']
const COLLECTIONS = ['Sahih al-Bukhari', 'Sahih Muslim', 'Sunan Abi Dawud', 'Jami` at-Tirmidhi', 'Sunan an-Nasa’i', 'Sunan Ibn Majah', 'Mishkat al-Masabih', 'Riyad as-Salihin']
const GRADES = ['Sahih', 'Hasan', 'Da’if']
const TYPING_PAUSE_MS = 500

function VersePicker({ verses, update }: { verses: Verses; update: Update }) {
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const request = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => { request.current++; clearTimeout(timer.current) }, [])

  const tooMany = Number(verses.to || verses.from) - Number(verses.from) >= MAX_VERSES
  const problem = verses.surah && verses.from ? checkVerses(verses) ?? (tooMany ? `Choose up to ${MAX_VERSES} ayahs, or type the text yourself.` : null) : null

  const load = async (chosen: Verses) => {
    const version = ++request.current
    setState('loading')
    try {
      const text = await fetchVerses(chosen.surah, Number(chosen.from), Number(chosen.to || chosen.from))
      if (version !== request.current) return
      update(draft => ({ ...draft, quran: { ...draft.quran, ...text } }))
      setState('idle')
    } catch (error) {
      if (version !== request.current) return
      console.error('Could not load the verses:', error)
      setState('failed')
    }
  }

  // Choosing an ayah fills in its text, a moment after the last digit.
  const choose = (change: Partial<Verses>) => {
    const chosen = { ...verses, ...change }
    // The old text belongs to another verse, so it can't stay under the new reference.
    update(draft => ({ ...draft, quran: { ...chosen, arabic: '', english: '' } }))
    request.current++
    clearTimeout(timer.current)
    setState('idle')
    if (checkVerses(chosen) || Number(chosen.to || chosen.from) - Number(chosen.from) >= MAX_VERSES) return
    setState('loading')
    timer.current = setTimeout(() => { void load(chosen) }, TYPING_PAUSE_MS)
  }

  return (
    <>
      <div className="message-fields message-fields-verse">
        <label>Surah
          <select value={verses.surah} onChange={event => choose({ surah: event.target.value, from: '', to: '' })}>
            <option value="">Choose a surah</option>
            {SURAH_LIST.map(({ no, english, arabic }) => <option key={no} value={no}>{no}. {english.replace(/`/g, '’')} ({arabic})</option>)}
          </select>
        </label>
        <label>Ayah<input type="number" min={1} inputMode="numeric" value={verses.from} disabled={!verses.surah} onChange={event => choose({ from: event.target.value })} /></label>
        <label>To (optional)<input type="number" min={1} inputMode="numeric" value={verses.to} disabled={!verses.from} onChange={event => choose({ to: event.target.value })} /></label>
      </div>
      <p className="message-hint" role="status" data-problem={problem || state === 'failed' ? '' : undefined}>
        {problem ?? (state === 'loading' ? 'Getting the text…'
          : state === 'failed' ? <>The text could not be loaded. <button type="button" onClick={() => void load(verses)}>Try again</button> or type it below.</>
          : 'The Arabic and English fill in by themselves.')}
      </p>
    </>
  )
}

export default function ContentFields({ draft, update }: { draft: MessageDraft; update: Update }) {
  const { kind, hadith } = draft
  const { arabic, english } = draft[kind]
  const setText = (text: Partial<{ arabic: string; english: string }>) => update(current => ({ ...current, [kind]: { ...current[kind], ...text } }))
  const setHadith = (change: Partial<MessageDraft['hadith']>) => update(current => ({ ...current, hadith: { ...current.hadith, ...change } }))

  return (
    <>
      {kind === 'quran' && <VersePicker verses={draft.quran} update={update} />}
      {kind === 'hadith' && (
        <div className="message-fields message-fields-hadith">
          <label>Collection<input type="text" list="hadith-collections" value={hadith.author} onChange={event => setHadith({ author: event.target.value })} /></label>
          <label>Number<input type="number" min={1} inputMode="numeric" value={hadith.number} onChange={event => setHadith({ number: event.target.value })} /></label>
          <label>Grade<input type="text" list="hadith-grades" value={hadith.grade} onChange={event => setHadith({ grade: event.target.value })} /></label>
          <datalist id="hadith-collections">{COLLECTIONS.map(name => <option key={name} value={name.replace(/`/g, '’')} />)}</datalist>
          <datalist id="hadith-grades">{GRADES.map(name => <option key={name} value={name} />)}</datalist>
        </div>
      )}
      <div className="message-texts">
        <label>{kind === 'other' ? 'Announcement' : 'English'}
          <textarea rows={kind === 'other' ? 4 : 5} value={english} onChange={event => setText({ english: event.target.value })}
            placeholder={kind === 'other' ? 'Community iftar this Saturday at 6pm' : undefined} />
        </label>
        <label>{kind === 'other' ? 'Arabic (optional)' : 'Arabic'}
          <textarea rows={kind === 'other' ? 2 : 5} dir="rtl" lang="ar" className="arabic" value={arabic} onChange={event => setText({ arabic: event.target.value })} />
        </label>
      </div>
    </>
  )
}
