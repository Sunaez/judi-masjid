import { gsap } from 'gsap';
import type { AnimationConfig } from './types';

const LONGEST_MS = 18_000;
const LONGEST_SPLIT_TEXT = 1000;
const DEFAULT: AnimationConfig = { enabled: true, animation: 'fade', duration: 300 };

/** Wrap each word (Arabic) or letter (English) in a span, and return the spans to animate. */
function split(element: HTMLElement, text: string, isArabic: boolean): HTMLElement[] {
  const targets: HTMLElement[] = [];
  const wrap = (content: string, display: 'inline' | 'inline-block') => {
    const span = document.createElement('span');
    span.textContent = content;
    span.style.display = display;
    return span;
  };
  element.textContent = '';
  // A Qur'anic pause mark stands after a space but belongs to the word before it.
  for (const part of text.split(/(\s+(?!\p{M}))/u)) {
    // Spaces and line breaks stay as text, so words don't run together.
    if (!part.trim()) {
      element.appendChild(document.createTextNode(part));
    } else if (isArabic) {
      // Arabic letters join up, so a word is never taken apart. It isn't made a box either: that
      // changes the font's spacing, and moves marks onto the next word.
      targets.push(element.appendChild(wrap(part, 'inline')));
    } else {
      // The word is one box, or a line could break in the middle of it.
      const word = element.appendChild(wrap('', 'inline-block'));
      for (const letter of Array.from(part)) targets.push(word.appendChild(wrap(letter, 'inline-block')));
    }
  }
  return targets;
}

/** Play a message's animation on one of its texts. Run it inside a gsap.context to clean up. */
export function animateText(element: HTMLElement, text: string, config: AnimationConfig | undefined, isArabic: boolean, delay: number) {
  const { animation, duration } = config?.enabled ? config : DEFAULT;
  const seconds = Math.min(duration, LONGEST_MS) / 1000;

  if (animation === 'word-appear' && text.length <= LONGEST_SPLIT_TEXT) {
    const targets = split(element, text, isArabic);
    if (targets.length === 0) return;
    // The duration is for the whole text: each part takes a fifth of it, and they overlap.
    const each = targets.length === 1 ? seconds : seconds * 0.2;
    const stagger = targets.length === 1 ? 0 : (seconds - each) / (targets.length - 1);
    // Only boxes can move, so Arabic words fade in where they stand.
    const [start, end] = isArabic ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, y: 20 }, { opacity: 1, y: 0 }];
    gsap.fromTo(targets, start, { ...end, ease: 'power3.out', duration: each, stagger, delay });
    return;
  }

  const from: gsap.TweenVars = { opacity: 0 };
  const to: gsap.TweenVars = { opacity: 1, duration: seconds, ease: 'power3.out', delay };
  if (animation === 'slide') { from.x = isArabic ? 50 : -50; to.x = 0; }
  if (animation === 'bounce') { from.scale = 0.3; to.scale = 1; to.ease = 'bounce.out'; }
  if (animation === 'zoom') { from.scale = 0.5; to.scale = 1; }
  gsap.fromTo(element, from, to);
}
