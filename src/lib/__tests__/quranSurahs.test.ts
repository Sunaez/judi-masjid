import { formatVerseReference, getSurahName, tidyVerseText } from '../quranSurahs'

describe('verse of the day helpers', () => {
  it('names the surah in the reference', () => {
    expect(getSurahName('29')).toBe('Al-’Ankabut')
    expect(formatVerseReference('29', 69, '')).toBe('Al-’Ankabut 29:69')
    expect(formatVerseReference('29', 69, 69)).toBe('Al-’Ankabut 29:69')
    expect(formatVerseReference('2', 255, 257)).toBe('Al-Baqarah 2:255-257')
  })

  it('falls back to the bare reference for an unknown surah', () => {
    expect(formatVerseReference('999', 1, '')).toBe('999:1')
  })

  it('collapses a doubled full stop but keeps an ellipsis', () => {
    expect(tidyVerseText('those who do good..')).toBe('those who do good.')
    expect(tidyVerseText('would you deny?.')).toBe('would you deny?')
    expect(tidyVerseText('and then...')).toBe('and then...')
    expect(tidyVerseText('patient,, and grateful!!')).toBe('patient, and grateful!')
  })
})
