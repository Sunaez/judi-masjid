// src/app/display/Components/DowntimeDisplay.tsx
'use client';

import React, { useEffect, useState, useRef } from 'react';
import { gsap } from 'gsap';
import { usePrayerTimesContext } from '../context/PrayerTimesContext';
import {
  getPrayerTimesByDate,
  getTodayDateString,
  getTomorrowDateString,
} from '@/lib/firebase/prayerTimes';
import { normalizePrayerTimes, type PrayerTimes } from '@/lib/normalizePrayerTimes';
import IslamicBackdrop from './IslamicBackdrop';

import { useWeather } from '@/app/hooks/useWeather';
import { withTimeout } from '@/lib/withTimeout';
import { readTimetable, cacheTimetable } from '@/lib/timetableCache';
import { getJamaatRows, timeToMinutes, type JamaatRow } from '@/lib/prayerTimeUtils';
import { getJumuahTime, isFriday } from '@/lib/jumuah';
import { useJumuahTimes } from '@/app/hooks/useJumuahTimes';
import { ISLAMIC_CALENDAR_LOCALE } from '@/lib/islamicDate';
import { mosqueParts, mosqueTimeOnDate, MOSQUE_TIME_ZONE } from '@/lib/mosqueClock';

const TIMETABLE_REFRESH_MS = 5 * 60_000;
const TIMETABLE_TIMEOUT_MS = 20_000;

/** One time for the whole row: no jama'at time, or the jama'at is at the start (always so for Maghrib). */
function hasSingleTime({ startTime, jamaatTime }: JamaatRow): boolean {
  return !jamaatTime || (startTime !== null && timeToMinutes(startTime) === timeToMinutes(jamaatTime));
}

/**
 * Simplified display for off-peak hours.
 * Two-column layout:
 * - Left: Date, time, and weather
 * - Right: Start and jama'at times for the upcoming day
 */
