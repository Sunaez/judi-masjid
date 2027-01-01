'use client';

import React, { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { eidMapUrl, formatEidTime, type EidPrayer as EidPrayerDetails } from '@/lib/eidPrayer';

interface EidPrayerProps {
  prayer: EidPrayerDetails;
  displayDuration: number;
}

export default function EidPrayer({ prayer, displayDuration }: EidPrayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const entryDur = 0.8;
    const exitDur = 0.6;
    const totalSec = displayDuration / 1000;
    const exitStart = Math.max(totalSec - exitDur, entryDur + 0.1);

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();

      tl.from(rootRef.current, {
        autoAlpha: 0,
        y: 24,
        duration: entryDur,
        ease: 'power2.out',
      });

      const details = rootRef.current?.querySelectorAll<HTMLElement>('.eid-detail') ?? [];
      tl.from(
        details,
        {
          autoAlpha: 0,
          y: 24,
          stagger: 0.16,
          duration: 0.55,
          ease: 'power2.out',
        },
        `-=${entryDur * 0.4}`
      );

      tl.to(
        rootRef.current,
        {
          autoAlpha: 0,
          y: -24,
          duration: exitDur,
          ease: 'power1.in',
        },
        exitStart
      );
    }, rootRef);

    return () => ctx.revert();
  }, [displayDuration]);

  return (
    <div
      ref={rootRef}
      className="grid h-full w-full grid-cols-[1.05fr_0.95fr] items-start gap-8 p-4"
      style={{ color: 'var(--text-color)' }}
    >
      <div className="flex h-full flex-col justify-start pt-2">
        <div
          className="eid-detail mb-5 w-fit rounded-full px-8 py-3 text-3xl font-bold uppercase tracking-wide"
          style={{
            backgroundColor: 'var(--accent-color)',
            color: 'var(--x-text-color)',
          }}
        >
          {prayer.name} Notice
        </div>

        <h2 className="eid-detail text-7xl font-extrabold leading-[1.08]">
          {prayer.name} Prayer
        </h2>

        <div className="eid-detail mt-4 text-6xl font-bold leading-[1.08]">
          {prayer.place}
        </div>

        <div className="eid-detail mt-6 flex items-end gap-5">
          <span className="text-5xl font-semibold">Starts at</span>
          <span
            className="text-8xl font-extrabold leading-[1.08]"
            style={{ color: 'var(--accent-color)' }}
          >
            {formatEidTime(prayer.time)}
          </span>
        </div>

        <p className="eid-detail mt-6 text-5xl font-semibold leading-[1.12]">
          Brothers and sisters are welcome.
        </p>
      </div>

      <div className="eid-detail h-full min-h-0 overflow-hidden rounded-2xl border-4 border-[var(--border-color)] shadow-2xl">
        <iframe
          src={eidMapUrl(prayer.place)}
          width="600"
          height="450"
          style={{ border: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          title={`${prayer.place} map`}
          className="h-full w-full"
        />
      </div>
    </div>
  );
}
