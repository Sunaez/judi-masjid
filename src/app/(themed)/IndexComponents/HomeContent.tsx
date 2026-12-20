'use client'

import dynamic from 'next/dynamic'

import DonationOptions from './DonationOptions'
import Feedback from './Feedback'
import LazyOnVisible, { SectionLoadingState } from './LazyOnVisible'
import PrayerTimesTable from './PrayerTimeTable'
import PrayerTimeline from './PrayerTimeline'
import { SectionReveal } from './SectionMotion'
import Welcome from './Welcome'

const VerseOfTheDay = dynamic(() => import('./VerseOfTheDay'), {
  loading: () => <SectionLoadingState />,
})

/** Home: hero, today's prayer times, verse of the day, donate, then a small feedback strip. */
export default function HomeContent() {
  return (
    <>
      <Welcome />

      <SectionReveal>
        <section id="home-prayers" tabIndex={-1} aria-label="Prayer times" className="home-prayer-overview">
          <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[minmax(340px,0.85fr)_minmax(0,1.2fr)] lg:items-stretch">
            <PrayerTimesTable />
            <div className="aero-panel home-timeline flex flex-col px-5 py-6 sm:px-8">
              <div className="home-section-heading"><h2>Prayer Timeline</h2></div>
              <PrayerTimeline />
            </div>
          </div>
        </section>
      </SectionReveal>

      <SectionReveal>
        <LazyOnVisible minHeight={320}><VerseOfTheDay /></LazyOnVisible>
      </SectionReveal>

      <SectionReveal>
        <section aria-label="Donate" className="px-4 pb-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <DonationOptions />
          </div>
        </section>
      </SectionReveal>

      <SectionReveal><Feedback /></SectionReveal>
    </>
  )
}
