import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PrayerTimesProvider } from '../../display/context/PrayerTimesContext'

// Manual test page: keep it out of search results.
export const metadata: Metadata = { title: 'Prayer transition test', robots: { index: false, follow: false } }

export default function TestPrayerTransitionLayout({ children }: { children: ReactNode }) {
  return <PrayerTimesProvider>{children}</PrayerTimesProvider>
}
