import { DEFAULT_SLIDES, MAX_SLIDES, normalizeSlides, validateSlides } from '../displaySlides'

it('shows the usual slides until an admin changes them', () => {
  expect(normalizeSlides(undefined)).toBe(DEFAULT_SLIDES)
  expect(normalizeSlides({ slides: 'broken' })).toBe(DEFAULT_SLIDES)
})

it('keeps the order, the copies and what is off, and puts kinds it has not seen at the end', () => {
  const slides = normalizeSlides({ slides: [{ key: 'message' }, { key: 'feedback', enabled: false }, { key: 'gone' }, null, { key: 'message', enabled: true }] })
  expect(slides.slice(0, 3)).toEqual([{ key: 'message', enabled: true }, { key: 'feedback', enabled: false }, { key: 'message', enabled: true }])
  expect(slides).toHaveLength(DEFAULT_SLIDES.length + 1)
  expect(slides.at(-1)).toEqual({ key: 'donation', enabled: true })
  expect(normalizeSlides(slides)).toEqual(slides)
})

it('keeps one slide on, and the list a sensible length', () => {
  expect(validateSlides(DEFAULT_SLIDES)).toBeNull()
  expect(validateSlides(DEFAULT_SLIDES.map(slide => ({ ...slide, enabled: false })))).toMatch(/at least one/)
  expect(validateSlides(Array.from({ length: MAX_SLIDES + 1 }, () => DEFAULT_SLIDES[0]))).toMatch(/up to/)
})
