'use client'

import { useEffect, useMemo, useState } from 'react'
import { useDueMessages } from '@/app/display/Components/Rotator/Conditions'
import { useWeather } from '@/app/hooks/useWeather'
import { subscribeMessages, type SavedMessage } from '@/lib/firebase/messages'
import { conditionalFirst, isShowable } from '@/lib/messageRules'
import type { PrayerTimes } from '@/lib/normalizePrayerTimes'
import { recoveringSubscription } from '@/lib/recoveringSubscription'

const NONE: SavedMessage[] = []

/** Every message, and which the display would pick from at this minute, by the display's own checks. */
export function useMessagesNow(times: PrayerTimes | null) {
  const [messages, setMessages] = useState<SavedMessage[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => recoveringSubscription<SavedMessage[]>(subscribeMessages, next => { setMessages(next); setFailed(false) }, error => {
    console.error('Could not load the messages:', error)
    setFailed(true)
  }), [])
  const matching = useDueMessages(messages ?? NONE, times, useWeather().weather?.condition ?? null) as SavedMessage[]
  return useMemo(() => {
    const due = matching.filter(isShowable)
    const showing = conditionalFirst(due)
    return { messages, failed, showing, paused: due.filter(message => !showing.includes(message)) }
  }, [messages, failed, matching])
}
