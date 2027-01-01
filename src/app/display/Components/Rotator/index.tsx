// src/app/display/Components/Rotator/index.tsx
'use client';

import { mosqueTimeOnDate, mosqueMinutes } from '@/lib/mosqueClock';

import React, { useEffect, useState, useRef, useMemo } from 'react';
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
import type { PrayerTimes } from '@/lib/normalizePrayerTimes';
import { usePrayerTimesContext } from '@/app/display/context/PrayerTimesContext';
import { useDebugContext } from '@/app/display/context/DebugContext';
import { getRotatorSlotOrder, type RotatorSlotKey } from './slotConfig';
import { addMinutesToTime } from '@/lib/prayerTimeUtils';
import { useWeather } from '@/app/hooks/useWeather';
import EidLanternBackdrop from '@/components/EidLanternBackdrop';
import {
  isEidAlAdhaPrayerNoticeActive,
} from '@/lib/eidPrayerNotice';

// Duration each slot is displayed (in milliseconds)
const DISPLAY_MS = 20_000;

type RotatorSlot =
  | { type: 'message'; key: 'message' }
  | { type: 'weather-message'; key: 'weather-message' }
  | {
      type: 'special';
      key: Exclude<RotatorSlotKey, 'message' | 'weather-message'>;
      component: React.ComponentType<any>;
    };

function buildSlots(isRamadan: boolean, showEidAlAdhaPrayer: boolean): RotatorSlot[] {
  return getRotatorSlotOrder(isRamadan, showEidAlAdhaPrayer).map((key): RotatorSlot => {
    if (key === 'message') return { type: 'message', key }
    if (key === 'weather-message') return { type: 'weather-message', key }

    const componentMap: Record<
      Exclude<RotatorSlotKey, 'message' | 'weather-message'>,
      React.ComponentType<any>
    > = {
      welcome: Welcome,
      'eid-prayer': EidPrayer,
      'prayer-table': PrayerTable,
      taraweh: Taraweh,
      'date-time-weather': DateTimeWeather,
      donation: Donation,
      feedback: Feedback,
    }

    return {
      type: 'special',
      key,
      component: componentMap[key],
    }
  })
}

