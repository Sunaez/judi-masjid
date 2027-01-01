'use client';

import { mosqueMinutes, MOSQUE_TIME_ZONE } from '@/lib/mosqueClock';

import React, { useState, useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { usePrayerTimesContext } from '@/app/display/context/PrayerTimesContext';

interface PrayerTableProps {
  /** How long this panel stays on screen (ms) */
  displayDuration: number;
}

const NIGHT_PRAYERS = new Set(['Fajr', 'Maghrib', 'Isha']);

export default function PrayerTable({ displayDuration }: PrayerTableProps) {
  // Get prayer times from Firebase context
  const { prayerTimes } = usePrayerTimesContext();
  const containerRef = useRef<HTMLDivElement>(null);

  // Real-time clock state
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    const entryDur = 0.6;
    const exitDur = 0.6;
    const idleSec = Math.max(0, displayDuration / 1000 - entryDur - exitDur);

    const ctx = gsap.context(() => {
      const items = containerRef.current!.querySelectorAll<HTMLElement>('[data-prayer]');
      const tl = gsap.timeline();

      tl.from(
        items,
        {
          y: 50,
          autoAlpha: 0,
          duration: entryDur,
          ease: 'back.out(1.7)',
          stagger: 0.1,
        },
        0
      );

      tl.to({}, { duration: idleSec });

      tl.to(
        items,
        {
          y: -30,
          autoAlpha: 0,
          duration: exitDur,
          ease: 'power1.in',
          stagger: 0.1,
        },
        `+=0`
      );
    }, containerRef);

    return () => ctx.revert();
  }, [displayDuration, prayerTimes]);

  if (!prayerTimes) {
    return (
      <div className="flex-1 flex items-center justify-center">
        Loading prayer times…
      </div>
    );
  }

  const currentMin = mosqueMinutes(now);
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };

  const allTimes = [
    { name: 'Fajr',    time: prayerTimes.fajrJamaat },
    { name: 'Dhuhr',   time: prayerTimes.dhuhrJamaat },
    { name: 'Asr',     time: prayerTimes.asrJamaat },
    { name: 'Maghrib', time: prayerTimes.maghrib },
    { name: 'Isha',    time: prayerTimes.ishaJamaat },
  ];
  // A prayer with no jama'at time is left out.
  const upcoming = allTimes.flatMap(({ name, time }) => time && toMin(time) > currentMin ? [{ name, time }] : []);

  if (upcoming.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-3xl font-semibold">
        All prayers for today have passed.
      </div>
    );
  }

  const nextIndex = 0;

  return (
    <div
      ref={containerRef}
      style={{
        display: 'grid',
        width: '100%',
        height: '100%',
        gridTemplateRows: 'auto 1fr 2fr',
        gridTemplateColumns: `repeat(${upcoming.length}, 1fr)`,
      }}
    >
      {/* Real-time clock row */}
{/* Real-time clock row */}
<div
  style={{
    gridColumn: `1 / span ${upcoming.length}`,
    textAlign: 'center',
    fontSize: '43.2px',
    fontWeight: 'bold',
    padding: '0.5rem 0',
    color: 'var(--text-color)', // <-- Added this line
  }}
>
  {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: MOSQUE_TIME_ZONE })}
</div>


      {upcoming.map(({ name, time }, i) => {
        const isNightPrayer = NIGHT_PRAYERS.has(name);
        const isNext = i === nextIndex;

        const nameBg = isNightPrayer ? 'var(--static-dark-accent-color)' : 'var(--accent-color)';
        const timeBg = isNightPrayer ? 'var(--static-dark-background-end)' : 'var(--surface)';
        const nameTextColor = isNightPrayer ? 'var(--static-dark-background-end)' : 'var(--background-end)';
        const timeTextColor = isNightPrayer ? 'var(--static-dark-text-color)' : 'var(--text-color)';
        const borderStyle = isNext
          ? `4px solid var(--secondary-color)`
          : `1px solid var(--secondary-color)`;

        return (
          <div
            key={name}
            data-prayer={name}
            data-period={isNightPrayer ? 'night' : 'day'}
            style={{
              gridRow: '2 / span 2',
              gridColumn: i + 1,
              display: 'flex',
              flexDirection: 'column',
              border: borderStyle,
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                flex: 1,
                backgroundColor: nameBg,
                color: nameTextColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  fontSize: '64.8px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                {name}
              </span>
            </div>
            <div
              style={{
                flex: 2,
                backgroundColor: timeBg,
                color: timeTextColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  fontSize: '108px',
                  fontWeight: 800,
                }}
              >
                {time}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
