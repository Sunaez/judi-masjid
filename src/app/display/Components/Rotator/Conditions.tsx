// src/app/display/Components/Rotator/Conditions.tsx
'use client';

import { mosqueMinutes, MOSQUE_TIME_ZONE } from '@/lib/mosqueClock';

import { useEffect, useMemo, useReducer } from 'react';
import type { MessageWithConditions } from './Messages';
import type { ConditionData } from './types';
import type { PrayerTimes } from '@/lib/normalizePrayerTimes';
import { getJumuahTime, isFriday, type JumuahTimes } from '@/lib/jumuah';
import { isMessageDue, londonDay, weatherMatches } from '@/lib/messageRules';

/**
 * Returns messages that have a weather condition matching the current weather.
 * Only includes messages that explicitly have a 'weather' condition type.
 */
export function useWeatherMessages(
  all: MessageWithConditions[],
  currentWeather: string | null,
  prayerTimes: PrayerTimes | null = null,
  jumuahTimes?: JumuahTimes
) {
  const eligible = useValidMessages(all, prayerTimes, currentWeather, jumuahTimes);
  return useMemo(() => {
    if (!currentWeather) return [];

    return eligible.filter(msg =>
      msg.conditions.some((cond: ConditionData) => {
        if (cond.type === 'weather') {
          return cond.entries.some(e => weatherMatches(e.weather, currentWeather));
        }
        return false;
      })
    );
  }, [eligible, currentWeather]);
}

/** Every message whose own rules match now, checked again each minute. */
export default function useValidMessages(
  all: MessageWithConditions[],
  prayerTimes: PrayerTimes | null,
  currentWeather: string | null,
  jumuahTimes?: JumuahTimes
) {
  const [, refreshClock] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const now = new Date();
      timer = setTimeout(tick, 60_000 - now.getSeconds() * 1_000 - now.getMilliseconds());
    };
    const tick = () => {
      clearTimeout(timer);
      refreshClock();
      schedule();
    };
    schedule();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const now = new Date();
  const minute = mosqueMinutes(now);
  const weekday = now.toLocaleDateString('en-GB', { weekday: 'long', timeZone: MOSQUE_TIME_ZONE });
  const today = londonDay(now);
  const jumuahTime = jumuahTimes && isFriday(now) ? getJumuahTime(now, jumuahTimes) : null;
  return useMemo(
    () => all.filter(message => isMessageDue(message, { minute, weekday, today, prayerTimes, jumuahTime, weather: currentWeather })),
    [all, prayerTimes, jumuahTime, currentWeather, minute, weekday, today]
  );
}
