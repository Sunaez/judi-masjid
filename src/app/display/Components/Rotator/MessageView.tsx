'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { messageText } from '@/lib/messageRules';
import { tidyVerseText } from '@/lib/quranSurahs';
import { animateText } from './animateText';
import Footer from './Footer';
import type { MessageData } from './types';

// Pixels on the 1920x1080 stage. Below the smallest size, text is hard to read from the back.
const LARGEST_TEXT = 56;
const LARGEST_ANNOUNCEMENT = 80;
export const SMALLEST_TEXT = 30;

/** The largest size at which the text fits the height it has. */
function fitText(element: HTMLElement, height: number, largest: number): boolean {
  const fits = (size: number) => {
    element.style.fontSize = `${size}px`;
    return element.offsetHeight <= height;
  };
  if (fits(largest)) return true;
  if (!fits(SMALLEST_TEXT)) return false;
  let [low, high] = [SMALLEST_TEXT, largest];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return fits(low);
}

/**
 * One message as the display shows it: Arabic and English side by side with the reference below.
 * Used by the display and by the admin's preview, so the two can't differ.
 */
export default function MessageView({ message, playKey = 0, onFit }: {
  message: MessageData;
  /** Change it to play the animations again; -1 shows the text without any. */
  playKey?: string | number;
  /** Told whether the whole text fits on the screen. */
  onFit?: (fits: boolean) => void;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  const arabicRef = useRef<HTMLDivElement>(null);
  const englishRef = useRef<HTMLDivElement>(null);
  const saved = messageText(message);
  const isAnnouncement = message.sourceType === 'other';
  const english = message.sourceType === 'quran' ? tidyVerseText(saved.english) : saved.english;
  const arabic = saved.arabic;
  const isAlone = isAnnouncement && !(arabic && english);
  const largest = isAlone ? LARGEST_ANNOUNCEMENT : LARGEST_TEXT;

  const onFitRef = useRef(onFit);
  useEffect(() => { onFitRef.current = onFit; }, [onFit]);
  const fit = useCallback(() => {
    const height = areaRef.current?.clientHeight ?? 0;
    const results = [arabicRef.current, englishRef.current].map(element => !element || fitText(element, height, largest));
    onFitRef.current?.(results.every(Boolean));
  }, [largest]);

  useLayoutEffect(fit, [fit, arabic, english]);
  useEffect(() => {
    // The Arabic font changes the height once it has loaded.
    const fonts = document.fonts;
    if (!fonts) return;
    fonts.addEventListener?.('loadingdone', fit);
    return () => fonts.removeEventListener?.('loadingdone', fit);
  }, [fit]);

  // Only a new message or `playKey` plays the animations, not a correction to the text.
  const latest = useRef({ message, arabic, english });
  useLayoutEffect(() => { latest.current = { message, arabic, english }; });
  useLayoutEffect(() => {
    if (playKey === -1) return;
    const context = gsap.context(() => {
      const { message: { sourceType, animations }, arabic, english } = latest.current;
      if (arabicRef.current) animateText(arabicRef.current, arabic, animations?.[`${sourceType}Arabic`], true, 0.4);
      if (englishRef.current) animateText(englishRef.current, english, animations?.[`${sourceType}English`], false, 0.6);
    });
    return () => context.revert();
  }, [playKey]);

  // Announcements keep their line breaks, and use the full width in a single language.
  const textStyle = { color: 'var(--text-color)', lineHeight: 1.5, whiteSpace: isAnnouncement ? 'pre-line' : undefined, overflowWrap: 'anywhere' } as const;
  return (
    <>
      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-between gap-12 overflow-hidden">
        {arabic && <div ref={arabicRef} lang="ar" dir="rtl" className="arabic-text rtl min-w-0 flex-1" style={{ ...textStyle, textAlign: isAlone ? 'center' : undefined }}>{arabic}</div>}
        {english && <div ref={englishRef} className="min-w-0 flex-1" style={{ ...textStyle, textAlign: isAlone ? 'center' : undefined }}>{english}</div>}
      </div>
      <Footer message={message} />
    </>
  );
}
