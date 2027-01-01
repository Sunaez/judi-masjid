'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Download, Moon, Sun, Sunrise, Sunset, CloudSun, Users } from 'lucide-react'
import { usePrayerTimesContext } from '../../display/context/PrayerTimesContext'
import { formatGregorianDateForKey, formatIslamicDateForKey } from '@/lib/islamicDate'
import { getJumuahTime, isFriday } from '@/lib/jumuah'
import { mosqueNoonForKey } from '@/lib/mosqueClock'
import { getNextPrayer } from '@/lib/prayerTimeUtils'
import { timetableHref } from '@/lib/timetableFile'
import { mosqueToday, pickTimetables } from '@/lib/timetableSchedule'
import TimetablePreview from './TimetablePreview'

const TICK_MS = 30_000

// Loading skeleton component
function TableSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-8 rounded w-3/4 mx-auto mb-4" style={{ backgroundColor: 'var(--skeleton-bg)' }}></div>
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-12 rounded" style={{ backgroundColor: 'var(--skeleton-bg)' }}></div>
        ))}
      </div>
    </div>
  )
}

interface Row {
  name: string
  /** null when missing from the timetable; '' when it doesn't apply. */
  start: string | null
  jamaat: string | null
  Icon: typeof Sun
  note?: string
}

/** Today's next jama'at, after mount only (the server render is cached and has no clock). */
function useNextPrayerName(prayerTimes: Parameters<typeof getNextPrayer>[0], jumuahTimes: Parameters<typeof getNextPrayer>[2]) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), TICK_MS)
    return () => clearInterval(id)
  }, [])
  return now ? getNextPrayer(prayerTimes, now, jumuahTimes)?.name ?? null : null
}

/**
 * Today (YYYY-MM-DD) for choosing the timetable image, so a page left open changes over at
 * midnight. Starts from the date of the times shown, so the first render matches the server's.
 */
function useToday(timesDate: string | null) {
  const [today, setToday] = useState(() => timesDate?.split('/').reverse().join('-') ?? null)
  useEffect(() => {
    const update = () => setToday(mosqueToday())
    update()
    const id = setInterval(update, TICK_MS)
    // Timers sleep in background tabs and on locked phones.
    document.addEventListener('visibilitychange', update)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', update) }
  }, [])
  return today
}

/** The bundled monthly file is used only if it exists; most months have none. */
function useStaticFileExists(path: string, enabled: boolean) {
  const [exists, setExists] = useState<boolean | null>(null)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    fetch(path, { method: 'HEAD' })
      .then(response => { if (!cancelled) setExists(response.ok) })
      .catch(() => { if (!cancelled) setExists(false) })
    return () => { cancelled = true }
  }, [path, enabled])
  return exists
}

