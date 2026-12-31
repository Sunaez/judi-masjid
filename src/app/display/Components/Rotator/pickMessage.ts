import type { SourceType } from './types';

/** What the message slot has shown so far. */
export interface Turns {
  wasAnnouncement: boolean;
  /** Announcements shown, the latest last. */
  announced: string[];
}

export const NO_TURNS: Turns = { wasAnnouncement: false, announced: [] };

/**
 * The message for the next turn. Announcements get every other turn, so they aren't lost among the
 * verses and hadith, and go in order of which was shown longest ago. The rest are picked at random.
 * With only one of the two sorts to show, it gets every turn.
 */
export function pickMessage<T extends { id: string; sourceType: SourceType }>(choices: T[], turns: Turns): { choice: T; turns: Turns } {
  const announcements = choices.filter(({ sourceType }) => sourceType === 'other');
  const others = choices.filter(({ sourceType }) => sourceType !== 'other');
  if (announcements.length > 0 && (!turns.wasAnnouncement || others.length === 0)) {
    // -1, for never shown, comes first.
    const lastShown = ({ id }: T) => turns.announced.indexOf(id);
    const choice = announcements.reduce((oldest, next) => (lastShown(next) < lastShown(oldest) ? next : oldest));
    return { choice, turns: { wasAnnouncement: true, announced: [...turns.announced.filter(id => id !== choice.id && announcements.some(item => item.id === id)), choice.id] } };
  }
  return { choice: others[Math.floor(Math.random() * others.length)], turns: { ...turns, wasAnnouncement: false } };
}
