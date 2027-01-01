'use client'

import { useEffect, useMemo, useState } from 'react'
import useValidMessages from '@/app/display/Components/Rotator/Conditions'
import { useJumuahTimes } from '@/app/hooks/useJumuahTimes'
import { useWeather } from '@/app/hooks/useWeather'
import { subscribeMessages, type SavedMessage } from '@/lib/firebase/messages'
import { isConditional, isShowable } from '@/lib/messageRules'
import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { recoveringSubscription } from '@/lib/recoveringSubscription'

const NONE: SavedMessage[] = []

/**
 * Every message, and which the display picks from at this minute, by the display's own checks.
 * `conditional` are due because of a rule; `normal` have none.
 */
export function useMessagesNow(times: PrayerTimes | null) {
  const [messages, setMessages] = useState<SavedMessage[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => recoveringSubscription<SavedMessage[]>(subscribeMessages, next => { setMessages(next); setFailed(false) }, error => {
    console.error('Could not load the messages:', error)
    setFailed(true)
  }), [])
  const matching = useValidMessages(messages ?? NONE, times, useWeather().weather?.condition ?? null, useJumuahTimes()) as SavedMessage[]
  return useMemo(() => {
    const due = matching.filter(isShowable)
    return { messages, failed, conditional: due.filter(isConditional), normal: due.filter(message => !isConditional(message)) }
  }, [messages, failed, matching])
}
