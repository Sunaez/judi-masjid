// The message form's own copy of a message: every box is text, and switching between kinds or
// rules keeps what was typed. `toMessage` turns it into what is saved and previewed.
import type { AnimationType, ConditionData, MessageData, PrayerEntry, SourceType, TimeEntry } from '@/app/display/Components/Rotator/types'
import type { SavedMessage } from '@/lib/firebase/messages'
import { groupPrayers, isMessageActive } from '@/lib/messageRules'
import { SURAH_LIST } from '@/lib/quranSurahs'

export type DraftRule =
  | { type: 'day'; days: string[] }
  | { type: 'time'; times: TimeEntry[] }
  | { type: 'prayer'; groups: { when: PrayerEntry['when']; duration: string; names: string[] }[] }
  | { type: 'weather'; names: string[] }

interface Texts { arabic: string; english: string }
export interface Look { animation: AnimationType; duration: number }

export interface MessageDraft {
  kind: SourceType
  quran: Texts & { surah: string; from: string; to: string }
  hadith: Texts & { author: string; number: string; grade: string }
  other: Texts
  rules: DraftRule[]
  startDate: string
  endDate: string
  enabled: boolean
  look: { arabic: Look; english: Look }
}

const DEFAULT_LOOK: Look = { animation: 'fade', duration: 300 }
export const LONGEST_PRAYER_MINUTES = 240

export const newDraft = (): MessageDraft => ({
  kind: 'other',
  quran: { surah: '', from: '', to: '', arabic: '', english: '' },
  hadith: { author: '', number: '', grade: '', arabic: '', english: '' },
  other: { arabic: '', english: '' },
  rules: [],
  startDate: '',
  endDate: '',
  enabled: true,
  look: { arabic: DEFAULT_LOOK, english: DEFAULT_LOOK },
})

export const newRule = (type: DraftRule['type']): DraftRule => {
  switch (type) {
    case 'day': return { type, days: [] }
    case 'time': return { type, times: [{ from: '', to: '' }] }
    case 'prayer': return { type, groups: [{ when: 'after', duration: '10', names: [] }] }
    case 'weather': return { type, names: [] }
  }
}

function toRule(condition: ConditionData): DraftRule[] {
  switch (condition.type) {
    case 'day': return [{ type: 'day', days: condition.entries }]
    case 'time': return [{ type: 'time', times: condition.entries }]
    case 'prayer': return [{ type: 'prayer', groups: groupPrayers(condition.entries).map(group => ({ ...group, duration: String(group.duration) })) }]
    case 'weather': return [{ type: 'weather', names: condition.entries.map(entry => entry.weather) }]
    default: return []
  }
}

export function draftFrom(message: SavedMessage): MessageDraft {
  const { sourceType, quran, hadith, other, animations } = message
  const text = (value: unknown) => (value === undefined || value === null ? '' : String(value))
  const texts = (content?: { arabicText?: string; englishText?: string }) => ({ arabic: text(content?.arabicText), english: text(content?.englishText) })
  const look = (language: 'Arabic' | 'English'): Look => {
    const saved = animations?.[`${sourceType}${language}`]
    return saved?.enabled ? { animation: saved.animation, duration: saved.duration } : DEFAULT_LOOK
  }
  return {
    kind: sourceType,
    quran: { ...texts(quran), surah: text(quran?.surah), from: text(quran?.startAyah), to: quran?.endAyah === quran?.startAyah ? '' : text(quran?.endAyah) },
    hadith: { ...texts(hadith), author: text(hadith?.author).trim(), number: text(hadith?.number), grade: text(hadith?.authenticity).trim() },
    other: texts(other),
    rules: message.conditions.flatMap(toRule),
    startDate: message.startDate ?? '',
    endDate: message.endDate ?? '',
    enabled: message.enabled !== false,
    look: { arabic: look('Arabic'), english: look('English') },
  }
}

const toNumber = (value: string): number | '' => (value.trim() === '' || !Number.isFinite(Number(value)) ? '' : Number(value))

function toCondition(rule: DraftRule): ConditionData {
  switch (rule.type) {
    case 'day': return { type: 'day', entries: rule.days }
    case 'time': return { type: 'time', entries: rule.times.filter(({ from, to }) => from && to) }
    case 'prayer': return { type: 'prayer', entries: rule.groups.flatMap(({ when, duration, names }) => names.map(name => ({ when, name, duration: Number(duration) }))) }
    case 'weather': return { type: 'weather', entries: rule.names.map(weather => ({ weather })) }
  }
}

