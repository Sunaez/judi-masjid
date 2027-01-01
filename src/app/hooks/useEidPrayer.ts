'use client'
import { createLiveSetting } from './liveSetting'
import { DEFAULT_EID_PRAYER, normalizeEidPrayer, type EidPrayer } from '@/lib/eidPrayer'

/** The Eid prayer as set in the admin, live, for the display. The website gets it from the server. */
export const useEidPrayer = createLiveSetting<EidPrayer>({
  storageKey: 'judi.display.eid-prayer.v1',
  fallback: DEFAULT_EID_PRAYER,
  normalize: normalizeEidPrayer,
  load: () => import('@/lib/firebase/eidPrayerSettings').then(module => module.subscribeEidPrayer),
})
