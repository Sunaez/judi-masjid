// src/app/display/Components/Rotator/index.tsx
'use client';

import { mosqueTimeOnDate, mosqueMinutes } from '@/lib/mosqueClock';

import { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { gsap } from 'gsap';
import useMessages, { MessageWithConditions } from './Messages';
import useValidMessages, { useWeatherMessages } from './Conditions';
import Welcome from './Specials/Welcome';
import DateTimeWeather from './Specials/DateTimeWeather';
import Donation from './Specials/Donation';
import Feedback from './Specials/Feedback';
import EidPrayer from './Specials/EidPrayer';
import PrayerTable from './Specials/PrayerTable';
import Taraweh from './Specials/Taraweh';
import MessageView from './MessageView';
import { NO_TURNS, pickMessage } from './pickMessage';
import { usePrayerTimesContext } from '@/app/display/context/PrayerTimesContext';
import { useDebugContext } from '@/app/display/context/DebugContext';
import { getRotatorSlotOrder, isPrayerSlotOver } from './slotConfig';
import type { SlideKey } from '@/lib/displaySlides';
import { addMinutesToTime, getPostPrayerEvents, TARAWEH_MINUTES_AFTER_ISHA } from '@/lib/prayerTimeUtils';
import { useDisplaySlides } from '@/app/hooks/useDisplaySlides';
import { useWeather } from '@/app/hooks/useWeather';
import EidLanternBackdrop from '@/components/EidLanternBackdrop';
import { isEidPrayerNoticeActive } from '@/lib/eidPrayer';

// Duration each slot is displayed (in milliseconds)
const DISPLAY_MS = 20_000;

/** Shown when none of the slides that are on has anything to show. */
const FALLBACK: SlideKey[] = ['welcome'];

export default function Rotator() {
  // Raw messages fetched from various sources
  const all = useMessages();
  // Prayer times from Firebase context
  const { prayerTimes, jumuahTimes, isRamadan, isFirstTenRamadanDays, isEid, eidPrayer } = usePrayerTimesContext();
  // Debug context for keyboard shortcuts
  const {
    rotatorAdvanceSignal,
    ramadanPreviewActive,
    donationGoalPreviewSignal,
  } = useDebugContext();
  const effectiveRamadan = isRamadan || ramadanPreviewActive;
  const effectiveFirstTenRamadanDays = isFirstTenRamadanDays || ramadanPreviewActive;
  const welcomeGreetingText = effectiveFirstTenRamadanDays
    ? 'Ramadan Mubarak'
    : isEid
    ? 'Eid Mubarak'
    : undefined;
  // Current + forecast weather data
  const { weather: weatherData } = useWeather();
  // Counter to trigger re-renders after prayer times +1min
  const [prayerRefresh, setPrayerRefresh] = useState(0);
  const [showEidPrayer, setShowEidPrayer] = useState(false);
  const slides = useDisplaySlides();
  // Filter messages by validity (e.g. time-based conditions)
  const valid = useValidMessages(all, prayerTimes, weatherData?.condition || null, jumuahTimes);
  // Filter messages that have weather conditions matching current weather
  const weatherMessages = useWeatherMessages(valid, weatherData?.condition || null, prayerTimes, jumuahTimes);
  const slots = useMemo(
    () => getRotatorSlotOrder(effectiveRamadan, showEidPrayer, slides),
    [effectiveRamadan, showEidPrayer, slides]
  );

  // Slides with nothing to show right now are passed over.
  const minute = mosqueMinutes();
  const hasContent = (key: SlideKey) =>
    key === 'message' ? valid.length > 0
      : key === 'weather-message' ? weatherMessages.length > 0
      : key === 'prayer-table' || key === 'taraweh' ? !isPrayerSlotOver(key, prayerTimes, minute, jumuahTimes)
      : key === 'date-time-weather' ? weatherData !== null
      : true;
  const active = slots.some(hasContent) ? slots : FALLBACK;

  // `turn` goes up with every slide, so that showing the same slide twice in a row still starts it again.
  const [{ turn, index }, setPosition] = useState({ turn: 0, index: 0 });
  const goTo = useCallback((next: (index: number) => number) =>
    setPosition(position => ({ turn: position.turn + 1, index: next(position.index) % active.length })), [active]);
  const slot = active[index % active.length];
  const skip = !hasContent(slot);

  useEffect(() => {
    if (skip) goTo(i => i + 1);
  }, [skip, turn, goTo]);

  // Start over when the slides change, such as after an edit in the admin.
  const shownSlides = useRef(active);
  useEffect(() => {
    if (shownSlides.current === active) return;
    shownSlides.current = active;
    goTo(() => 0);
  }, [active, goTo]);

  // The message object to show when in a message slot
  const [currentMessage, setCurrentMessage] = useState<MessageWithConditions | null>(null);
  // The weather-conditional message to show when in a weather-message slot
  const [currentWeatherMessage, setCurrentWeatherMessage] = useState<MessageWithConditions | null>(null);
  // Which message was picked, and for which slot
  const pickRef = useRef({ turn: -1, id: '' });
  const turnsRef = useRef(NO_TURNS);
  const lastWeatherMessage = useRef('');
  const lastAdvanceSignal = useRef(rotatorAdvanceSignal);
  const lastDonationSignal = useRef(donationGoalPreviewSignal);

  // Refs for container (for animation + blur) and progress bar
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => setShowEidPrayer(isEidPrayerNoticeActive(eidPrayer));
    update();
    const timer = setInterval(update, 60_000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [eidPrayer]);

  // ─── Schedule Re-Render After Jama‘at/Maghrib ─────────────────────────────────
  // Sets up a timeout for each prayer's jama‘at time +1 minute or maghrib +1 minute.
  // When each fires, bump `prayerRefresh` to trigger a re-render & animation replay.
  useEffect(() => {
    if (!prayerTimes) return;

    const now = Date.now();
    const timers: number[] = [];

    getPostPrayerEvents(prayerTimes, false, jumuahTimes).forEach(({ time: timeStr }) => {
      const [h, m] = timeStr.split(':').map(Number);
      const fire = mosqueTimeOnDate(h, m + 1);         // schedule at HH:(MM+1):00
      const delay = fire.getTime() - now;
      if (delay > 0) {
        const id = window.setTimeout(() => {
          setPrayerRefresh(x => x + 1);
        }, delay);
        timers.push(id);
      }
    });

    // Cleanup on unmount or if prayerTimes changes
    return () => timers.forEach(id => clearTimeout(id));
  }, [prayerTimes, jumuahTimes]);

  // ─── Brief Blur on Prayer Refresh ────────────────────────────────────────────
  // Applies a small blur class for 1 second whenever prayerRefresh increments.
  useEffect(() => {
    if (prayerRefresh === 0) return;
    const el = containerRef.current;
    if (!el) return;

    el.classList.add('filter', 'blur-sm');
    const timeout = window.setTimeout(() => {
      el.classList.remove('filter', 'blur-sm');
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [prayerRefresh]);

  // ─── Pick a Message for the Message Slots ─────────────────────────────────────
  // The choice is kept for as long as the slot is on screen and the message is still allowed, so
  // the once-a-minute check of the rules doesn't swap it halfway.
  useEffect(() => {
    if (slot !== 'message' && slot !== 'weather-message') {
      pickRef.current = { turn: -1, id: '' };
      return;
    }
    const [choices, setChoice] = slot === 'message' ? [valid, setCurrentMessage] : [weatherMessages, setCurrentWeatherMessage];
    if (choices.length === 0) {
      if (slot === 'message') turnsRef.current = pickMessage(choices, turnsRef.current).turns;
      return;
    }
    let choice = pickRef.current.turn === turn ? choices.find(({ id }) => id === pickRef.current.id) : undefined;
    if (!choice && slot === 'message') {
      const next = pickMessage(choices, turnsRef.current);
      turnsRef.current = next.turns;
      choice = next.choice;
    }
    if (!choice) {
      // Not the same weather message twice in a row, unless it is the only one.
      const others = choices.filter(({ id }) => id !== lastWeatherMessage.current);
      const pool = others.length > 0 ? others : choices;
      choice = pool[Math.floor(Math.random() * pool.length)];
    }
    if (slot === 'weather-message') lastWeatherMessage.current = choice.id;
    pickRef.current = { turn, id: choice.id };
    setChoice(choice);
  }, [turn, slot, valid, weatherMessages]);

  // ─── Advance Through Slots on Interval ───────────────────────────────────────
  // Advance after DISPLAY_MS. Resetting on every turn gives manual previews
  // their full display duration.
  useEffect(() => {
    const timeout = window.setTimeout(() => goTo(i => i + 1), DISPLAY_MS);
    return () => window.clearTimeout(timeout);
  }, [turn, goTo]);

  // ─── Debug: Advance on Key 2 Press ─────────────────────────────────────────────
  // When rotatorAdvanceSignal changes (triggered by pressing "2"), advance to next slot
  useEffect(() => {
    if (rotatorAdvanceSignal > 0 && rotatorAdvanceSignal !== lastAdvanceSignal.current) {
      lastAdvanceSignal.current = rotatorAdvanceSignal;
      goTo(i => i + 1);
    }
  }, [rotatorAdvanceSignal, goTo]);

  // Debug: jump directly to the donation goal slide on "I".
  useEffect(() => {
    if (!donationGoalPreviewSignal || donationGoalPreviewSignal === lastDonationSignal.current) return;
    lastDonationSignal.current = donationGoalPreviewSignal;

    const donationIndex = active.indexOf('donation');
    if (donationIndex >= 0) goTo(() => donationIndex);
  }, [donationGoalPreviewSignal, active, goTo]);

  // ─── GSAP Entry/Exit Animation ───────────────────────────────────────────────
  // Runs on every `turn` or change of `prayerRefresh` to replay the fade-in/progress/fade-out.
  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.from(containerRef.current, {
        autoAlpha: 0,
        y: 30,
        duration: 0.6,
        ease: 'power2.out',
      });
      tl.set(progressRef.current, { width: '0%' });
      tl.to(
        progressRef.current,
        { width: '100%', duration: DISPLAY_MS / 1000, ease: 'none' },
        '<'
      );
      tl.to(
        containerRef.current,
        { autoAlpha: 0, y: -30, duration: 0.6, ease: 'power1.in' },
        `-=${0.6}`
      );
    }, containerRef);

    return () => ctx.revert();
  }, [turn, prayerRefresh]);

  // ─── Render Logic ───────────────────────────────────────────────────────────
  // `turn` plays the animations again each time a slide comes round.
  const renderMessage = (msg: MessageWithConditions | null) =>
    msg && <MessageView key={msg.id} message={msg} playKey={turn} />;

  const timing = { displayDuration: DISPLAY_MS };
  const renderSlide = (key: Exclude<SlideKey, 'message' | 'weather-message'>) => {
    switch (key) {
      case 'welcome':
        return <Welcome {...timing} greetingText={welcomeGreetingText} />;
      case 'eid-prayer':
        return <EidPrayer {...timing} prayer={eidPrayer} />;
      case 'prayer-table':
        return <PrayerTable {...timing} />;
      case 'taraweh':
        return <Taraweh {...timing} tarawehTime={prayerTimes?.ishaJamaat ? addMinutesToTime(prayerTimes.ishaJamaat, TARAWEH_MINUTES_AFTER_ISHA) : '--:--'} />;
      case 'date-time-weather':
        return weatherData && (
          <DateTimeWeather
            {...timing}
            temperature={weatherData.temp}
            condition={weatherData.condition}
            iconCode={weatherData.iconCode}
          />
        );
      case 'donation':
        return <Donation {...timing} />;
      case 'feedback':
        return <Feedback {...timing} />;
    }
  };

  const content = slot === 'message' ? renderMessage(currentMessage)
    : slot === 'weather-message' ? renderMessage(currentWeatherMessage)
    : <div key={turn} className="flex-1 flex items-center justify-center p-8">{renderSlide(slot)}</div>;

  // ─── Main Container ─────────────────────────────────────────────────────────
  // Background wrapper is separate to prevent flash during content transitions
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: 'transparent' }}
    >
      {isEid && <EidLanternBackdrop className="opacity-85" />}
      <div
        ref={containerRef}
        className="relative z-10 flex flex-col h-full w-full p-8"
      >
        {content}
        <div ref={progressRef} className="absolute bottom-0 left-0 h-1 w-0 bg-accent" />
      </div>
    </div>
  );
}
