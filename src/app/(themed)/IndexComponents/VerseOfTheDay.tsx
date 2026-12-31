'use client'

import { useEffect, useMemo, useState } from 'react'
import { collection, getDocs, orderBy, query } from 'firebase/firestore'

import type { ConditionData, MessageData } from '@/app/display/Components/Rotator/types'
import { db } from '@/lib/firebase'
import { readConditions } from '@/lib/firebase/messages'
import { isMessageActive, londonDay } from '@/lib/messageRules'
import { formatVerseReference, tidyVerseText } from '@/lib/quranSurahs'

const londonDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

interface QuranHomepageMessage {
  id: string
  quran: NonNullable<MessageData['quran']>
  conditions: ConditionData[]
}

function isUnconditionalMessage(conditions: ConditionData[]) {
  return conditions.length === 0 || conditions.every(condition => condition.type === 'normal')
}

function getQuranOfTheDay(messages: QuranHomepageMessage[]) {
  if (messages.length === 0) {
    return null
  }

  const londonDayKey = Number(londonDateFormatter.format(new Date()).replaceAll('-', ''))
  return messages[londonDayKey % messages.length]
}

export default function VerseOfTheDay() {
  const [messages, setMessages] = useState<QuranHomepageMessage[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const messagesQuery = query(collection(db, 'messages'), orderBy('createdAt', 'asc'))

    async function loadQuranMessages() {
      try {
        const snapshot = await getDocs(messagesQuery)
        const quranDocs = snapshot.docs.filter(docSnap => {
          const data = docSnap.data() as MessageData
          return data.sourceType === 'quran' && Boolean(data.quran) && isMessageActive(data, londonDay())
        })

        const loadedMessages = await Promise.all(
          quranDocs.map(async docSnap => {
            const data = docSnap.data() as MessageData

            return {
              id: docSnap.id,
              quran: data.quran!,
              conditions: (await readConditions(docSnap)) as ConditionData[],
            }
          })
        )

        if (!cancelled) {
          setMessages(
            loadedMessages.filter(message => isUnconditionalMessage(message.conditions))
          )
          setLoading(false)
        }
      } catch (error) {
        console.error('[homepage] Failed to load Quran messages:', error)
        if (!cancelled) {
          setMessages([])
          setLoading(false)
        }
      }
    }

    loadQuranMessages()

    return () => {
      cancelled = true
    }
  }, [])

  const quranOfTheDay = useMemo(() => getQuranOfTheDay(messages), [messages])
  const verseMeta = quranOfTheDay
    ? formatVerseReference(
        quranOfTheDay.quran.surah,
        quranOfTheDay.quran.startAyah,
        quranOfTheDay.quran.endAyah
      )
    : null

  return (
    <section className="px-4 pb-8 sm:px-6 lg:px-8" aria-labelledby="verse-title">
      <article
        className="relative mx-auto max-w-7xl overflow-hidden rounded-lg border border-[var(--secondary-color)] p-6 shadow-xl md:p-8"
        style={{
          background:
            'linear-gradient(135deg, var(--background-start), var(--background-end))',
        }}
      >
        <div
          className="pointer-events-none absolute right-0 top-0 h-36 w-36 rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--yellow) 30%, transparent), transparent 70%)',
          }}
        />

        <div className="relative z-10 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="verse-title" className="inline-flex items-center rounded-full border border-[var(--accent-color)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent-color)]">
              Verse of the Day
            </h2>
            {verseMeta && (
              <span className="rounded-full border border-[var(--border-color)] bg-[var(--surface-soft)] px-4 py-2 text-sm font-semibold text-[var(--accent-color)]">
                {verseMeta}
              </span>
            )}
          </div>

          {loading ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-24 animate-pulse rounded-lg bg-[var(--skeleton-bg)]" />
              <div className="h-24 animate-pulse rounded-lg bg-[var(--skeleton-bg)]" />
            </div>
          ) : quranOfTheDay ? (
            <div className="grid gap-4 lg:grid-cols-2 lg:items-center">
              <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-5 shadow-sm">
                <p
                  className="arabic leading-loose text-[var(--accent-color)]"
                  dir="rtl"
                  lang="ar"
                  style={{ fontSize: '1.9rem' }}
                >
                  {quranOfTheDay.quran.arabicText}
                </p>
              </div>

              <blockquote className="rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-5">
                <p className="text-base leading-8 text-[var(--text-color)] md:text-lg">
                  {tidyVerseText(quranOfTheDay.quran.englishText)}
                </p>
              </blockquote>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[var(--secondary-color)] p-6 text-[var(--text-color)]">
              No verse is available today.
            </div>
          )}
        </div>
      </article>
    </section>
  )
}
