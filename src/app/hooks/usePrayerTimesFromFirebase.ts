import { mosqueTimeOnDate } from '@/lib/mosqueClock';
import { useEffect, useState } from 'react';
import { getPrayerTimesByDate, getTodayDateString } from '@/lib/firebase/prayerTimes';
import { withTimeout } from '@/lib/withTimeout';
import { readTimetable, cacheTimetable } from '@/lib/timetableCache';
import { normalizePrayerTimes, PRAYER_TIME_KEYS, type PrayerTimes } from '@/lib/normalizePrayerTimes';

const POLL_MS = 5 * 60_000;
const MIN_DELAY_MS = 1_000;
const REQUEST_TIMEOUT_MS = 20_000;

function nextMidnight(now: Date): number {
  return mosqueTimeOnDate(0, 0, now, 1).getTime();
}

// Moving the candidate through sorted windows also handles overlapping windows.
function nextAllowedFetch(candidate: number, times: PrayerTimes | null, now: Date): number {
  if (!times) return candidate;
  const windows = PRAYER_TIME_KEYS.flatMap(key => {
    const time = times[key];
    if (!time) return [];
    const [hours, minutes] = time.split(':').map(Number);
    const prayer = mosqueTimeOnDate(hours, minutes, now);
    return [[prayer.getTime() - 3 * 60_000, prayer.getTime() + 5 * 60_000]];
  }).sort((a, b) => a[0] - b[0]);

  for (const [start, end] of windows) {
    if (candidate >= start && candidate <= end) candidate = end + MIN_DELAY_MS;
  }
  return candidate;
}

/** Times rendered on the server for one London date (DD/MM/YYYY). */
export interface InitialPrayerTimes {
  date: string;
  times: PrayerTimes;
}

/**
 * Server-rendered times are used only if they are for *today in Europe/London*, on whatever
 * time zone the visitor's device is in. A page cached before midnight must not show
 * yesterday's times as today's.
 */
export function acceptInitialTimes(initial: InitialPrayerTimes | null | undefined, now: Date = new Date()): PrayerTimes | null {
  if (!initial || initial.date !== getTodayDateString(now)) return null;
  return normalizePrayerTimes(initial.times);
}

interface PrayerState {
  date: string;
  times: PrayerTimes | null;
  // The day's record was read, but it doesn't exist or has no usable time (not a connection problem).
  isDayMissing: boolean;
  error: string | null;
  isLoading: boolean;
  // Number of failed connection attempts since the last successful fetch.
  // Drives the flashing "connection attempt" indicator in ThemeProvider so we
  // can re-render only to flash the light (not to flicker the error box).
  attempts: number;
}

/** One scheduler owns polling and daily rollover; cached times belong to one date. */
export function usePrayerTimesFromFirebase(initial?: InitialPrayerTimes | null) {
  const [state, setState] = useState<PrayerState>(() => {
    const date = getTodayDateString();
    const times = acceptInitialTimes(initial);
    return { date, times, isDayMissing: false, error: null, isLoading: !times, attempts: 0 };
  });

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let date = getTodayDateString();
    // Prefer this device's cached copy; otherwise keep the server-rendered times (if they are for today).
    let cachedTimes: PrayerTimes | null = readTimetable(date) ?? acceptInitialTimes(initial);
    if (cachedTimes) setState({ date, times: cachedTimes, isDayMissing: false, error: null, isLoading: false, attempts: 0 });
    let generation = 0;
    let requestController: AbortController | undefined;

    function schedule(at: number) {
      if (disposed) return;
      clearTimeout(timer);
      const now = new Date();
      // Midnight takes priority even when a request is still pending.
      const wakeAt = Math.min(at, nextMidnight(now));
      timer = setTimeout(run, Math.max(MIN_DELAY_MS, wakeAt - now.getTime()));
    }

    async function run() {
      if (disposed) return;
      const today = getTodayDateString();
      if (today !== date) {
        date = today;
        cachedTimes = readTimetable(date);
        setState({ date, times: cachedTimes, isDayMissing: false, error: null, isLoading: !cachedTimes, attempts: 0 });
      }

      const now = new Date();
      const allowedAt = nextAllowedFetch(now.getTime(), cachedTimes, now);
      if (allowedAt > now.getTime()) {
        schedule(allowedAt);
        return;
      }

      const requestDate = date;
      const requestGeneration = ++generation;
      requestController?.abort();
      const request = new AbortController();
      requestController = request;
      const isCurrent = () => !disposed && requestGeneration === generation &&
        requestDate === getTodayDateString();
      // Midnight supersedes an old day's request; the deadline also bounds
      // Firestore reads that remain pending during a connection failure.
      schedule(nextMidnight(now));

      try {
        const record = await withTimeout(getPrayerTimesByDate(requestDate), REQUEST_TIMEOUT_MS, request.signal);
        // A missing or invalid time becomes null and is skipped; the rest of the day still loads.
        const newTimes = normalizePrayerTimes(record);
        if (!isCurrent()) return;
        if (!newTimes) {
          setState({ date, times: cachedTimes, isDayMissing: !cachedTimes, isLoading: false, attempts: 0,
            error: `No prayer times found for ${date}. Please sync from Google Sheets.` });
        } else {
          if (!cachedTimes || !PRAYER_TIME_KEYS.every(key => cachedTimes![key] === newTimes[key])) {
            cachedTimes = newTimes;
          }
          setState({ date, times: cachedTimes, isDayMissing: false, error: null, isLoading: false, attempts: 0 });
          cacheTimetable(date, cachedTimes);
        }
      } catch (error) {
        if (!isCurrent()) return;
        console.error('Failed to fetch prayer times from Firebase:', error);
        // Increment attempts on every failed attempt so ThemeProvider can flash the
        // connection-indicator light once per attempt, and surface a message for the
        // error box. The message is intentionally left stable (not bumped here) so the
        // error box does not flicker while only the indicator needs to re-render.
        setState(prev => ({ ...prev, isLoading: false, attempts: prev.attempts + 1,
          error: error instanceof Error ? error.message : 'Connection failed' }));
      } finally {
        if (isCurrent()) {
          const finishedAt = new Date();
          schedule(nextAllowedFetch(finishedAt.getTime() + POLL_MS, cachedTimes, finishedAt));
        }
      }
    }

    void run();
    return () => {
      disposed = true;
      clearTimeout(timer);
      requestController?.abort();
    };
    // `initial` only seeds the first render; later changes must not restart the scheduler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Also hide expired data if another render occurs before the midnight timer runs.
  const isToday = state.date === getTodayDateString();
  return {
    times: isToday ? state.times : null,
    timesDate: isToday && state.times ? state.date : null,
    isDayMissing: isToday && state.isDayMissing,
    error: isToday ? state.error : null,
    isLoading: !isToday || state.isLoading,
    attempts: state.attempts,
  };
}
