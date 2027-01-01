'use client';
import { createLiveSetting } from './liveSetting';
import { DEFAULT_JUMUAH_TIMES, normalizeJumuahTimes, type JumuahTimes } from '@/lib/jumuah';

/** Live Jumu'ah times, for the display and the admin. The website gets them from the server. */
export const useJumuahTimes = createLiveSetting<JumuahTimes>({
  storageKey: 'judi.display.jumuah.v1',
  fallback: DEFAULT_JUMUAH_TIMES,
  normalize: normalizeJumuahTimes,
  load: () => import('@/lib/firebase/jumuahSettings').then(module => module.subscribeJumuahTimes),
});
