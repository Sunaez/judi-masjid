'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'

import { usePrayerTimesContext } from '../../display/context/PrayerTimesContext'
import { eidMapUrl, formatEidTime, isEidPrayerNoticeActive } from '@/lib/eidPrayer'

export default function EidSalahNotice() {
  const { eidPrayer: prayer } = usePrayerTimesContext()
  const [isVisible, setIsVisible] = useState(false)

  // Checked every minute, so it comes and goes by itself on a page left open.
  useEffect(() => {
    const update = () => setIsVisible(isEidPrayerNoticeActive(prayer))
    update()
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [prayer])

  if (!isVisible) return null

  return (
    <section className="px-6 pt-5">
      <div className="mx-auto max-w-6xl rounded-3xl border border-[var(--accent-color)]/25 bg-[var(--background-start)]/90 px-5 py-5 shadow-[0_18px_40px_rgba(21,49,71,0.12)] backdrop-blur-sm">
        <div className="grid gap-5 lg:grid-cols-[1fr_minmax(320px,480px)] lg:items-stretch">
          <div className="flex flex-col gap-3">
            <div
              className="inline-flex w-fit items-center rounded-full bg-[var(--accent-color)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--background-end)]"
            >
              {prayer.name} notice
            </div>

            <div className="space-y-3">
              <h2 className="text-2xl font-bold text-[var(--text-color)]">
                {prayer.name} Prayer at {prayer.place}
              </h2>

              <p className="text-base leading-7 text-[var(--text-color)]">
                {prayer.name} Prayer will take place at {prayer.place} at {formatEidTime(prayer.time)}.
              </p>

              <p className="text-base leading-7 text-[var(--text-color)]">
                Brothers and sisters are welcome.
              </p>

              <div className="grid gap-4 rounded-2xl border border-[var(--accent-color)]/20 bg-[var(--background-end)]/35 p-4 sm:grid-cols-[132px_1fr] sm:items-center">
                <div className="relative h-32 overflow-hidden rounded-xl border border-[var(--accent-color)]/15 bg-[var(--background-start)]">
                  <Image
                    src="/PrayerMat.jpeg"
                    alt="Prayer mat"
                    fill
                    sizes="(min-width: 640px) 132px, 100vw"
                    className="object-cover"
                  />
                </div>

                <div className="space-y-3">
                  <p
                    dir="rtl"
                    className="text-right text-base leading-8 text-[var(--text-color)]"
                  >
                    برایان و خوشکانی بەڕێز، بۆ نوێژی جەژن تکایە هەر یەکە و بەرماڵێك لەگەڵ خۆیدا بێنێ.
                  </p>

                  <p className="text-base leading-7 text-[var(--text-color)]">
                    Dear brothers and sisters, for the Eid prayer please bring a
                    prayer mat with you.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div
            className="min-h-[260px] overflow-hidden rounded-2xl border border-[var(--accent-color)]/20 bg-[var(--background-end)]/40"
            aria-label={`${prayer.place} map`}
          >
            <iframe
              src={eidMapUrl(prayer.place)}
              width="600"
              height="450"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title={`${prayer.place} map`}
              className="h-full min-h-[260px] w-full"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
