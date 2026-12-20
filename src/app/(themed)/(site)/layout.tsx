// Public site pages. They are pre-rendered with today's prayer times in the HTML and
// regenerated at most every 10 minutes (admin saves trigger an immediate refresh via
// /api/revalidate). The browser takes over from the server's times after hydration.
import type { ReactNode } from 'react'

import { PrayerTimesProvider } from '../../display/context/PrayerTimesContext'
import SiteShell from '../IndexComponents/SiteShell'
import { getInitialPrayerTimes } from '@/lib/server/prayerTimes'

export const revalidate = 600

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const initialTimes = await getInitialPrayerTimes()

  return (
    <PrayerTimesProvider initialTimes={initialTimes}>
      <SiteShell>{children}</SiteShell>
    </PrayerTimesProvider>
  )
}
