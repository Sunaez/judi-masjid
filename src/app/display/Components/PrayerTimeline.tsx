'use client'

import { mosqueTimeOnDate } from '@/lib/mosqueClock';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import TimeUntil from './TimeUntil'
import { usePrayerTimesContext } from '../context/PrayerTimesContext'
import { useDebugContext } from '../context/DebugContext'
import type { JumuahTimes } from '@/lib/jumuah'
import { getJamaatRows, JUMUAH } from '@/lib/prayerTimeUtils'
import { IndicatorLight } from '../ThemeProvider'
import { SIMULATED_ERROR_INTERVAL_MS } from '../context/constants'

const ICON_MAP: Record<string, string> = {
  Fajr: '/Icons/white-fajr.webp',
  Sunrise: '/Icons/white-sunrise.webp',
  Dhuhr: '/Icons/white-dhuhr.webp',
  [JUMUAH]: '/Icons/white-dhuhr.webp',
  Asr: '/Icons/white-asr.webp',
  Maghrib: '/Icons/white-maghrib.webp',
  Isha: '/Icons/white-isha.webp',
  Taraweh: '/Icons/white-taraweh.webp',
}

const PRE_EVENT_HOURS = 0.6
const POST_EVENT_HOURS = 0.6
const MIN_ISHA_TARAWEH_GAP_PERCENT = 5
const MAX_EVENT_LEFT_PERCENT = 99.5
const BAR_HEIGHT = 90
const BAR_TOP_PERCENT = 100
const BAR_Y_OFFSET_PX = 0
const BAR_BORDER_RADIUS = BAR_HEIGHT
const ICON_SIZE_MOBILE = 100
const WRAPPER_MOBILE = 75
const LABEL_ABOVE_GAP = 13
const LABEL_BELOW_GAP = 0
const TICK_INTERVAL = 2000
const SCROLL_THRESHOLD = 5
const UNPADDED_HOUR_EVENTS = new Set(['Fajr', 'Sunrise'])

type Event = {
  name: string
  time: Date
  timeString: string
  type: 'jamaat' | 'sunrise' | 'prayer'
}

function toDate(timeString: string): Date {
  const [hours, minutes] = timeString.split(':').map(Number)
  return mosqueTimeOnDate(hours, minutes)
}

function formatEventTime(event: Event): string {
  if (!UNPADDED_HOUR_EVENTS.has(event.name)) return event.timeString

  return event.timeString.replace(/^0(?=\d:)/, '')
}

function buildEvents(prayerTimes: NonNullable<ReturnType<typeof usePrayerTimesContext>['prayerTimes']>, includeTaraweh: boolean, jumuahTimes?: JumuahTimes): Event[] {
  const rows: { name: string; type: Event['type']; timeString: string | null }[] =
    getJamaatRows(prayerTimes, includeTaraweh, jumuahTimes).map(({ name, jamaatTime }) => ({
      name, timeString: jamaatTime, type: ['Maghrib', 'Isha', 'Taraweh'].includes(name) ? 'prayer' : 'jamaat',
    }))
  rows.splice(1, 0, { name: 'Sunrise', type: 'sunrise', timeString: prayerTimes.sunrise })

  // A missing time is left off the timeline; the others keep their places.
  return rows.flatMap(({ timeString, ...row }) => timeString ? [{ ...row, timeString, time: toDate(timeString) }] : [])
}

interface PrayerTimelineProps {
  connectionFailed?: boolean
  /** For a screen turned on its side: a table of the day instead of the timeline. */
  asTable?: boolean
}

