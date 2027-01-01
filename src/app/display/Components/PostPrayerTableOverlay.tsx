'use client';
import { MOSQUE_TIME_ZONE } from '@/lib/mosqueClock';
import { ISLAMIC_CALENDAR_LOCALE } from '@/lib/islamicDate';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { usePrayerTimesContext } from '../context/PrayerTimesContext';
import { useDebugContext } from '../context/DebugContext';
import { findActivePostPrayerEvent, getJamaatRows, JUMUAH } from '@/lib/prayerTimeUtils';

const WINDOW_MINUTES = 5;
const TEST_PREVIEW_MS = 6_000;

export default function PostPrayerTableOverlay() {
  const { prayerTimes, isLoading, isRamadan, jumuahTimes } = usePrayerTimesContext();
  const { postPrayerTableTestSignal, ramadanPreviewActive } = useDebugContext();
  const [now, setNow] = useState(() => new Date());
  const [testMode, setTestMode] = useState(false);
  const lastTestSignal = useRef(postPrayerTableTestSignal);
  const rootRef = useRef<HTMLDivElement>(null);
  const effectiveRamadan = isRamadan || ramadanPreviewActive;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (postPrayerTableTestSignal <= 0 || postPrayerTableTestSignal === lastTestSignal.current) return;
    lastTestSignal.current = postPrayerTableTestSignal;

    setTestMode(true);
    const timer = setTimeout(() => setTestMode(false), TEST_PREVIEW_MS);
    return () => clearTimeout(timer);
  }, [postPrayerTableTestSignal]);

  const activePostPrayer = useMemo(
    () =>
      testMode
        ? { name: 'Test Prayer', time: '--:--', minutesSinceStart: 0 }
        : findActivePostPrayerEvent(prayerTimes, now, effectiveRamadan, WINDOW_MINUTES, 3, jumuahTimes),
    [prayerTimes, now, effectiveRamadan, testMode, jumuahTimes]
  );

  const rows = prayerTimes ? getJamaatRows(prayerTimes, effectiveRamadan, jumuahTimes, now) : [];

  // The slide-in plays once per prayer, not on every tick of the clock.
  const activeKey = activePostPrayer && `${activePostPrayer.name} ${activePostPrayer.time}`;
  useEffect(() => {
    if (!activeKey || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        rootRef.current,
        { autoAlpha: 0, y: 24 },
        { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power2.out' }
      );
    }, rootRef);

    return () => ctx.revert();
  }, [activeKey]);

  if (isLoading || !prayerTimes || !activePostPrayer) {
    return null;
  }

  const minutesRemaining = WINDOW_MINUTES - activePostPrayer.minutesSinceStart;
  const gregorianDate = now.toLocaleDateString('en-GB', { timeZone: MOSQUE_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const hijriDate = new Intl.DateTimeFormat(ISLAMIC_CALENDAR_LOCALE, { timeZone: MOSQUE_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  return (
    <div
      ref={rootRef}
      data-testid="post-prayer-table-overlay"
      data-display-busy="post-prayer"
      className="fixed inset-0 z-[55] flex items-center justify-center p-10"
      style={{
        background: 'var(--overlay-darkest)',
        color: 'var(--text-color)',
      }}
    >
      <div
        className="w-full max-w-[1700px] rounded-3xl p-10"
        style={{ backgroundColor: 'var(--background-end)' }}
      >
        <div className="text-center mb-6">
          <h2 className="text-7xl font-bold" style={{ color: 'var(--accent-color)' }}>
            {testMode ? 'Post-Prayer Table Preview'
              // Neither is over yet: Taraweh's table shows as it begins, and Jumu'ah has its khutbah.
              : ['Taraweh', JUMUAH].includes(activePostPrayer.name) ? `${activePostPrayer.name} Has Started`
              : `${activePostPrayer.name} Jamaat Completed`}
          </h2>
          <p className="text-4xl mt-3 opacity-90">
            Post-prayer timetable showing for {minutesRemaining} more minute{minutesRemaining === 1 ? '' : 's'}
          </p>
          <p className="text-3xl mt-4 opacity-70">{gregorianDate}</p>
          <p className="text-3xl opacity-70">{hijriDate}</p>
        </div>

        <table className="w-full border-collapse overflow-hidden rounded-2xl text-center">
          <thead>
            <tr>
              <th
                className="py-5 text-4xl border border-[var(--secondary-color)]"
                style={{ backgroundColor: 'var(--secondary-color)' }}
              >
                Prayer
              </th>
              <th
                className="py-5 text-4xl border border-[var(--secondary-color)]"
                style={{ backgroundColor: 'var(--secondary-color)' }}
              >
                Start Time
              </th>
              <th
                className="py-5 text-4xl border border-[var(--secondary-color)]"
                style={{ backgroundColor: 'var(--accent-color)', color: 'var(--background-end)' }}
              >
                Jamaat Time
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.name}>
                <td
                  className="py-5 text-5xl font-semibold border border-[var(--secondary-color)]"
                  style={{ backgroundColor: 'var(--secondary-color)' }}
                >
                  {row.name}
                </td>
                <td className="py-5 text-6xl font-bold border border-[var(--secondary-color)]">
                  {row.startTime ?? '—'}
                </td>
                <td className="py-5 text-6xl font-bold border border-[var(--secondary-color)]">
                  {row.jamaatTime ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
