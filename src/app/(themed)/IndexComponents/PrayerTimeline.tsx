'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'

import { getPrayerTimesByDate, getTomorrowDateString } from '@/lib/firebase/prayerTimes'
import { getJumuahTime, isFriday } from '@/lib/jumuah'
import { mosqueTimeOnDate } from '@/lib/mosqueClock'
import { getNextPrayer, type NextPrayer } from '@/lib/prayerTimeUtils'
import { normalizePrayerTimes } from '@/lib/normalizePrayerTimes'
import { readTimetable } from '@/lib/timetableCache'
import { usePrayerTimesContext } from '../../display/context/PrayerTimesContext'
import TimeUntil from './TimeUntil'

const ICON_MAP: Record<string, string> = {
  Fajr: '/Icons/icon-fajr.svg',
  Sunrise: '/Icons/icon-sunrise.svg',
  Dhuhr: '/Icons/icon-dhuhr.svg',
  "Jumu'ah": '/Icons/icon-dhuhr.svg',
  Asr: '/Icons/icon-asr.svg',
  Maghrib: '/Icons/icon-maghrib.svg',
  Isha: '/Icons/icon-isha.svg',
}

const PRE_EVENT_HOURS = 1
const POST_EVENT_HOURS = 1
const BAR_HEIGHT = 16
const BAR_BG_COLOR = 'var(--secondary-color)'
const BAR_FILL_COLOR = 'var(--accent-color)'
const BAR_BORDER_RADIUS = BAR_HEIGHT
const ICON_SIZE_MOBILE = 20
const WRAPPER_MOBILE = 32
const LABEL_ABOVE_GAP = 4
const LABEL_BELOW_GAP = 4
const TICK_INTERVAL = 5_000
const TOMORROW_RETRY_MS = 5 * 60_000

type Event = {
  name: string
  time: Date
  timeString: string
  type: 'prayer' | 'sunrise'
}

// Prayer times are the masjid's wall clock, whatever time zone the visitor's device is in.
function toDate(timeString: string, dayOffset = 0): Date {
  const [hours, minutes] = timeString.split(':').map(Number)
  return mosqueTimeOnDate(hours, minutes, new Date(), dayOffset)
}

