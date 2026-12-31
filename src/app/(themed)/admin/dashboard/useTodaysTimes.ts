'use client'

import { useCallback, useEffect, useState } from 'react'
import { getPrayerTimesByDate } from '@/lib/firebase/prayerTimes'
import { mosqueDateKey } from '@/lib/mosqueClock'
import type { PrayerTimes } from '@/lib/normalizePrayerTimes'

const REFRESH_MS = 15 * 60_000

/** The time now, moving on every minute and when the page comes back into view. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      clearTimeout(timer)
      setNow(new Date())
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000))
    }
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000))
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

/** Today's saved times, read again now and then and at midnight. */
export function useTodaysTimes(now: Date): { times: PrayerTimes | null; state: 'loading' | 'ready' | 'failed' } {
  const date = mosqueDateKey(now)
  const [loaded, setLoaded] = useState<{ date: string; times: PrayerTimes | null; failed?: boolean } | null>(null)
  const load = useCallback(() => getPrayerTimesByDate(date).then(
    times => setLoaded({ date, times }),
    error => {
      console.error('Could not load today’s times:', error)
      // Times already shown for today are still right.
      setLoaded(current => (current?.date === date && !current.failed ? current : { date, times: null, failed: true }))
    },
  ), [date])
  useEffect(() => {
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])
  if (loaded?.date !== date) return { times: null, state: 'loading' }
  return { times: loaded.times, state: loaded.failed ? 'failed' : 'ready' }
}
