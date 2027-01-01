'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, FileSpreadsheet, LayoutList, MessageSquarePlus, Pencil, Plus } from 'lucide-react'
import { useJumuahTimes } from '@/app/hooks/useJumuahTimes'
import { subscribeSlideshowSettings, isSlideshowWindowActive, normalizeDailyTimeValue, type SlideshowSettings } from '@/lib/firebase/slideshowSettings'
import { getTimetables, timetableSrc, type TimetableFile } from '@/lib/firebase/timetableStorage'
import { formatGregorianDateForKey, formatIslamicDate, isRamadanPeriod } from '@/lib/islamicDate'
import { getJumuahTime, isFriday } from '@/lib/jumuah'
import { KIND_NAMES, messageReference, messageText } from '@/lib/messageRules'
import { mosqueDateKey, mosqueMinutes } from '@/lib/mosqueClock'
import { getJamaatRows, getNextPrayer, isInDowntimeWindow } from '@/lib/prayerTimeUtils'
import { readDraft } from '@/lib/prayerTimesDraft'
import { tidyVerseText } from '@/lib/quranSurahs'
import { recoveringSubscription } from '@/lib/recoveringSubscription'
import { mosqueToday, periodOf, pickTimetables } from '@/lib/timetableSchedule'
import { MESSAGES_PATH } from './messages/MessageForm'
import { useMessagesNow } from './messages/useMessagesNow'
import { useNow, useTodaysTimes } from './useTodaysTimes'

