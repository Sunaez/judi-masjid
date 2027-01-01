// src/app/display/Components/Rotator/Specials/Feedback.tsx
'use client';

import React, { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

interface FeedbackProps {
  displayDuration: number;
}

export default function Feedback({ displayDuration }: FeedbackProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const entryDur = 0.8;
    const exitDur = 0.6;
    const totalSec = displayDuration / 1000;
    const idleDur = Math.max(0, totalSec - entryDur - exitDur);

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();

      // Entry: container fades/slides up
      tl.from(containerRef.current, {
        autoAlpha: 0,
        y: 20,
        duration: entryDur,
        ease: 'power2.out',
      });

      // Fade in the link text
      tl.from(
        linkRef.current,
        { autoAlpha: 0, y: 10, duration: entryDur * 0.8, ease: 'power2.out' },
        `-=${entryDur * 0.5}`
      );

      // Idle: gentle pulse on the link text
      tl.to(
        linkRef.current,
        { scale: 1.02, repeat: 1, yoyo: true, duration: idleDur / 4, ease: 'sine.inOut' },
        `+=${idleDur / 4}`
      );

      // Exit: container fades/slides down
      tl.to(
        containerRef.current,
        { autoAlpha: 0, y: -20, duration: exitDur, ease: 'power1.in' },
        totalSec - exitDur
      );
    }, containerRef);

    return () => ctx.revert();
  }, [displayDuration]);

  return (
    <div
      ref={containerRef}
      className="grid h-full w-full grid-cols-[1fr_auto] items-center gap-20 px-12"
      style={{ color: 'var(--text-color)' }}
    >
      <div className="space-y-8">
        <h2 className="text-8xl font-bold leading-tight">We value your feedback</h2>
        <p ref={linkRef} className="text-5xl leading-snug">
          Scan the code with your phone, or visit{' '}
          <strong className="whitespace-nowrap" style={{ color: 'var(--accent-color)' }}>aljudi-masjid.co.uk</strong>, to share your ideas.
        </p>
      </div>

      {/* The feedback form as a QR code (see FEEDBACK_FORM_URL). White in dark mode too: phones need it. */}
      <div className="rounded-3xl border-2 border-[var(--border-color)] bg-white p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/feedback-form-qr.svg" alt="QR code for the feedback form" width={420} height={420} />
      </div>
    </div>
  );
}