export function toMessage(draft: MessageDraft): MessageData & { conditions: ConditionData[] } {
  const { kind, quran, hadith, other, look } = draft
  const texts = ({ arabic, english }: Texts) => ({ arabicText: arabic.trim(), englishText: english.trim() })
  return {
    sourceType: kind,
    ...(kind === 'quran' && { quran: { ...texts(quran), surah: quran.surah, startAyah: toNumber(quran.from), endAyah: toNumber(quran.to) } }),
    ...(kind === 'hadith' && { hadith: { ...texts(hadith), author: hadith.author.trim(), number: toNumber(hadith.number), authenticity: hadith.grade.trim() } }),
    ...(kind === 'other' && { other: texts(other) }),
    conditions: draft.rules.map(toCondition),
    enabled: draft.enabled,
    ...(draft.startDate && { startDate: draft.startDate }),
    ...(draft.endDate && { endDate: draft.endDate }),
    animations: { [`${kind}Arabic`]: { enabled: true, ...look.arabic }, [`${kind}English`]: { enabled: true, ...look.english } },
  }
}

/** What is wrong with a chosen verse range, if anything. */
export function checkVerses({ surah, from, to }: MessageDraft['quran']): string | null {
  if (!surah) return 'Choose a surah.'
  const total = SURAH_LIST.find(({ no }) => no === surah)?.totalAyahs ?? 0
  const [first, last] = [Number(from), Number(to || from)]
  if (!from) return 'Enter the ayah.'
  if (![first, last].every(ayah => Number.isInteger(ayah) && ayah >= 1 && ayah <= total)) return `This surah has ayahs 1 to ${total}.`
  if (last < first) return 'The last ayah is before the first.'
  return null
}

/** What stops this message from being saved, in the order of the form. */
export function checkDraft(draft: MessageDraft, today: string): string[] {
  const problems: string[] = []
  const { arabic, english } = draft[draft.kind]
  if (draft.kind === 'quran') {
    const problem = checkVerses(draft.quran)
    if (problem) problems.push(problem)
  }
  if (!arabic.trim() && !english.trim()) problems.push(draft.kind === 'other' ? 'Write the announcement.' : 'Add the text in Arabic or English.')
  if (draft.kind === 'hadith' && draft.hadith.number.trim() && toNumber(draft.hadith.number) === '') problems.push('The hadith number has to be a number.')
  for (const rule of draft.rules) {
    if (rule.type === 'day' && rule.days.length === 0) problems.push('Choose at least one day.')
    if (rule.type === 'weather' && rule.names.length === 0) problems.push('Choose at least one kind of weather.')
    if (rule.type === 'time' && (rule.times.length === 0 || rule.times.some(({ from, to }) => !from || !to))) problems.push('Fill in both times.')
    if (rule.type === 'prayer') {
      if (rule.groups.length === 0 || rule.groups.some(({ names }) => names.length === 0)) problems.push('Choose at least one prayer.')
      if (rule.groups.some(({ duration }) => !(Number.isInteger(Number(duration)) && Number(duration) >= 1 && Number(duration) <= LONGEST_PRAYER_MINUTES))) {
        problems.push(`The minutes around a prayer must be from 1 to ${LONGEST_PRAYER_MINUTES}.`)
      }
    }
  }
  if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) problems.push('The last day is before the first day.')
  else if (draft.enabled && draft.endDate && !isMessageActive({ endDate: draft.endDate }, today)) problems.push('The last day has already passed.')
  return problems
}

// ---------- Kept in this browser until saved ----------

const STORE_KEY = 'message-drafts'
const readStore = (): Record<string, MessageDraft> => {
  try {
    const store: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}')
    return store && typeof store === 'object' && !Array.isArray(store) ? (store as Record<string, MessageDraft>) : {}
  } catch {
    return {}
  }
}

export const readDraftFor = (key: string): MessageDraft | null => {
  const saved = readStore()[key]
  return saved ? { ...newDraft(), ...saved } : null
}

/** Keep unsaved work, or forget it with null. */
export function keepDraftFor(key: string, draft: MessageDraft | null) {
  const store = readStore()
  if (draft) store[key] = draft
  else delete store[key]
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store))
  } catch {
    // Private windows can refuse storage; the form still works.
  }
}
