import { evaluateNexy, coachReading, recoveredWords, readingMetrics } from '../core/nexy';
import { guideLive, reduceRecognition, type LiveState } from '../core/recognition';
import { normalize } from '../core/text';
import { CONFIG } from '../core/config';
import type { RecognitionEvent } from '../core/contracts';

const line = 'A little paper boat floated down the stream.';
const phrases = [
  { start: 0, end: 1, text: 'A' },
  { start: 1, end: 4, text: 'little paper boat' },
  { start: 4, end: 8, text: 'floated down the stream.' },
];
function read(text: string, spoken = text, options: Partial<Parameters<typeof evaluateNexy>[0]> = {}) {
  return evaluateNexy({
    text,
    words: spoken
      .split(/\s+/)
      .filter(Boolean)
      .map((word, i) => ({
        text: word,
        startMs: i * 750,
        endMs: (i + 1) * 750,
      })),
    source: 'child',
    mode: 'full',
    quality: 'reliable',
    revision: 'example',
    model: 'test',
    acoustic: true,
    pauses: [],
    ...options,
  });
}
test('one printed position per expanded word, with original offsets', () => {
  const s = 'I can’t see 21 birds.';
  const r = read(s, 'I can not see twenty one birds');
  expect(r.counts).toMatchObject({ total: 5, matched: 5, reached: 5 });
  expect(r.spans.map((t) => s.slice(t.start, t.end))).toEqual(['I', 'can’t', 'see', '21', 'birds']);
  expect(read('Mr Roy smiles', 'mister Roy smiles', { spokenForms: { mr: ['mister'] } }).counts.matched).toBe(
    3,
  );
});
test('paper boat: 7 of 8, same-version full recovery, no echo credit', () => {
  const original = read(line, line.replace('paper ', ''));
  expect(original.counts).toMatchObject({ total: 8, matched: 7, reached: 8, unresolved: 0 });
  expect(coachReading(original, phrases, 7)).toMatchObject({ action: 'echo', phrase: 'little paper boat' });
  expect(coachReading(original, phrases, 7, ['skip', 'skip'])?.action).toBe('together');
  expect(recoveredWords(original, read(line))).toEqual([2]);
  expect(recoveredWords(original, read(line, line, { mode: 'drill' }))).toEqual([]);
  expect(recoveredWords(original, read(line, line, { model: 'new' }))).toEqual([]);
  expect(read(line).wcpm.value).toBeNull();
  expect(coachReading(read(line), phrases, 6)?.action).toBe('finish');
});
test('uncertainty is local, near sound and unsupported leading or trailing omissions are neutral', () => {
  const r = read(line, line, {
    words: line.split(' ').map((text, i) => ({ text, confidence: i === 2 ? 0.1 : 0.99 })),
  });
  expect(r.counts.unresolved).toBe(1);
  const tail = read('A small bird flies', '', {
    words: [{ text: 'A' }, { text: 'small' }, { text: 'bird', confidence: 0.2 }],
  });
  expect(tail.positions).toEqual(['matched', 'matched', 'unresolved', 'unread']);
  expect(tail.match.value).toBeNull();
  expect(r.match.value).toBeNull();
  expect(r.wcpm.value).toBeNull();
  expect(coachReading(r, phrases, 7)?.id).toBe('uncertain');
  expect(read('the cat sleeps', 'the cot sleeps').positions[1]).toBe('unresolved');
  expect(read(line, 'little paper boat').positions[0]).toBe('unresolved');
  const stop = read('one two three four five six seven eight nine ten', 'one two three four five six');
  expect(stop.progress.value).toBe(60);
  expect(stop.positions.slice(6)).toEqual(Array(4).fill('unread'));
  expect(coachReading(stop, [], 8)?.action).toBe('continue');
});
test('rhyme, correction, repetition, and a skipped line with two-sided anchors', () => {
  expect(read('Row row row your boat').counts.matched).toBe(5);
  expect(read('red green blue', 'red red green blue').repetitions).toBe(1);
  const retry = read('the red bird', 'the blue sorry red bird');
  expect(retry.corrections).toBe(1);
  expect(coachReading(retry, [], 7)?.id).toBe('correction');
  expect(
    read('Here we go.\nDown the hill.\nBack home again.', 'Here we go back home again').positions.slice(3, 6),
  ).toEqual(Array(3).fill('skipped'));
});
test('timing requires an eligible sample, acoustic bounds, and excludes pauses', () => {
  const s = Array.from({ length: 40 }, (_, i) => 'word' + i).join(' ');
  expect(read(s).wcpm.value).toBe(80);
  expect(read(s, s, { acoustic: false }).wcpm.reason).toBe('missing-timing');
  expect(read(s, s, { mode: 'drill' }).wcpm.reason).toBe('practice');
  expect(read(s, s, { pauses: [{ startMs: 10000, endMs: 16000 }] }).wcpm.value).toBe(100);
  expect(
    readingMetrics(
      [read(s).counts, read(s, s, { pauses: [{ startMs: 12000, endMs: 22000 }] }).counts],
      'test',
    ).wcpm.value,
  ).toBe(96);
});
test.each([
  { source: 'sound' },
  { source: 'tap' },
  { source: 'narration' },
  { quality: 'poor' },
  { quality: 'interrupted' },
  { words: [] },
] as const)('abstain on %p', (options) => {
  const result = read(line, line, {
    ...options,
    words: 'words' in options ? [] : line.split(' ').map((text) => ({ text })),
  });
  expect(result.counts.reached).toBe(0);
  expect(result.match.value).toBeNull();
  expect(result.wcpm.value).toBeNull();
});
test('a revised partial replaces previous words, only a second distinct update commits', () => {
  const first: RecognitionEvent = {
    sessionId: 's',
    segmentId: 'x',
    segmentOrder: 0,
    revision: 1,
    arrivalMs: 1,
    final: false,
    words: [{ text: 'a' }],
  };
  const second = { ...first, revision: 2, words: [{ text: 'a' }, { text: 'little' }] };
  const state = reduceRecognition(reduceRecognition({ sessionId: 's', segments: [] }, first), second);
  expect(state.segments).toEqual([second]);
  expect(reduceRecognition(state, first)).toBe(state);
  const initial: LiveState = {
    sessionId: 's',
    segmentId: null,
    segmentOrder: 0,
    committed: 0,
    tentative: 0,
    stable: 0,
    lastRevision: 0,
  };
  const ref = normalize(line, CONFIG);
  const tentative = guideLive(initial, ref, second, CONFIG);
  expect(guideLive(tentative, ref, second, CONFIG).committed).toBe(0);
  expect(guideLive(tentative, ref, { ...second, revision: 3 }, CONFIG).committed).toBe(2);
});
