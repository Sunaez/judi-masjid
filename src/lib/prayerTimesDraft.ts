// Unsaved prayer times, kept in this browser by the editor.
import type { TimeKey } from '@/lib/timetableGrid'

export const DRAFT_KEY = 'prayer-times-draft'

/** By date (DD/MM/YYYY): the new value, and the saved value it replaces. */
export type Edits = Record<string, Partial<Record<TimeKey, { value: string; base: string }>>>

export function readDraft(): Edits {
  try {
    const draft: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}')
    return draft && typeof draft === 'object' && !Array.isArray(draft) ? (draft as Edits) : {}
  } catch {
    return {}
  }
}