export default function DowntimeDisplay() {
  const { prayerTimes, isRamadan } = usePrayerTimesContext();
  const [now, setNow] = useState(() => new Date());
  const { weather } = useWeather();
  const jumuahTimes = useJumuahTimes();
  const [timetable, setTimetable] = useState<{
    date: string; times: PrayerTimes | null; failed: false | 'missing' | 'error';
  } | null>(null);

  // Refs for GSAP animations
  const containerRef = useRef<HTMLDivElement>(null);
  const leftColRef = useRef<HTMLDivElement>(null);
  const rightColRef = useRef<HTMLDivElement>(null);

  // Check every second, so the minute changes on time
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Determine if we're past midnight (showing "today's" times instead of "tomorrow's")
  // After midnight, the "next day" times are actually today's times
  const isAfterMidnight = mosqueParts(now).hour < 12; // Before noon means we crossed midnight
  const prayerTimesDateString = isAfterMidnight
    ? getTodayDateString(now)
    : getTomorrowDateString(now);
  // The provider's current-day data is authoritative after midnight. Never use
  // today's Fajr as a fallback for tomorrow's timetable.
  const displayPrayerTimes = (isAfterMidnight ? prayerTimes : null) ??
    (timetable?.date === prayerTimesDateString ? timetable.times : null) ?? readTimetable(prayerTimesDateString);
  const prayerTimesDate = mosqueTimeOnDate(12, 0, now, isAfterMidnight ? 0 : 1);

  // The night before Friday (Thursday evening until Fajr), Jumu'ah takes Dhuhr's place.
  const rows = displayPrayerTimes && getJamaatRows(displayPrayerTimes, false).map(row =>
    row.name === 'Dhuhr' && isFriday(prayerTimesDate)
      ? { ...row, name: "Jumu'ah", jamaatTime: getJumuahTime(prayerTimesDate, jumuahTimes) }
      : row
  );

  const prayerTimesDateLabel = prayerTimesDate.toLocaleDateString('en-GB', { timeZone: MOSQUE_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  // Entry animation
  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();

      // Fade in container
      tl.from(containerRef.current, {
        autoAlpha: 0,
        duration: 1.2,
        ease: 'power2.out',
      });

      // Left column slide in from left
      tl.from(
        leftColRef.current,
        {
          autoAlpha: 0,
          x: -50,
          duration: 0.8,
          ease: 'power2.out',
        },
        '-=0.6'
      );

      // Right column slide in from right
      tl.from(
        rightColRef.current,
        {
          autoAlpha: 0,
          x: 50,
          duration: 0.8,
          ease: 'power2.out',
        },
        '-=0.6'
      );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  // Refresh independently of date changes so an outage or later upload recovers.
  useEffect(() => {
    let isCancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    async function fetchDisplayPrayerTimes() {
      if (isCancelled) return;
      try {
        const times = normalizePrayerTimes(await withTimeout(
          getPrayerTimesByDate(prayerTimesDateString), TIMETABLE_TIMEOUT_MS, controller.signal
        ));
        if (!isCancelled) {
          if (times) cacheTimetable(prayerTimesDateString, times);
          setTimetable(previous => ({
            date: prayerTimesDateString,
            times: times ?? (previous?.date === prayerTimesDateString ? previous.times : null),
            failed: times ? false : 'missing',
          }));
        }
      } catch (error) {
        if (!isCancelled) {
          console.error('[DowntimeDisplay] Failed to fetch display prayer times:', error);
          setTimetable(previous => ({
            date: prayerTimesDateString,
            times: previous?.date === prayerTimesDateString ? previous.times : null,
            failed: 'error',
          }));
        }
      } finally {
        if (!isCancelled) {
          timer = setTimeout(fetchDisplayPrayerTimes, TIMETABLE_REFRESH_MS);
        }
      }
    }

    fetchDisplayPrayerTimes();

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [prayerTimesDateString]);

  // Format time - larger display
  const time = now.toLocaleTimeString('en-GB', { timeZone: MOSQUE_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });

  // Format dates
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

  // Prayer times label - "Today's" if after midnight, "Tomorrow's" if before
  const prayerTimesLabel = isAfterMidnight ? "Today's Prayer Times" : "Tomorrow's Prayer Times";

  return (
    <div
      ref={containerRef}
      className="display-downtime-screen relative flex h-full w-full items-center justify-center p-12"
      style={{
        backgroundImage: 'radial-gradient(ellipse at 15% 15%, color-mix(in srgb, var(--aero-glow) 9%, transparent), transparent 60%), linear-gradient(135deg, var(--background-start), var(--background-end))',
        color: 'var(--text-color)',
      }}
    >
      <IslamicBackdrop className="islamic-backdrop-downtime" />

      {/* Dimming overlay for off-peak feel */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'var(--overlay-dark)',
        }}
      />

      {/* Two-column layout */}
      <div className="relative z-10 grid grid-cols-2 gap-16 w-full max-w-[1800px] h-full items-center">
        {/* Left Column: Date, Time, Weather */}
        <div ref={leftColRef} className="flex flex-col justify-center space-y-8">
          {/* Main time display - extra large */}
          <div className="text-center">
            <span
              className="font-extrabold"
              style={{ fontSize: '14rem', lineHeight: 1, letterSpacing: '-0.02em' }}
            >
              {time}
            </span>
          </div>

          {/* Date display - larger */}
          <div className="text-center space-y-3">
            <div className="text-6xl font-bold opacity-90">{gregorianDate}</div>
            <div className="text-5xl opacity-70">{hijriDate}</div>
          </div>

          {/* Weather display - larger */}
          {weather && (
            <div className="flex items-center justify-center gap-8 mt-8">
              <div
                className="p-6 rounded-3xl"
                style={{ backgroundColor: 'var(--secondary-color)', opacity: 0.8 }}
              >
                <img
                  src={`https://openweathermap.org/img/wn/${weather.iconCode}@4x.png`}
                  alt={weather.condition}
                  className="w-40 h-40"
                />
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-8xl font-extrabold">{weather.temp}°C</span>
                <span className="text-4xl uppercase opacity-80">{weather.condition}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Prayer Times */}
        <div ref={rightColRef} className="flex flex-col justify-center">
          {/* Header */}
          <div
            className="text-4xl font-semibold uppercase tracking-wider opacity-70 mb-8 text-center"
            style={{ letterSpacing: '0.1em' }}
          >
            {prayerTimesLabel}
          </div>

          {/* Date label */}
          {prayerTimesDateLabel && (
            <div className="text-3xl opacity-60 mb-10 text-center">
              {prayerTimesDateLabel}
            </div>
          )}

          {rows ? (
            <table className="downtime-prayer-table">
              <thead>
                <tr>
                  <th scope="col">Prayer</th>
                  <th scope="col">Starts</th>
                  <th scope="col">Jama&apos;at</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.name}>
                    <th scope="row">{row.name}</th>
                    {hasSingleTime(row) ? (
                      <td colSpan={2}>{row.startTime ?? '—'}</td>
                    ) : (
                      <>
                        <td>{row.startTime ?? '—'}</td>
                        <td>{row.jamaatTime}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-center text-3xl opacity-70" role="status">
              {timetable?.date !== prayerTimesDateString || !timetable.failed
                ? 'Loading prayer times...'
                : timetable.failed === 'missing'
                ? 'No prayer times for this day yet.'
                : 'Prayer times unavailable. Retrying...'}
            </div>
          )}
        </div>
      </div>

      {/* Subtle branding at bottom */}
      <div
        className="absolute bottom-8 text-xl font-light uppercase opacity-30 z-10"
        style={{ letterSpacing: '0.2em' }}
      >
        Off-Peak Mode{isRamadan ? ' • Ramadan' : ''}
      </div>
    </div>
  );
}