const MESSAGES_LISTED = 6
const dayAndMonth = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`))

export default function TodayPage() {
  const now = useNow()
  const { times, state } = useTodaysTimes(now)
  const jumuahTimes = useJumuahTimes()
  const next = getNextPrayer(times, now, jumuahTimes)

  // Times typed in the prayer editor but not saved are kept in this browser.
  const [unsavedDays, setUnsavedDays] = useState(0)
  useEffect(() => setUnsavedDays(Object.keys(readDraft()).length), [])

  const rows = times ? getJamaatRows(times, false).map(row => ({ name: row.name, start: row.startTime, jamaat: row.jamaatTime })) : []
  if (times) {
    rows.splice(1, 0, { name: 'Sunrise', start: times.sunrise, jamaat: null })
    if (isFriday(now)) rows[2] = { name: "Jumu'ah", start: times.dhuhrStart, jamaat: getJumuahTime(now, jumuahTimes) }
  }

  return (
    <main id="admin-main" tabIndex={-1} className="admin-main">
      <div className="editor-heading">
        <h1>{formatGregorianDateForKey(mosqueDateKey(now))}</h1>
        <p className="today-islamic">{formatIslamicDate(now)}</p>
      </div>

      <div className="today-grid">
        <section className="today-card" aria-labelledby="today-times">
          <div className="today-card-heading"><h2 id="today-times">Prayer times</h2><Link href="/admin/dashboard/prayer-times-editor?today"><Pencil size={15} aria-hidden="true" /> Edit</Link></div>
          {state === 'loading' ? <p className="today-note" role="status">Loading…</p>
            : state === 'failed' ? <p className="today-note" role="alert">Today&apos;s times could not be loaded. Check your connection.</p>
            : times ? (
              <table className="today-times">
                <thead><tr><th scope="col">Prayer</th><th scope="col">Starts</th><th scope="col">Jama&apos;at</th></tr></thead>
                <tbody>
                  {rows.map(({ name, start, jamaat }) => (
                    <tr key={name} data-next={name === next?.name || undefined}>
                      <th scope="row">{name}{name === next?.name && <span>Next</span>}</th><td>{start ?? '–'}</td><td>{jamaat ?? (name === 'Sunrise' ? '' : '–')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="today-note">No times saved for today.</p>}
          {unsavedDays > 0 && <p className="today-note"><Link href="/admin/dashboard/prayer-times-editor">{unsavedDays} day{unsavedDays === 1 ? '' : 's'} not saved yet</Link></p>}
        </section>

        <DisplayCard now={now} times={times} />
        <TimetableCard today={mosqueToday(now)} />
      </div>

      <footer className="admin-resources">
        <a href="https://docs.google.com/spreadsheets/d/1TqARmQOth6B1BEA8wx-EHGJY-bgEeCtYDHqeYTRmISc/edit?usp=sharing" target="_blank" rel="noopener noreferrer"><FileSpreadsheet size={17} aria-hidden="true" /> Timetable spreadsheet <ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
        <a href="https://trello.com/b/9jKqsYXt" target="_blank" rel="noopener noreferrer"><LayoutList size={17} aria-hidden="true" /> Trello board <ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
      </footer>
    </main>
  )
}

/** What the masjid TV is showing, worked out the way the TV does it. */
function DisplayCard({ now, times }: { now: Date; times: ReturnType<typeof useTodaysTimes>['times'] }) {
  const { messages, failed, conditional, normal } = useMessagesNow(times)
  const showing = [...conditional, ...normal]
  const [slideshow, setSlideshow] = useState<SlideshowSettings | null>(null)
  useEffect(() => recoveringSubscription<SlideshowSettings>(subscribeSlideshowSettings, setSlideshow, error => console.error('Could not load the slideshow settings:', error)), [])

  const screen = isSlideshowWindowActive(slideshow, now) ? `The slideshow is on until ${normalizeDailyTimeValue(slideshow!.endTime)}.`
    : isInDowntimeWindow(times, mosqueMinutes(now), isRamadanPeriod(now)) ? 'The night screen is on until just before Fajr.' : null

  return (
    <section className="today-card" aria-labelledby="today-display">
      <div className="today-card-heading"><h2 id="today-display">On the TV now</h2><Link href={`${MESSAGES_PATH}/new`}><MessageSquarePlus size={15} aria-hidden="true" /> New message</Link></div>
      {screen ? <p className="today-note">{screen} Messages show again after that.</p>
        : failed ? <p className="today-note" role="alert">The messages could not be loaded. Trying again by itself.</p>
        : !messages ? <p className="today-note" role="status">Loading…</p>
        : showing.length === 0 ? <p className="today-note">No messages, only the prayer times.</p>
        : (
          <>
            <p className="today-note">{showing.length === 1 ? 'One message' : conditional.length === 0 || normal.length === 0 ? `${showing.length} messages, in turn` : `${conditional.length} with a rule, then a random one of the ${normal.length} without`}</p>
            <ul className="today-messages">
              {showing.slice(0, MESSAGES_LISTED).map(message => {
                const { arabic, english } = messageText(message)
                const text = (message.sourceType === 'quran' ? tidyVerseText(english) : english) || arabic
                return <li key={message.id}><Link href={`${MESSAGES_PATH}/${message.id}`} dir="auto"><strong>{messageReference(message) || KIND_NAMES[message.sourceType]}</strong> {text}</Link></li>
              })}
            </ul>
            {showing.length > MESSAGES_LISTED && <p className="today-note"><Link href={MESSAGES_PATH}>{showing.length - MESSAGES_LISTED} more</Link></p>}
          </>
        )}
    </section>
  )
}

/** The timetable image visitors get today, and the one after it. */
function TimetableCard({ today }: { today: string }) {
  const [timetables, setTimetables] = useState<TimetableFile[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let isMounted = true
    getTimetables().then(all => { if (isMounted) setTimetables(all) }, error => {
      console.error('Could not load the timetables:', error)
      if (isMounted) setFailed(true)
    })
    return () => { isMounted = false }
  }, [])

  const scheduled = (timetables ?? []).flatMap(timetable => { const period = timetable.archived ? null : periodOf(timetable); return period ? [{ ...period, timetable }] : [] })
  const { main, also } = pickTimetables(scheduled, today)
  const following = scheduled.filter(({ startDate }) => startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]

  return (
    <section className="today-card" aria-labelledby="today-timetable">
      <div className="today-card-heading"><h2 id="today-timetable">Timetable on the website</h2><Link href="/admin/dashboard/timetables"><Plus size={15} aria-hidden="true" /> Add</Link></div>
      {failed ? <p className="today-note" role="alert">The timetables could not be loaded. Check your connection.</p>
        : !timetables ? <p className="today-note" role="status">Loading…</p>
        : (
          <>
            {main ? (
              <Link href="/admin/dashboard/timetables" className="today-timetable">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={timetableSrc(main.timetable)} alt="" />
                <span><strong>{main.timetable.label}</strong>Until {dayAndMonth(main.endDate)}{also && <>. Second link: {also.timetable.label}</>}</span>
              </Link>
            ) : <p className="today-note">No uploaded timetable for today.</p>}
            {following && <p className="today-note">Next: {following.timetable.label}, from {dayAndMonth(following.startDate)}</p>}
          </>
        )}
    </section>
  )
}