const PrayerTimeline = memo(function PrayerTimeline({ connectionFailed, asTable = false }: PrayerTimelineProps) {
  const { prayerTimes, isLoading, isRamadan, isDayMissing, jumuahTimes } = usePrayerTimesContext()
  const { ramadanPreviewActive } = useDebugContext()
  const includeTaraweh = isRamadan || ramadanPreviewActive

  // Local amber-light flash counter for the failed-state panel. Driven by its own
  // timer (not context `attempts`, which stays 0 during the press-7 no-data
  // short-circuit) so PrayerTimeline visibly pulses "reconnecting" while ANY
  // connection failure persists — including when no polling attempts are recorded.
  const [flashCount, setFlashCount] = useState(0)
  useEffect(() => {
    if (!connectionFailed) return
    const id = window.setInterval(() => setFlashCount(c => c + 1), SIMULATED_ERROR_INTERVAL_MS)
    return () => clearInterval(id)
  }, [connectionFailed])

  const scrollRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const lastScrollPosRef = useRef<number | null>(null)

  const [now, setNow] = useState<Date>(new Date())
  const [isDarkMode, setIsDarkMode] = useState(false)

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), TICK_INTERVAL)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const updateDarkMode = () => {
      setIsDarkMode(root.classList.contains('dark'))
    }

    updateDarkMode()

    const observer = new MutationObserver(updateDarkMode)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })

    return () => observer.disconnect()
  }, [])

  const { events, range } = useMemo(() => {
    if (!prayerTimes) return { events: [], range: null }

    const nextEvents = buildEvents(prayerTimes, includeTaraweh, jumuahTimes)
    if (nextEvents.length === 0) return { events: [], range: null }
    const start = new Date(nextEvents[0].time.getTime() - PRE_EVENT_HOURS * 3_600_000)
    const end = new Date(nextEvents[nextEvents.length - 1].time.getTime() + POST_EVENT_HOURS * 3_600_000)

    return { events: nextEvents, range: { start, end } }
  }, [prayerTimes, includeTaraweh, jumuahTimes])

  const adjustedLeftByEventName = useMemo(() => {
    if (!range || events.length === 0) return new Map<string, number>()

    const totalMs = range.end.getTime() - range.start.getTime() || 1
    const leftByName = new Map<string, number>(
      events.map(event => [
        event.name,
        ((event.time.getTime() - range.start.getTime()) / totalMs) * 100,
      ])
    )

    const ishaLeft = leftByName.get('Isha')
    const tarawehLeft = leftByName.get('Taraweh')

    if (typeof ishaLeft === 'number' && typeof tarawehLeft === 'number') {
      const minTarawehLeft = ishaLeft + MIN_ISHA_TARAWEH_GAP_PERCENT
      leftByName.set('Taraweh', Math.min(MAX_EVENT_LEFT_PERCENT, Math.max(tarawehLeft, minTarawehLeft)))
    }

    return leftByName
  }, [events, range])

  useEffect(() => {
    if (!range || !scrollRef.current || !innerRef.current) return

    const width = innerRef.current.scrollWidth
    const percent = (now.getTime() - range.start.getTime()) / (range.end.getTime() - range.start.getTime())
    const clamped = Math.max(0, Math.min(1, percent))
    const targetScrollPos = clamped * width - scrollRef.current.offsetWidth / 2

    if (
      lastScrollPosRef.current === null ||
      Math.abs(targetScrollPos - lastScrollPosRef.current) > SCROLL_THRESHOLD
    ) {
      scrollRef.current.scrollTo({ left: targetScrollPos, behavior: 'auto' })
      lastScrollPosRef.current = targetScrollPos
    }
  }, [now, range])

  const computeOffset = useCallback((event: Event) => {
    if (!range) {
      return { position: 'absolute' as const, left: '0%', transform: 'translateX(-50%)' }
    }

    const totalMs = range.end.getTime() - range.start.getTime() || 1
    const rawLeft = ((event.time.getTime() - range.start.getTime()) / totalMs) * 100
    const left = adjustedLeftByEventName.get(event.name) ?? rawLeft

    return {
      position: 'absolute' as const,
      left: `${left}%`,
      transform: 'translateX(-50%)',
    }
  }, [adjustedLeftByEventName, range])

  const nextEvent = useMemo(
    () => events.find(event => event.time.getTime() > now.getTime()),
    [events, now]
  )

  // The same rows as the timeline, with the time each prayer starts.
  const startTimes = useMemo(
    () => new Map(prayerTimes ? getJamaatRows(prayerTimes, includeTaraweh, jumuahTimes).map(row => [row.name, row.startTime]) : []),
    [prayerTimes, includeTaraweh, jumuahTimes]
  )

  const passedPct = useMemo(() => {
    if (!range) return 0
    const totalMs = range.end.getTime() - range.start.getTime() || 1
    return Math.max(0, Math.min(100, ((now.getTime() - range.start.getTime()) / totalMs) * 100))
  }, [now, range])

  if (isDayMissing || (!isLoading && prayerTimes && !range && !connectionFailed)) {
    return (
      <div role="status" className="flex h-full w-full flex-col items-center justify-center gap-3 text-center text-[var(--text-color)]">
        <p className="text-5xl font-semibold">No prayer times for today</p>
        <p className="text-3xl opacity-80">They will appear here once the timetable has been updated.</p>
      </div>
    )
  }

  // Error panel + amber light: a press-7 simulated outage, or no times to show because the
  // connection failed. The page does not set this while there are times on screen.
  if (connectionFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-hidden">
        <div className="flex max-w-4xl flex-col items-center gap-3 px-6 text-center">
          <IndicatorLight attempts={flashCount} />
          <div className="rounded-xl border border-[var(--secondary-color)] bg-[var(--background-end)] px-12 py-8 shadow-lg">
            <p className="text-5xl font-semibold leading-tight text-[var(--accent-color)]">Prayer Times Unavailable</p>
            <p className="mt-3 text-3xl leading-relaxed text-[var(--text-color)] opacity-80">
              Unable to receive prayer times. Retrying automatically...
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (isLoading || !range) {
    return (
      <div className="flex h-full w-full items-center justify-center text-xl">
        Loading prayer timeline...
      </div>
    )
  }

  if (asTable) {
    return (
      <div className="portrait-times">
        <table>
          <thead>
            <tr>
              <th scope="col">Prayer</th>
              <th scope="col">Starts</th>
              <th scope="col">Jama&apos;at</th>
            </tr>
          </thead>
          <tbody>
            {events.map(event => (
              <tr key={event.name} data-next={event === nextEvent || undefined} data-sunrise={event.type === 'sunrise' || undefined}>
                <th scope="row">{event.name}</th>
                {event.type === 'sunrise' ? <td colSpan={2}>{event.timeString}</td> : (
                  <>
                    <td>{startTimes.get(event.name) ?? '—'}</td>
                    <td>{event.timeString}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {nextEvent && <TimeUntil eventName={nextEvent.name} eventTime={nextEvent.time} />}
      </div>
    )
  }

  return (
    <div
      className="display-timeline-panel relative flex h-full w-full flex-col overflow-hidden text-[var(--text-color)]"
      style={{ background: 'var(--display-timeline-panel)' }}
    >
      <div
        ref={scrollRef}
        className="display-timeline-scroll relative z-10 flex-grow overflow-x-hidden overflow-y-hidden py-30"
        style={{ background: 'transparent' }}
      >
        <div ref={innerRef} className="relative w-full min-w-[900px] py-10">
          <div
            className="display-timeline-track"
            style={{
              position: 'absolute',
              top: `${BAR_TOP_PERCENT}%`,
              left: 0,
              right: 0,
              height: BAR_HEIGHT,
              borderRadius: BAR_BORDER_RADIUS,
              transform: `translateY(calc(-50% + ${BAR_Y_OFFSET_PX}px))`,
            }}
          />

          <div
            className="display-timeline-fill"
            style={{
              position: 'absolute',
              top: `${BAR_TOP_PERCENT}%`,
              left: 0,
              width: `${passedPct}%`,
              height: BAR_HEIGHT,
              borderRadius: BAR_BORDER_RADIUS,
              transform: `translateY(calc(-50% + ${BAR_Y_OFFSET_PX}px))`,
            }}
          />

          {events.map(event => {
            const displayTime = formatEventTime(event)
            const isOnFilledTrack = (adjustedLeftByEventName.get(event.name) ?? 100) <= passedPct
            const isAbove =
              event.type === 'jamaat' ||
              event.type === 'sunrise' ||
              event.name === 'Maghrib' ||
              event.name === 'Isha' ||
              event.name === 'Taraweh'

            return (
              <div
                key={event.name}
                className="flex flex-col items-center"
                style={{ ...computeOffset(event), top: isAbove ? 'calc(-60%)' : 'calc(20%)' }}
              >
                {isAbove && (
                  <div style={{ marginBottom: LABEL_ABOVE_GAP, textAlign: 'center' }}>
                    <div className="text-3xl font-bold">{event.name}</div>
                    <div className="text-4xl font-normal">{displayTime}</div>
                  </div>
                )}

                <div
                  className="display-prayer-icon"
                  style={{
                    width: `${WRAPPER_MOBILE}px`,
                    height: `${WRAPPER_MOBILE}px`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    src={ICON_MAP[event.name]}
                    alt={event.name}
                    style={{
                      width: ICON_SIZE_MOBILE,
                      height: ICON_SIZE_MOBILE,
                      objectFit: 'contain',
                      filter: isOnFilledTrack === isDarkMode ? 'brightness(0)' : 'none',
                    }}
                  />
                </div>

                {!isAbove && (
                  <div style={{ marginTop: LABEL_BELOW_GAP, textAlign: 'center' }}>
                    <div className="text-3xl font-semibold">{event.name}</div>
                    <div className="text-4xl font-bold">{displayTime}</div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {nextEvent && (
        <div className="relative z-10">
          <TimeUntil eventName={nextEvent.name} eventTime={nextEvent.time} />
        </div>
      )}
    </div>
  )
})

export default PrayerTimeline
