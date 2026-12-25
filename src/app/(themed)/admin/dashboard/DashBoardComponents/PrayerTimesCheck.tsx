'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { getPrayerTimesByMonth } from '@/lib/firebase/prayerTimes'
import { CHECK_DAYS_AHEAD, describeUpcomingProblems, upcomingDateKeys } from '@/lib/prayerTimeChecks'
import { withTimeout } from '@/lib/withTimeout'

const REQUEST_TIMEOUT_MS = 20_000

type Check = { status: 'checking' } | { status: 'failed' } | { status: 'done'; problems: string[] }

/** Warns about gaps in the next two weeks, while there is still time to fix them. */
export default function PrayerTimesCheck({ refreshKey, onSync }: { refreshKey: number; onSync: () => void }) {
  const [check, setCheck] = useState<Check>({ status: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(value => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    const dates = upcomingDateKeys()
    const months = [...new Set(dates.map(date => date.slice(3)))]
    setCheck({ status: 'checking' })
    withTimeout(
      Promise.all(months.map(month => getPrayerTimesByMonth(month.slice(3), month.slice(0, 2)))),
      REQUEST_TIMEOUT_MS,
      controller.signal,
    ).then(
      records => { if (!controller.signal.aborted) setCheck({ status: 'done', problems: describeUpcomingProblems(dates, records.flat()) }) },
      error => {
        if (controller.signal.aborted) return
        console.error('[PrayerTimesCheck] could not check the timetable:', error)
        setCheck({ status: 'failed' })
      },
    )
    return () => controller.abort()
  }, [refreshKey, attempt])

  if (check.status === 'checking') {
    return <p className="admin-times-check" role="status">Checking the next {CHECK_DAYS_AHEAD} days of prayer times…</p>
  }
  if (check.status === 'failed') {
    return (
      <div className="admin-times-check" role="status">
        <AlertTriangle size={20} aria-hidden="true" />
        <p>Couldn&apos;t check the prayer times for the next {CHECK_DAYS_AHEAD} days.</p>
        <button type="button" className="aero-button aero-button-secondary" onClick={retry}>Try again</button>
      </div>
    )
  }
  if (check.problems.length === 0) {
    return (
      <p className="admin-times-check" role="status">
        <CheckCircle2 size={20} aria-hidden="true" /> Prayer times are complete for the next {CHECK_DAYS_AHEAD} days.
      </p>
    )
  }
  return (
    <section className="admin-times-check admin-times-check-problem" aria-labelledby="times-check-title">
      <AlertTriangle size={22} aria-hidden="true" />
      <div>
        <h2 id="times-check-title">Prayer times need attention</h2>
        <p>These are in the next {CHECK_DAYS_AHEAD} days. The display and website leave out any missing time.</p>
        <ul>{check.problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
        <div className="admin-times-check-actions">
          <button type="button" className="aero-button" onClick={onSync}>Sync from spreadsheet</button>
          <Link href="/admin/dashboard/prayer-times-editor" className="aero-button aero-button-secondary">Open the editor</Link>
        </div>
      </div>
    </section>
  )
}
