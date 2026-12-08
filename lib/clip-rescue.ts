import type { BoundaryReview } from './clip-boundaries';
import type { TimedWord } from './clips';

type Rescuable = { start_seconds: number; end_seconds: number; thumbnail_seconds: number; viral_score: number };

const terminal = /[.!?]["')\]]*$/;
const MIN_MS = 15_000;
const MAX_MS = 75_000;
const REACH_MS = 15_000;

/** True when a cut placed right before words[i] does not split a spoken line. */
function startsLine(words: TimedWord[], i: number): boolean {
  return i === 0 || terminal.test(words[i - 1].text.trim()) || words[i].start - words[i - 1].end >= 600;
}
function endsLine(words: TimedWord[], i: number): boolean {
  return i === words.length - 1 || terminal.test(words[i].text.trim()) || words[i + 1].start - words[i].end >= 600;
}

/** Moves each edge of an awkward cut to the nearest break in speech: outward first (keeps setup and payoff), then inward. */
function repair<T extends Rescuable>(clip: T, words: TimedWord[], vodMs: number): T | null {
  let start = clip.start_seconds * 1000;
  let end = clip.end_seconds * 1000;
  const first = words.findIndex(w => w.end > start && w.start < end);
  const last = words.findLastIndex(w => w.end > start && w.start < end);
  if (first >= 0) {
    let from = -1;
    for (let i = first; i >= 0 && words[i].start >= start - REACH_MS; i--) if (startsLine(words, i)) { from = i; break; }
    if (from < 0) from = words.findIndex((w, i) => i > first && w.start <= start + 8000 && startsLine(words, i));
    // With no break anywhere near, start on the whole word.
    start = Math.max(0, words[from < 0 ? first : from].start - 250, from > 0 ? words[from - 1].end : 0);

    let to = -1;
    for (let i = last; i < words.length && words[i].end <= end + REACH_MS; i++) if (endsLine(words, i)) { to = i; break; }
    if (to < 0) to = words.findLastIndex((w, i) => i < last && w.end >= start + MIN_MS && endsLine(words, i));
    const tail = words[to < 0 ? last : to];
    const next = words[(to < 0 ? last : to) + 1];
    end = Math.max(tail.end, Math.min(tail.end + 300, next ? next.start : vodMs));
  }
  if (end - start < MIN_MS) end = start + MIN_MS;
  end = Math.min(end, vodMs);
  if (end - start < MIN_MS || end - start > MAX_MS) return null;
  const start_seconds = Math.round(start) / 1000;
  const end_seconds = Math.round(end) / 1000;
  const thumbnail_seconds = clip.thumbnail_seconds >= start_seconds && clip.thumbnail_seconds < end_seconds
    ? clip.thumbnail_seconds : Math.round(start + end) / 2000;
  return { ...clip, start_seconds, end_seconds, thumbnail_seconds };
}

/**
 * The clips to hand to the person: the clean cuts plus every awkward one with its cut moved.
 * Only a clip with no real window in the video (or one that cannot fit 15-75s) is left out.
 */
export function deliverableClips<T extends Rescuable>(
  review: BoundaryReview<T>, words: readonly TimedWord[], vodSeconds: number,
): T[] {
  if (!review.flagged.length || !words.length) return review.ready;
  const ordered = [...words].sort((a, b) => a.start - b.start);
  const rescued = review.flagged
    .filter(item => !item.flags.includes('invalid_window'))
    .map(item => repair(item.clip, ordered, vodSeconds * 1000))
    .filter((clip): clip is T => clip !== null);
  // A moved cut must not turn into a second copy of a moment already being delivered.
  const kept = [...review.ready];
  for (const clip of rescued) {
    const overlaps = kept.some(other => Math.min(other.end_seconds, clip.end_seconds) - Math.max(other.start_seconds, clip.start_seconds)
      > 0.5 * (clip.end_seconds - clip.start_seconds));
    if (!overlaps) kept.push(clip);
  }
  return kept.sort((a, b) => b.viral_score - a.viral_score);
}
