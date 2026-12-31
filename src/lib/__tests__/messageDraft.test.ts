import type { SavedMessage } from '../firebase/messages'
import { checkDraft, draftFrom, keepDraftFor, newDraft, newRule, readDraftFor, toMessage } from '../messageDraft'

jest.mock('@/lib/firebase', () => ({ db: {} }))
const today = '2027-01-29'

const old: SavedMessage = {
  id: 'a', sourceType: 'quran', quran: { surah: '2', startAyah: 255, endAyah: '', arabicText: 'ar', englishText: 'en' },
  conditions: [{ type: 'prayer', entries: [{ name: 'Fajr', when: 'after', duration: 5 }, { name: 'Isha', when: 'after', duration: 5 }] }],
  animations: { quranArabic: { enabled: true, animation: 'word-appear', duration: 2000 } },
}

it('opens and saves an old message without changing what it does', () => {
  const saved = toMessage(draftFrom(old))
  expect(saved).toEqual({
    sourceType: 'quran', quran: old.quran, conditions: old.conditions, enabled: true,
    animations: { quranArabic: old.animations!.quranArabic, quranEnglish: { enabled: true, animation: 'fade', duration: 300 } },
  })
  // Firestore refuses undefined values.
  expect(Object.values(saved)).not.toContain(undefined)
})

it('treats the old "normal" rule as no rule', () => {
  expect(toMessage(draftFrom({ ...old, conditions: [{ type: 'normal' }] })).conditions).toEqual([])
})

it('saves only the chosen kind, but keeps what was typed for the others', () => {
  const draft = { ...draftFrom(old), kind: 'other' as const, other: { arabic: '', english: ' Iftar at 6 ' } }
  expect(toMessage(draft)).toMatchObject({ sourceType: 'other', other: { englishText: 'Iftar at 6' } })
  expect(toMessage(draft)).not.toHaveProperty('quran')
  expect(draft.quran.english).toBe('en')
})

it('stops a message that has no text or could never show', () => {
  expect(checkDraft(newDraft(), today)).toEqual(['Write the announcement.'])
  const written = { ...newDraft(), other: { arabic: '', english: 'Hello' } }
  expect(checkDraft(written, today)).toEqual([])
  expect(checkDraft({ ...written, rules: [newRule('day'), newRule('time'), newRule('prayer'), newRule('weather')] }, today)).toHaveLength(4)
  expect(checkDraft({ ...written, startDate: '2027-02-10', endDate: '2027-02-01' }, today)).toEqual(['The last day is before the first day.'])
  expect(checkDraft({ ...written, endDate: '2027-01-28' }, today)).toEqual(['The last day has already passed.'])
  expect(checkDraft({ ...written, endDate: '2027-01-28', enabled: false }, today)).toEqual([])
})

it('checks verses against the surah', () => {
  const quran = (surah: string, from: string, to = '') => checkDraft({ ...newDraft(), kind: 'quran', quran: { surah, from, to, arabic: 'x', english: '' } }, today)
  expect(quran('', '')).toEqual(['Choose a surah.'])
  expect(quran('1', '8')).toEqual(['This surah has ayahs 1 to 7.'])
  expect(quran('1', '5', '2')).toEqual(['The last ayah is before the first.'])
  expect(quran('1', '5', '7')).toEqual([])
})

it('keeps unsaved work apart for each message', () => {
  const draft = { ...newDraft(), endDate: '2027-02-01' }
  keepDraftFor('new', draft)
  expect(readDraftFor('new')).toEqual(draft)
  expect(readDraftFor('a')).toBeNull()
  keepDraftFor('new', null)
  expect(readDraftFor('new')).toBeNull()
})