export default function Rotator() {
  // Raw messages fetched from various sources
  const all = useMessages();
  // Prayer times from Firebase context
  const { prayerTimes, isRamadan, isFirstTenRamadanDays, isEid } = usePrayerTimesContext();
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
  const [showEidAlAdhaPrayer, setShowEidAlAdhaPrayer] = useState(false);
  // Filter messages by validity (e.g. time-based conditions)
  const valid = useValidMessages(all, prayerTimes, weatherData?.condition || null);
  // Filter messages that have weather conditions matching current weather
  const weatherMessages = useWeatherMessages(valid, weatherData?.condition || null, prayerTimes);
  // Build slot order dynamically (Taraweh slot only during Ramadan)
  const slots = useMemo(
    () => buildSlots(effectiveRamadan, showEidAlAdhaPrayer),
    [effectiveRamadan, showEidAlAdhaPrayer]
  );

  // Index of the current slot (cycles through `slots`)
  const [index, setIndex] = useState(0);
  // The message object to show when in a message slot
  const [currentMessage, setCurrentMessage] = useState<MessageWithConditions | null>(null);
  // The weather-conditional message to show when in a weather-message slot
  const [currentWeatherMessage, setCurrentWeatherMessage] = useState<MessageWithConditions | null>(null);
  // Which message was picked, and for which slot
  const pickRef = useRef({ index: -1, id: '' });
  const turnsRef = useRef(NO_TURNS);
  const lastAdvanceSignal = useRef(rotatorAdvanceSignal);
  const lastDonationSignal = useRef(donationGoalPreviewSignal);

  // Refs for container (for animation + blur) and progress bar
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  // Keep index valid if slot count changes (e.g. Ramadan starts/ends)
  useEffect(() => {
    setIndex(prev => prev % slots.length);
  }, [slots.length]);

  useEffect(() => {
    const update = () => setShowEidAlAdhaPrayer(isEidAlAdhaPrayerNoticeActive());
    update();
    const timer = setInterval(update, 60_000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  // ─── Schedule Re-Render After Jama‘at/Maghrib ─────────────────────────────────
  // Sets up a timeout for each prayer's jama‘at time +1 minute or maghrib +1 minute.
  // When each fires, bump `prayerRefresh` to trigger a re-render & animation replay.
  useEffect(() => {
    if (!prayerTimes) return;

    // Keys we want to observe (+1min after these triggers)
    type Key = keyof PrayerTimes;
    const triggerKeys: Key[] = [
      'fajrJamaat',
      'dhuhrJamaat',
      'asrJamaat',
      'ishaJamaat',
      'maghrib',
    ];

    const now = Date.now();
    const timers: number[] = [];

    triggerKeys.forEach(key => {
      const timeStr = prayerTimes[key];      // e.g. "18:45"
      if (!timeStr) return;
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
  }, [prayerTimes]);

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
  // the once-a-minute check of the rules doesn't swap it halfway. With nothing to show, skip on.
  useEffect(() => {
    const slot = slots[index];
    if (slot?.type !== 'message' && slot?.type !== 'weather-message') {
      pickRef.current = { index: -1, id: '' };
      return;
    }
    const [choices, setChoice] = slot.type === 'message' ? [valid, setCurrentMessage] : [weatherMessages, setCurrentWeatherMessage];
    if (choices.length === 0) {
      if (slot.type === 'message') turnsRef.current = pickMessage(choices, turnsRef.current).turns;
      setIndex(i => (i + 1) % slots.length);
      return;
    }
    const kept = pickRef.current.index === index ? choices.find(({ id }) => id === pickRef.current.id) : undefined;
    let choice = kept;
    if (!choice && slot.type === 'message') {
      const next = pickMessage(choices, turnsRef.current);
      turnsRef.current = next.turns;
      choice = next.choice;
    }
    choice ??= choices[Math.floor(Math.random() * choices.length)];
    pickRef.current = { index, id: choice.id };
    setChoice(choice);
  }, [index, valid, weatherMessages, slots]);

  // ─── Skip PrayerTable When All Prayers Have Passed ─────────────────────────────
  // After Isha is finished for the day (or if there are no times today), skip these slots entirely.
  useEffect(() => {
    const slot = slots[index];
    if (!slot) return;

    if (slot.type === 'special' && (slot.key === 'prayer-table' || slot.key === 'taraweh')) {
      const toMin = (t: string) => {
        const [h, m] = t.split(':').map(Number);
        return h * 60 + m;
      };
      const now = new Date();
      const currentMin = mosqueMinutes(now);

      // Check if all relevant prayers have passed (Taraweh is last during Ramadan)
      const allTimes = [
        prayerTimes?.fajrJamaat,
        prayerTimes?.dhuhrJamaat,
        prayerTimes?.asrJamaat,
        prayerTimes?.maghrib,
        prayerTimes?.ishaJamaat,
      ].flatMap(time => time ? [toMin(time)] : []);
      const noTaraweh = slot.key === 'taraweh' && !prayerTimes?.ishaJamaat;
      if (effectiveRamadan && prayerTimes?.ishaJamaat) {
        allTimes.push(toMin(addMinutesToTime(prayerTimes.ishaJamaat, 20)));
      }
      const allPassed = allTimes.every(t => currentMin > t);

      if (allPassed || noTaraweh) {
        // Skip to next slot
        setIndex(i => (i + 1) % slots.length);
      }
    }
  }, [index, prayerTimes, slots, effectiveRamadan]);

  // ─── Advance Through Slots on Interval ───────────────────────────────────────
  // Advance after DISPLAY_MS. Resetting on index changes gives manual previews
  // their full display duration.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setIndex(i => (i + 1) % slots.length);
    }, DISPLAY_MS);
    return () => window.clearTimeout(timeout);
  }, [index, slots.length]);

  // ─── Debug: Advance on Key 2 Press ─────────────────────────────────────────────
  // When rotatorAdvanceSignal changes (triggered by pressing "2"), advance to next slot
  useEffect(() => {
    if (rotatorAdvanceSignal > 0 && rotatorAdvanceSignal !== lastAdvanceSignal.current) {
      lastAdvanceSignal.current = rotatorAdvanceSignal;
      setIndex(i => (i + 1) % slots.length);
    }
  }, [rotatorAdvanceSignal, slots.length]);

  // Debug: jump directly to the donation goal slide on "I".
  useEffect(() => {
    if (!donationGoalPreviewSignal || donationGoalPreviewSignal === lastDonationSignal.current) return;
    lastDonationSignal.current = donationGoalPreviewSignal;

    const donationIndex = slots.findIndex(
      slot => slot.type === 'special' && slot.key === 'donation'
    );

    if (donationIndex >= 0) {
      setIndex(donationIndex);
    }
  }, [donationGoalPreviewSignal, slots]);

  // ─── GSAP Entry/Exit Animation ───────────────────────────────────────────────
  // Runs on every change of `index` or `prayerRefresh` to replay the fade-in/progress/fade-out.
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
  }, [index, prayerRefresh, donationGoalPreviewSignal]);

  // ─── Render Logic ───────────────────────────────────────────────────────────
  const slot = slots[index] ?? slots[0];
  if (!slot) return null;

  let content: React.ReactNode;

  // `index` plays the animations again each time the slot comes round.
  const renderMessage = (msg: MessageWithConditions | null) =>
    msg && <MessageView key={msg.id} message={msg} playKey={index} />;

  if (slot.type === 'message') {
    // Show the two-panel Arabic/English message + footer
    content = renderMessage(currentMessage);
  } else if (slot.type === 'weather-message') {
    // Show a weather-conditional message (same layout as regular messages)
    // Note: If no weather messages match, the slot is skipped entirely (see useEffect above)
    content = renderMessage(currentWeatherMessage);
  } else {
    // Render a special component with its specific props
    const Special = slot.component as React.ComponentType<any>;
    const specialProps: Record<string, any> =
      slot.key === 'date-time-weather'
        ? {
            temperature: weatherData?.temp ?? null,
            condition: weatherData?.condition ?? 'Weather unavailable',
            iconCode: weatherData?.iconCode ?? '',
            displayDuration: DISPLAY_MS,
          }
        : slot.key === 'prayer-table'
        ? { prayerTimes, displayDuration: DISPLAY_MS }
        : slot.key === 'taraweh'
        ? {
            displayDuration: DISPLAY_MS,
            tarawehTime: prayerTimes?.ishaJamaat ? addMinutesToTime(prayerTimes.ishaJamaat, 20) : '--:--',
          }
        : slot.key === 'welcome'
        ? { displayDuration: DISPLAY_MS, greetingText: welcomeGreetingText }
        : { displayDuration: DISPLAY_MS };

    content = (
      <div className="flex-1 flex items-center justify-center p-8">
        <Special
          key={
            slot.key === 'donation'
              ? `donation-${donationGoalPreviewSignal}`
              : slot.key
          }
          {...specialProps}
        />
      </div>
    );
  }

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
