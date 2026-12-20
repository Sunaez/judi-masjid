import PrayerTimesTable from '../../IndexComponents/PrayerTimeTable'
import PrayerTimeline from '../../IndexComponents/PrayerTimeline'
import SectionShell from '../../IndexComponents/SectionShell'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Prayer times — Dudley Road, Birmingham',
  description:
    "Today's prayer start and jama'at times, sunrise and the Jumu'ah (Friday) time at Al-Judi Masjid, 298 Dudley Road, Birmingham, with this month's timetable to download.",
  path: '/prayer-times',
})

export default function PrayerTimesPage() {
  return (
    <SectionShell eyebrow="Daily prayers" title="Prayer timetable">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-4 shadow-lg">
          <PrayerTimesTable variant="inline" />
        </div>

        <div className="flex flex-col rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-4 shadow-lg">
          <h2 className="text-xl font-semibold text-[var(--text-color)]">
            Prayer Timeline
          </h2>
          <PrayerTimeline />
        </div>
      </div>
    </SectionShell>
  )
}
