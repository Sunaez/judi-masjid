// The slides that take turns on the display. Admins choose which are on, how many of each and their
// order; the list lives in Firestore at settings/slides.

/** Every kind of slide, in its usual order, as the admin names and explains it. */
export const SLIDE_KINDS = {
  welcome: { name: 'Welcome', note: "Greeting and Jumu'ah time" },
  'eid-prayer': { name: 'Eid prayer', note: 'Only from the day before Eid until the prayer' },
  'prayer-table': { name: 'Coming prayers', note: 'Until the last prayer of the day' },
  taraweh: { name: 'Taraweh time', note: 'Only in Ramadan, until Taraweh starts' },
  message: { name: 'Messages', note: 'The next message each time' },
  'date-time-weather': { name: 'Date, time and weather', note: 'Only when the weather is known' },
  'weather-message': { name: 'Weather message', note: 'Only when a message fits the weather' },
  donation: { name: 'Donation goal', note: '' },
  feedback: { name: 'Feedback', note: 'Asks for ideas on the website' },
} as const

export type SlideKey = keyof typeof SLIDE_KINDS

export interface DisplaySlide {
  key: SlideKey
  enabled: boolean
}

export const SLIDE_KEYS = Object.keys(SLIDE_KINDS) as SlideKey[]
export const DEFAULT_SLIDES: DisplaySlide[] = SLIDE_KEYS.map(key => ({ key, enabled: true }))
export const MAX_SLIDES = 30

const isSlideKey = (key: unknown): key is SlideKey => (SLIDE_KEYS as unknown[]).includes(key)

/** Firestore data → slides. A kind missing from the list, such as one added to the app later, goes at the end. */
export function normalizeSlides(data: unknown): DisplaySlide[] {
  const list = Array.isArray(data) ? data : (data as { slides?: unknown } | null)?.slides
  if (!Array.isArray(list)) return DEFAULT_SLIDES
  const slides = list.slice(0, MAX_SLIDES).flatMap((item): DisplaySlide[] =>
    isSlideKey(item?.key) ? [{ key: item.key, enabled: item.enabled !== false }] : [])
  return [...slides, ...DEFAULT_SLIDES.filter(({ key }) => !slides.some(slide => slide.key === key))]
}

export function validateSlides(slides: DisplaySlide[]): string | null {
  if (!slides.some(({ enabled }) => enabled)) return 'Keep at least one slide on.'
  if (slides.length > MAX_SLIDES) return `The display can have up to ${MAX_SLIDES} slides.`
  return null
}
