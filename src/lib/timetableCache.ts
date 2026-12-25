import { normalizePrayerTimes, type PrayerTimes } from '@/lib/normalizePrayerTimes';

const CACHE_KEY = 'judi.display.timetables.v1';
const MAX_AGE_MS = 7 * 86_400_000;
type Cache = Record<string, { times: unknown; savedAt: number }>;
function read(): Cache {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
/** Times saved for exactly this date (some may be null). Another day's times are never returned. */
export function readTimetable(date: string): PrayerTimes | null {
  const value = read()[date];
  return value && Date.now() - value.savedAt < MAX_AGE_MS ? normalizePrayerTimes(value.times) : null;
}
export function cacheTimetable(date: string, value: unknown) {
  const times = normalizePrayerTimes(value);
  if (!times) return;
  try {
    const entries = Object.entries(read()).filter(([key, entry]) => key !== date &&
      entry && Date.now() - entry.savedAt < MAX_AGE_MS && normalizePrayerTimes(entry.times));
    entries.push([date, { times, savedAt: Date.now() }]);
    // Keep only a few date-labelled snapshots; never grow with continuous use.
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-4))));
  } catch { /* The running display still works if persistent storage is denied. */ }
}
/**
 * The most recently saved sunrise and Maghrib, whatever day they are for. Only for switching the
 * day/night colours when today's are missing; never show these as prayer times.
 */
export function readLastKnownSunTimes(): { sunrise: string; maghrib: string } | null {
  const entries = Object.values(read()).filter(Boolean).sort((a, b) => b.savedAt - a.savedAt);
  for (const entry of entries) {
    const times = normalizePrayerTimes(entry.times);
    if (times?.sunrise && times.maghrib) return { sunrise: times.sunrise, maghrib: times.maghrib };
  }
  return null;
}
