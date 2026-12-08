import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewClipBatch } from '../lib/clip-boundaries.ts';
import { deliverableClips } from '../lib/clip-rescue.ts';

const word = (text, start, end = start + 0.3) => ({ text, start: start * 1000, end: end * 1000 });
const clip = (start_seconds, end_seconds, viral_score = 50) => ({ start_seconds, end_seconds,
  thumbnail_seconds: start_seconds + 1, viral_score, title: 'A moment', reason: 'A reaction.' });
const run = (clips, words) => deliverableClips(reviewClipBatch(clips, words, 1000), words, 1000);
// One word every half second from 90s to 150s; sentences end at 99.5s and 134.5s.
const words = Array.from({ length: 120 }, (_, i) => { const at = 90 + i * 0.5; return word(at === 99.5 || at === 134.5 ? 'done.' : 'and', at, at + 0.4); });

test('a clip that starts and ends mid-sentence is moved to the sentence breaks and kept', () => {
  const [out] = run([clip(104, 130)], words);
  assert.ok(out.start_seconds >= 99.9 && out.start_seconds <= 100, String(out.start_seconds));
  assert.ok(out.end_seconds >= 134.9 && out.end_seconds <= 135, String(out.end_seconds));
});

test('speech with no breaks at all still keeps the clip, on whole words', () => {
  const run_on = Array.from({ length: 200 }, (_, i) => word('and', 90 + i * 0.5, 90.4 + i * 0.5));
  const [out] = run([clip(120.2, 150.2)], run_on);
  assert.ok(out && out.end_seconds - out.start_seconds >= 15 && out.end_seconds - out.start_seconds <= 75);
});

test('a window outside the video is still left out, and results stay in score order', () => {
  const out = run([clip(2000, 2030, 90), clip(104, 130, 40)], words);
  assert.deepEqual(out.map(c => c.viral_score), [40]);
});