export default function PrayerTimesTable({
  variant = 'card',
}: {
  variant?: 'card' | 'inline'
}) {
  const { prayerTimes, timesDate, isDayMissing, jumuahTimes, timetables, isLoading, error, isRamadan } = usePrayerTimesContext()
  // A failed refresh must not hide times we already have.
  const isError = !!error && !prayerTimes

  // The masjid's date for the times shown, so the server render and the browser agree.
  const day = useMemo(() => {
    if (!timesDate) return null
    const noon = mosqueNoonForKey(timesDate)
    const [dd, mm, yyyy] = timesDate.split('/')
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      gregorian: formatGregorianDateForKey(timesDate),
      hijri: formatIslamicDateForKey(timesDate),
      isFriday: isFriday(noon),
      jumuah: getJumuahTime(noon, jumuahTimes),
    }
  }, [timesDate, jumuahTimes])

  const nextPrayer = useNextPrayerName(prayerTimes, jumuahTimes)

  const rows: Row[] = useMemo(() => {
    if (!prayerTimes || !day) return []
    // Jumu'ah takes Dhuhr's place on Fridays. On other days the coming Friday's time is at the end.
    return [
      { name: 'Fajr', start: prayerTimes.fajrStart, jamaat: prayerTimes.fajrJamaat, Icon: Sunrise },
      { name: 'Sunrise', start: prayerTimes.sunrise, jamaat: '', Icon: Sun },
      day.isFriday
        ? { name: "Jumu'ah", start: prayerTimes.dhuhrStart, jamaat: day.jumuah, Icon: Users, note: 'Today' }
        : { name: 'Dhuhr', start: prayerTimes.dhuhrStart, jamaat: prayerTimes.dhuhrJamaat, Icon: Sun },
      { name: 'Asr', start: prayerTimes.asrStart, jamaat: prayerTimes.asrJamaat, Icon: CloudSun },
      { name: 'Maghrib', start: prayerTimes.maghrib, jamaat: prayerTimes.maghrib, Icon: Sunset },
      { name: 'Isha', start: prayerTimes.ishaStart, jamaat: prayerTimes.ishaJamaat, Icon: Moon },
      ...(day.isFriday ? [] : [{ name: "Jumu'ah", start: '', jamaat: day.jumuah, Icon: Users, note: 'Fridays' }]),
    ]
  }, [prayerTimes, day])

  const hasMissingTime = rows.some(row => row.start === null || row.jamaat === null)

  // The timetable uploaded in admin for today (served by /timetable), otherwise this month's
  // bundled file if there is one. Another month's is never shown.
  const today = useToday(timesDate)
  const { main: timetable, also } = useMemo(
    () => (today ? pickTimetables(timetables, today) : { main: null, also: null }),
    [timetables, today]
  )
  const file = useMemo(() => {
    if (timetable) {
      return {
        viewHref: timetableHref(timetable.version), downloadHref: timetableHref(timetable.version, true),
        downloadName: timetable.fileName, label: timetable.label, isRamadan: timetable.kind === 'ramadan',
      }
    }
    if (!today) return null
    const [year, month] = today.split('-')
    const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`))
    const fileName = isRamadan ? `R-${year}.jpg` : `${month}-${year}.jpg`
    const href = `/Timetables/${fileName}`
    return { viewHref: href, downloadHref: href, downloadName: fileName, label: `${isRamadan ? 'Ramadan' : monthName} ${year} timetable`, isRamadan }
  }, [isRamadan, timetable, today])
  const staticExists = useStaticFileExists(file?.viewHref ?? '', !timetable && file !== null)
  const hasFile = Boolean(timetable) || (file !== null && staticExists !== false)

  // Shown even when today's times fail to load: the monthly timetable is the fallback.
  const timetableActions = file && hasFile && (
    <div className="prayer-table-actions">
      <TimetablePreview imageSrc={file.viewHref} label={file.label} />
      <a
        href={file.downloadHref}
        // The uploaded file's own name (/timetable sends the same name in its headers).
        download={file.downloadName}
        className="aero-button aero-button-secondary prayer-table-download"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Download {file.label}</span>
      </a>
      {also && (
        <a href={timetableHref(also.version)} target="_blank" rel="noopener" className="prayer-table-also">
          Also see the {also.label}<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </div>
  )

  if (isError) {
    return (
      <section className={`${variant === 'card' ? 'aero-panel prayer-card min-h-full' : 'p-0'} flex items-center justify-center`}>
        <div className="text-center text-[var(--text-color)]">
          <p className="text-xl mb-2">{isDayMissing ? 'No prayer times for today yet' : 'Failed to load prayer times'}</p>
          <p className="text-sm">{isDayMissing ? 'Please check back soon.' : 'Please try refreshing the page'}</p>
          {timetableActions}
        </div>
      </section>
    )
  }

  if (isLoading || !prayerTimes || !day) {
    return (
      <section className={variant === 'card' ? 'aero-panel prayer-card min-h-full' : 'p-0'}>
        <TableSkeleton />
      </section>
    )
  }

  return (
    <section
      className={variant === 'card' ? 'aero-panel prayer-card min-h-full' : 'p-0'}
    >
      <div className="prayer-card-heading">
        <div>
          <h2>Prayer times</h2>
          <p className="prayer-table-date">
            <time dateTime={day.iso}>{day.gregorian}</time>
            <span aria-hidden="true"> · </span>
            <span className="sr-only">, </span>
            <span className="whitespace-nowrap">{day.hijri}</span>
          </p>
        </div>
        <CalendarDays aria-hidden="true" />
      </div>
      <table className="home-prayer-table">
        <caption className="sr-only">Prayer start and congregational prayer times for {day.gregorian}</caption>
        <thead><tr><th scope="col">Prayer</th><th scope="col">Begins</th><th scope="col">Jama&apos;at</th></tr></thead>
        <tbody>
          {rows.map(({ name, start, jamaat, Icon, note }) => {
            const isNext = nextPrayer === name
            const className = [
              name === 'Sunrise' && 'prayer-row-muted',
              name === "Jumu'ah" && (day.isFriday ? 'prayer-row-friday' : 'prayer-row-jumuah'),
              isNext && 'prayer-row-next',
            ].filter(Boolean).join(' ') || undefined
            return (
              <tr key={name} className={className} aria-current={isNext ? 'time' : undefined}>
                <th scope="row">
                  <span className="prayer-name">
                    <Icon aria-hidden="true" />
                    <span>
                      {name}
                      {note && <small className="prayer-row-note">{note}</small>}
                    </span>
                    {isNext && <span className="prayer-next-badge">Next</span>}
                  </span>
                </th>
                <td>{start || <span aria-label={start === null ? 'Not available' : 'Not applicable'}>—</span>}</td>
                <td>{jamaat || <span aria-label={jamaat === null ? 'Not available' : "No jama'at"}>—</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {hasMissingTime && (
        <p className="prayer-table-note" role="status">
          Some of today&apos;s times are not available yet{hasFile ? '. Please check the monthly timetable below.' : '.'}
        </p>
      )}
      <p className="prayer-table-note">
        Jama&apos;at is the congregational prayer. All times are local to the masjid. Islamic dates are calculated (Umm al-Qura).
      </p>
      {timetableActions}

      {isRamadan && (
        <div className="mt-6">
          <div className="rounded-2xl border border-[var(--secondary-color)] bg-[var(--secondary-color)]/20 p-4 text-center shadow-lg">
            <p className="text-3xl font-bold text-[var(--accent-color)]">Ramadan Mubarak</p>
            {file?.isRamadan && hasFile && (
              <p className="mt-2 text-base text-[var(--text-color)]">
                The Ramadan timetable is below. Use the buttons above to view it full size or save it.
              </p>
            )}
          </div>

          {file?.isRamadan && hasFile && (
            <a href={file.viewHref} target="_blank" rel="noopener" className="block mt-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={file.viewHref}
                alt={file.label}
                loading="lazy"
                decoding="async"
                className="w-full rounded-xl border border-[var(--secondary-color)] object-contain"
              />
            </a>
          )}
        </div>
      )}
    </section>
  )
}
