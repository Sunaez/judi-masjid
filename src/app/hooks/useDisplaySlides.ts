'use client'
import { createLiveSetting } from './liveSetting'
import { DEFAULT_SLIDES, normalizeSlides, type DisplaySlide } from '@/lib/displaySlides'

/** The display's slides as set in the admin: which ones, how many of each, and their order. */
export const useDisplaySlides = createLiveSetting<DisplaySlide[]>({
  storageKey: 'judi.display.slides.v1',
  fallback: DEFAULT_SLIDES,
  normalize: normalizeSlides,
  load: () => import('@/lib/firebase/displaySlides').then(module => module.subscribeDisplaySlides),
})
