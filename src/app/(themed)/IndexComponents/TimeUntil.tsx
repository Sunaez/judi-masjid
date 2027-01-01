// src/app/IndexComponents/TimeUntil.tsx
'use client'

import { useState, useEffect, useMemo } from 'react'
import { mosqueTimeOnDate } from '@/lib/mosqueClock'
import { usePrayerTimesContext } from '../../display/context/PrayerTimesContext'

type TimeUntilProps = {
  eventName?: string
  eventTime?: Date
  /** Hide the "Time until …" label when the surrounding card already names the prayer. */
  showLabel?: boolean
}

// Digit pools - constant, no need to recalculate
const H_TENS = [0, 1, 2]
const DIGITS = Array.from({ length: 10 }, (_, i) => i)
const M_TENS = [0, 1, 2, 3, 4, 5]

type PrayerEvent = {
  name: string
  time: Date
}

// Each reel cell is taller than 1em so Poppins' digits aren't clipped at the top or bottom.
const CELL_EM = 1.25

function DigitColumn({ pool, digit }: { pool: number[]; digit: number }) {
  return (
    <div className="overflow-hidden" style={{ height: `${CELL_EM}em` }}>
      <ul
        className="m-0 p-0 text-center transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `translateY(-${digit * CELL_EM}em)` }}
      >
        {pool.map(d => (
          <li key={d} style={{ height: `${CELL_EM}em`, lineHeight: `${CELL_EM}em` }}>
            {d}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function TimeUntil({ eventName, eventTime, showLabel = true }: TimeUntilProps = {}) {
  // Get prayer times from context (only needed if no props provided)
  const { prayerTimes, isLoading, error } = usePrayerTimesContext()
  const autoMode = !eventName || !eventTime

  // 1) ticking clock
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  // 2) Find the next prayer time (only in auto mode)
  const nextPrayer = useMemo(() => {
    if (!autoMode) return null
    if (!prayerTimes) return null

    // The masjid's wall clock, whatever time zone the visitor's device is in.
    const toDate = (timeString: string) => {
      const [h, m] = timeString.split(':').map(Number)
      return mosqueTimeOnDate(h, m)
    }

    // All prayer and jamaat times for the day, in chronological order
    // NOTE: Sunrise is excluded as it's not a prayer or jamaat
    const prayers: PrayerEvent[] = ([
      { name: 'Fajr', time: prayerTimes.fajrStart },
      { name: 'Fajr Jamʿā', time: prayerTimes.fajrJamaat },
      { name: 'Dhuhr', time: prayerTimes.dhuhrStart },
      { name: 'Dhuhr Jamʿā', time: prayerTimes.dhuhrJamaat },
      { name: 'ʿAṣr', time: prayerTimes.asrStart },
      { name: 'ʿAṣr Jamʿā', time: prayerTimes.asrJamaat },
      { name: 'Maghrib', time: prayerTimes.maghrib },
      { name: 'ʿIshā', time: prayerTimes.ishaStart },
    ] as { name: string; time: string | null }[])
      // A missing time is skipped.
      .flatMap(({ name, time }) => time ? [{ name, time: toDate(time) }] : [])

    // Find the first prayer time that's still in the future
    return prayers.find(prayer => prayer.time.getTime() > now.getTime()) || null
  }, [autoMode, prayerTimes, now])

  // 3) Determine which event to use (auto-detected or provided)
  const currentEventName = autoMode ? nextPrayer?.name : eventName
  const currentEventTime = autoMode ? nextPrayer?.time : eventTime

  // 4) time difference
  const diffMs = currentEventTime ? currentEventTime.getTime() - now.getTime() : 0

  // 3) compute HH:MM:SS & split - memoized (always call, even if diffMs <= 0)
  const { ht, ho, mt, mo, st, so } = useMemo(() => {
    const totalS = Math.max(0, Math.floor(diffMs / 1000)) // Clamp to 0
    const H = Math.floor(totalS / 3600)
    const M = Math.floor((totalS % 3600) / 60)
    const S = totalS % 60
    const pad2   = (n: number) => n.toString().padStart(2, '0')
    const [ht, ho] = pad2(H).split('').map(Number)
    const [mt, mo] = pad2(M).split('').map(Number)
    const [st, so] = pad2(S).split('').map(Number)

    return { ht, ho, mt, mo, st, so }
  }, [diffMs])

  // 6) Handle loading, error, and no next prayer states (only in auto mode)
  if (autoMode && isLoading) {
    return (
      <div className="w-full py-2 text-center text-sm md:text-xs">
        Loading prayer times...
      </div>
    )
  }

  if (autoMode && error && !prayerTimes) {
    return (
      <div className="w-full py-2 text-center text-sm md:text-xs text-red-500">
        Error loading prayer times
      </div>
    )
  }

  if (!currentEventName || !currentEventTime || diffMs <= 0) {
    return (
      <div className="w-full py-2 text-center text-sm md:text-xs">
        {autoMode ? 'No more prayers today' : 'Started'}
      </div>
    )
  }

  return (
    <div className="w-full text-[var(--text-color)] py-2">
      <div className="flex flex-col md:flex-row items-center justify-center
                      space-y-2 md:space-y-0 md:space-x-4">
        {showLabel && (
          <div className="text-xl md:text-2xl lg:text-3xl font-semibold text-center">
            Time until{' '}
            <span className="text-[var(--accent-color)]">
              {currentEventName}
            </span>
          </div>
        )}

        {/* Clock */}
        <span className="sr-only">{showLabel ? '' : `Time until ${currentEventName}: `}{ht}{ho} hours, {mt}{mo} minutes, {st}{so} seconds</span>
        <div aria-hidden="true" className="inline-flex tabular-nums text-2xl md:text-3xl lg:text-4xl overflow-hidden">
          {[
            { unit: 'hours', tens: ht, ones: ho, tensPool: H_TENS },
            { unit: 'minutes', tens: mt, ones: mo, tensPool: M_TENS },
            { unit: 'seconds', tens: st, ones: so, tensPool: M_TENS },
          ].map(({ unit, tens, ones, tensPool }, idx) => (
            <div key={unit} className="flex items-start">
              {idx > 0 && <div className="px-1 select-none" style={{ lineHeight: `${CELL_EM}em` }}>:</div>}
              <div className="flex flex-col items-center">
                <div className="flex">
                  <DigitColumn pool={tensPool} digit={tens} />
                  <DigitColumn pool={DIGITS} digit={ones} />
                </div>
                {!showLabel && <span className="countdown-unit">{unit}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