/** After Isha, the countdown points at tomorrow's Fajr. Its time is fetched only then. */
function useTomorrowFajr(enabled: boolean): NextPrayer | null {
  const [fajr, setFajr] = useState<{ date: string; time: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const tomorrow = enabled ? getTomorrowDateString() : null

  useEffect(() => {
    if (!tomorrow || fajr?.date === tomorrow) return
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const tryAgainLater = () => { if (!cancelled) retry = setTimeout(() => setAttempt(count => count + 1), TOMORROW_RETRY_MS) }
    const cached = readTimetable(tomorrow)
    if (cached?.fajrJamaat) {
      setFajr({ date: tomorrow, time: cached.fajrJamaat })
      return
    }
    getPrayerTimesByDate(tomorrow)
      .then(record => {
        const time = normalizePrayerTimes(record)?.fajrJamaat
        if (!time) tryAgainLater()
        else if (!cancelled) setFajr({ date: tomorrow, time })
      })
      .catch(error => {
        console.warn("[PrayerTimeline] couldn't load tomorrow's Fajr:", error)
        tryAgainLater()
      })
    return () => { cancelled = true; clearTimeout(retry) }
  }, [tomorrow, fajr?.date, attempt])

  if (!tomorrow || fajr?.date !== tomorrow) return null
  return { name: 'Fajr', time: fajr.time, at: toDate(fajr.time, 1) }
}

export default function PrayerTimeline() {
  const { prayerTimes: times, isDayMissing, jumuahTimes, isLoading, error } = usePrayerTimesContext()
  // A failed refresh must not hide times we already have.
  const isError = !!error && !times
  // No clock until mounted: the server render (cached for minutes) must match the first browser render.
  const [now, setNow] = useState<Date | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), TICK_INTERVAL)
    return () => clearInterval(id)
  }, [])

  const { events, range } = useMemo(() => {
    if (!times) return { events: [], range: null }

    // On Fridays Jumu'ah takes Dhuhr's place.
    const midday = isFriday() ? { name: "Jumu'ah", time: getJumuahTime(new Date(), jumuahTimes) } : { name: 'Dhuhr', time: times.dhuhrJamaat }
    const rows: { name: string; type: Event['type']; timeString: string | null }[] = [
      { name: 'Fajr', type: 'prayer', timeString: times.fajrJamaat },
      { name: 'Sunrise', type: 'sunrise', timeString: times.sunrise },
      { name: midday.name, type: 'prayer', timeString: midday.time },
      { name: 'Asr', type: 'prayer', timeString: times.asrJamaat },
      { name: 'Maghrib', type: 'prayer', timeString: times.maghrib },
      { name: 'Isha', type: 'prayer', timeString: times.ishaJamaat },
    ]
    // A missing time is left off the timeline.
    const nextEvents: Event[] = rows.flatMap(({ timeString, ...row }) => timeString ? [{ ...row, timeString, time: toDate(timeString) }] : [])
    if (nextEvents.length === 0) return { events: [], range: null }

    const start = new Date(nextEvents[0].time.getTime() - PRE_EVENT_HOURS * 3_600_000)
    const end = new Date(nextEvents[nextEvents.length - 1].time.getTime() + POST_EVENT_HOURS * 3_600_000)

    return { events: nextEvents, range: { start, end } }
  }, [times, jumuahTimes])

  const totalMs = useMemo(() => {
    if (!range) return 0
    return range.end.getTime() - range.start.getTime()
  }, [range])

  const computeOffset = useCallback((event: Event) => {
    if (!range) return {}

    return {
      position: 'absolute' as const,
      left: `${((event.time.getTime() - range.start.getTime()) / totalMs) * 100}%`,
      transform: 'translateX(-50%)',
    }
  }, [range, totalMs])

  useEffect(() => {
    if (!range || !now || !scrollRef.current || !innerRef.current) return

    const container = scrollRef.current
    const width = innerRef.current.scrollWidth
    const percent = (now.getTime() - range.start.getTime()) / (range.end.getTime() - range.start.getTime())
    const scrollPos = Math.min(Math.max(0, percent), 1) * width

    container.scrollTo({ left: scrollPos - container.offsetWidth / 2, behavior: 'auto' })
  }, [now, range])

  const todaysNext = useMemo(() => (now ? getNextPrayer(times, now, jumuahTimes) : null), [times, now, jumuahTimes])
  const tomorrowsFajr = useTomorrowFajr(Boolean(now && times && !todaysNext))
  const nextEvent = todaysNext ?? tomorrowsFajr
  const following = useMemo(
    () => (todaysNext && getNextPrayer(times, todaysNext.at, jumuahTimes)) || null,
    [times, todaysNext, jumuahTimes]
  )

  if (isDayMissing || (times && !range)) {
    return (
      <div className="py-8 text-center">
        <p>No prayer times for today yet</p>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="py-8 text-center text-red-500">
        <p>Failed to load prayer timeline</p>
      </div>
    )
  }

  if (isLoading || !range || !now) {
    return (
      <div className="animate-pulse py-12">
        <div className="h-16 rounded" style={{ backgroundColor: 'var(--skeleton-bg)' }} />
      </div>
    )
  }

  const passedPct = Math.min(
    100,
    Math.max(0, ((now.getTime() - range.start.getTime()) / totalMs) * 100)
  )

  return (
    <div className="flex flex-1 flex-col">
      {/* The track needs width; on phones the table above already lists every time. */}
      <div ref={scrollRef} role="img" aria-label="Today's prayers on a timeline" className="prayer-timeline-track hidden overflow-x-auto overflow-y-hidden py-12 sm:block">
        <div ref={innerRef} className="relative w-full min-w-[600px] py-6">
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: 0,
              right: 0,
              height: BAR_HEIGHT,
              background: BAR_BG_COLOR,
              borderRadius: BAR_BORDER_RADIUS,
              transform: 'translateY(-50%)',
            }}
          />

          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: 0,
              width: `${passedPct}%`,
              height: BAR_HEIGHT,
              background: BAR_FILL_COLOR,
              borderRadius: BAR_BORDER_RADIUS,
              transform: 'translateY(-50%)',
            }}
          />

          {events.map(event => {
            const passed = now >= event.time
            const isAbove = event.type === 'sunrise'
            const bgColor =
              event.type === 'sunrise'
                ? passed
                  ? 'var(--yellow)'
                  : 'var(--secondary-color)'
                : passed
                ? 'var(--accent-color)'
                : 'var(--secondary-color)'
            const filter = passed ? 'var(--timeline-active-icon-filter)' : 'var(--timeline-idle-icon-filter)'

            return (
              <div
                key={event.name}
                className="flex flex-col items-center"
                style={{
                  ...computeOffset(event),
                  top: isAbove ? 'calc(-60%)' : 'calc(15%)',
                }}
              >
                {isAbove && (
                  <div style={{ marginBottom: LABEL_ABOVE_GAP, textAlign: 'center' }}>
                    <div className="text-xs font-bold">{event.timeString}</div>
                    <div className="text-xs">{event.name}</div>
                  </div>
                )}

                <div
                  style={{
                    width: `${WRAPPER_MOBILE}px`,
                    height: `${WRAPPER_MOBILE}px`,
                    borderRadius: '50%',
                    backgroundColor: bgColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Image
                    src={ICON_MAP[event.name]}
                    width={ICON_SIZE_MOBILE}
                    height={ICON_SIZE_MOBILE}
                    alt={event.name}
                    style={{ filter }}
                  />
                </div>

                {!isAbove && (
                  <div style={{ marginTop: LABEL_BELOW_GAP, textAlign: 'center' }}>
                    <div className="text-xs font-semibold">{event.name}</div>
                    <div className="text-xs font-bold">{event.timeString}</div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="prayer-next-panel">
        <p className="eyebrow">Next jama&apos;at</p>
        {nextEvent ? (
          <>
            <p className="prayer-next-line">
              <span className="text-[var(--accent-color)]">{nextEvent.name}</span>
              {nextEvent === tomorrowsFajr ? ' tomorrow' : ''} at {nextEvent.time}
            </p>
            <TimeUntil eventName={nextEvent.name} eventTime={nextEvent.at} showLabel={false} />
            {following && <p className="prayer-next-after">Then {following.name} at {following.time}</p>}
          </>
        ) : (
          <>
            <p className="prayer-next-line">{times?.ishaJamaat ? <>All of today&apos;s prayers have been prayed</> : <>No more jama&apos;at times for today</>}</p>
            <p className="text-sm text-[var(--text-muted)]">Tomorrow&apos;s Fajr time will appear here shortly.</p>
          </>
        )}
      </div>

      <p className="mt-4 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        Maghrib is prayed at the Athaan. Use the Jama&apos;at column for congregational times.
      </p>
    </div>
  )
}
