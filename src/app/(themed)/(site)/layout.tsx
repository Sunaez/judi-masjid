// Public site pages. They are pre-rendered with today's prayer and Jumu'ah times in the HTML and
// regenerated at most every 10 minutes (admin saves trigger an immediate refresh via
// /api/revalidate). The browser takes over from the server's times after hydration.
import type { ReactNode } from 'react'

import { PrayerTimesProvider } from '../../display/context/PrayerTimesContext'
import SiteShell from '../IndexComponents/SiteShell'
import { getTimetableSchedule } from '@/lib/server/activeTimetable'
import { getJumuahTimes } from '@/lib/server/jumuahTimes'
import { getInitialPrayerTimes } from '@/lib/server/prayerTimes'

export const revalidate = 600

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [initialTimes, jumuahTimes, timetables] = await Promise.all([
    getInitialPrayerTimes(),
    getJumuahTimes(),
    getTimetableSchedule(),
  ])

  return (
    <PrayerTimesProvider initialTimes={initialTimes} jumuahTimes={jumuahTimes} timetables={timetables}>
      <SiteShell>{children}</SiteShell>
    </PrayerTimesProvider>
  )
}
