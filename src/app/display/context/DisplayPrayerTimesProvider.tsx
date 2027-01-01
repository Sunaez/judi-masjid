'use client'
import type { ReactNode } from 'react'
import { useEidPrayer } from '@/app/hooks/useEidPrayer'
import { useJumuahTimes } from '@/app/hooks/useJumuahTimes'
import { PrayerTimesProvider } from './PrayerTimesContext'

/** The display stays open for weeks, so it follows the admin's settings live. */
export default function DisplayPrayerTimesProvider({ children }: { children: ReactNode }) {
  return <PrayerTimesProvider jumuahTimes={useJumuahTimes()} eidPrayer={useEidPrayer()}>{children}</PrayerTimesProvider>
}
