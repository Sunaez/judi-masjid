'use client'
import { createLiveSetting } from './liveSetting'
import { DEFAULT_SLIDESHOW_SETTINGS, normalizeSlideshowSettings, type SlideshowSettings } from '@/lib/firebase/slideshowSettings'

/**
 * When the slideshow takes over the display. The last known setting is used straight away, so a
 * screen that restarts shows the prayer times at once instead of waiting for the internet.
 */
export const useSlideshowSettings = createLiveSetting<SlideshowSettings>({
  storageKey: 'judi.display.slideshow.v1',
  fallback: DEFAULT_SLIDESHOW_SETTINGS,
  normalize: normalizeSlideshowSettings,
  load: () => import('@/lib/firebase/slideshowSettings').then(module => module.subscribeSlideshowSettings),
})
