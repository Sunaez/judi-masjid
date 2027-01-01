import { isConditional } from '@/lib/messageRules';
import type { ConditionData } from './types';

/** What the message slot has shown so far, as message ids. */
export interface Turns {
  /** Conditional messages shown in this round. */
  round: string[];
  /** Normal messages shown in this pass through their order. */
  pass: string[];
  /** The normal message shown last. */
  lastNormal: string;
}

export const NO_TURNS: Turns = { round: [], pass: [], lastNormal: '' };

/**
 * The message for the next turn, out of `choices`, which are all due. Whether it is an
 * announcement, a verse or a hadith makes no difference.
 * - No conditional message due: the normal ones go one after the other, then start again.
 * - Nothing due: no choice, and the conditional ones start a new round when they are due again.
 * - Otherwise: every conditional one once, then one normal one at random, then the same again.
 */
export function pickMessage<T extends { id: string; conditions: ConditionData[] }>(choices: T[], turns: Turns): { choice: T | undefined; turns: Turns } {
  if (choices.length === 0) return { choice: undefined, turns: { ...turns, round: [] } };

  const conditional = choices.filter(isConditional);
  const normal = choices.filter(choice => !isConditional(choice));

  if (conditional.length === 0) {
    const next = normal.find(({ id }) => !turns.pass.includes(id));
    const choice = next ?? normal[0];
    return { choice, turns: { round: [], pass: next ? [...turns.pass, choice.id] : [choice.id], lastNormal: choice.id } };
  }

  const next = conditional.find(({ id }) => !turns.round.includes(id));
  if (next) return { choice: next, turns: { ...turns, round: [...turns.round, next.id] } };
  if (normal.length === 0) return { choice: conditional[0], turns: { ...turns, round: [conditional[0].id] } };

  // Not the same one twice in a row, unless it is the only one.
  const others = normal.filter(({ id }) => id !== turns.lastNormal);
  const pool = others.length > 0 ? others : normal;
  const choice = pool[Math.floor(Math.random() * pool.length)];
  return { choice, turns: { ...turns, round: [], lastNormal: choice.id } };
}
