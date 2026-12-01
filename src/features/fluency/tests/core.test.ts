import {createHash} from 'node:crypto';
import { CONFIG, metric } from '../core/config';
import { normalize, paginate } from '../core/text';
import { align } from '../core/alignment';
import { assessReading, aggregatePages, paceScore, type ReadingInput } from '../core/assessment';
import { assessTalk } from '../core/talk';
import { TOPIC_DRAFTS } from '../core/topics';
import { feedback, compare, paceAdvice, type ComparisonIdentity } from '../core/feedback';
import { guideLive, reduceRecognition, type LiveState } from '../core/recognition';
import { analyzeTiming } from '../core/timing';
import type { RecognitionEvent } from '../core/contracts';

const text = 'The bright yellow bird flew over our garden and landed beside the little pond';
function input(reference = text, spoken = reference): ReadingInput {
  return { reference, words: spoken.split(/\s+/).filter(Boolean).map(t => ({ text: t })), grade: 'C3', mode: 'textbook',
    timing: { recording: { startMs: 0, endMs: 30000 }, reading: { startMs: 0, endMs: 30000 }, appPauses: [], speech: [{ startMs: 0, endMs: 25000 }], speechQuality: 'vad' },
    wordTiming: 'unavailable', inputQuality: 'usable' };
}
function event(revision: number, spoken = 'the bright'): RecognitionEvent {
  return { sessionId: 's', segmentId: 'a', segmentOrder: 0, revision, final: false, words: spoken.split(' ').map(text => ({ text })), arrivalMs: revision * 100 };
}

describe('golden reading evidence', () => {
  test('40 correct words in 30 elapsed seconds gives 100 accuracy, 80 WCPM and C3 pace 100', () => {
    const passage = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    const result = assessReading(input(passage), CONFIG);
    expect(result.metrics.accuracy.value).toBe(100); expect(result.metrics.wcpm.value).toBe(80); expect(result.metrics.pace.value).toBe(100);
    expect(result.metrics.fluency.value).toBeNull(); expect(result.metrics.pronunciation.reason).toBe('unvalidated');
  });
  test('interior omissions are errors; unread trailing words are neutral', () => {
    const result = assessReading(input('one two three four five', 'one three'), CONFIG);
    expect(result.counts).toMatchObject({ correct: 2, deletions: 1, attempted: 3, total: 5 });
    expect(result.metrics.completion.value).toBe(60); expect(result.metrics.accuracy.value).toBe(66.67);
    expect(result.observations.filter(o => o.label === 'Missed').map(o => o.index)).toEqual([1]);
    expect(result.eligibleForMastery).toBe(false);
  });
  test('uncertain matches never become confirmed correct', () => {
    const request = input('the bright bird'); request.words[1].confidence = 0.2;
    const result = assessReading(request, CONFIG);
    expect(result.counts).toMatchObject({ correct: 2, uncertain: 1 });
    expect(result.observations[1].label).toBe('Unclear');
  });
  test('phonetic-near helps placement but does not prove correctness', () => {
    const result = assessReading(input('the cat sleeps', 'the cot sleeps'), CONFIG);
    expect(result.counts).toMatchObject({ correct: 2, uncertain: 1 });
  });
  test('repeated phrase counts insertions once', () => {
    const result = assessReading(input('the bright bird flew', 'the bright the bright bird flew'), CONFIG);
    expect(result.counts).toMatchObject({ correct: 4, insertions: 2, repetitions: 2 });
  });
  test('explicit sorry correction cue counts one correction without removing insertion errors', () => {
    const result = assessReading(input('the red bird', 'the blue sorry red bird'), CONFIG);
    expect(result.counts).toMatchObject({ correct: 3, insertions: 2, selfCorrections: 1 });
  });
  test('raw conservative WER may exceed 100%', () => {
    const result = assessReading(input('cat dog', 'cat extra extra extra dog'), CONFIG);
    expect(result.metrics.wer.value).toBe(150);
  });
  test.each(['insufficient', 'tap'] as const)('%s produces no automatic scores or observations', state => {
    const request = input(); if (state === 'tap') request.mode = 'tap'; else request.inputQuality = state;
    const result = assessReading(request, CONFIG);
    expect(result.counts).toBeNull(); expect(result.observations).toEqual([]);
    expect(result.metrics.accuracy.value).toBeNull(); expect(result.metrics.fluency.value).toBeNull();
  });
  test('silence and unrelated speech supply no confident reading evidence', () => {
    for (const spoken of ['', 'kangaroo umbrella']) expect(assessReading(input('the bright bird', spoken), CONFIG).counts).toBeNull();
  });
  test('missing confidence is absent evidence rather than fabricated numeric confidence', () => {
    expect(assessReading(input('the bright bird'), CONFIG).counts?.correct).toBe(3);
  });
  test('invalid confidence is rejected', () => { const request = input(); request.words[0].confidence = NaN; expect(() => assessReading(request, CONFIG)).toThrow('confidence'); });
  test('global reference indices survive resumed page assessment', () => {
    const request = input('the bird'); request.globalOffset = 45;
    expect(assessReading(request, CONFIG).observations.map(o => o.index)).toEqual([45, 46]);
  });
  test.each([[35, 0], [70, 100], [90, 100], [225, 0]])('pace %i -> %i', (rate, expected) => expect(paceScore(rate, [70, 90])).toBe(expected));
});

describe('source mappings and bounded processing', () => {
  test('contractions and numbers expand without shifting source spans', () => {
    const source = "I can't read 21 words."; const tokens = normalize(source, CONFIG);
    expect(tokens.map(t => t.text)).toEqual(['i', 'can', 'not', 'read', 'twenty', 'one', 'words']);
    expect(tokens.slice(1, 3).map(t => source.slice(t.start, t.end))).toEqual(["can't", "can't"]);
    expect(tokens[4].sourceWord).toBe(tokens[5].sourceWord);
  });
  test('spelling variants and whitespace are deterministic', () => {
    expect(normalize('  COLOUR, centre! ', CONFIG).map(t => t.text)).toEqual(['color', 'center']);
    expect(assessReading(input('I cannot read 21', 'I can not read twenty one'), CONFIG).metrics.accuracy.value).toBe(100);
  });
  test('integer, decimal and grouped number spans remain intact', () => {
    const source = 'Read 1,234 and 3.5 and 007.';
    const tokens = normalize(source, CONFIG);
    expect(tokens.map(t => t.text)).toEqual(['read', 'one', 'thousand', 'two', 'hundred', 'thirty', 'four', 'and', 'three', 'point', 'five', 'and', 'zero', 'zero', 'seven']);
    expect(tokens.slice(1, 7).every(t => source.slice(t.start, t.end) === '1,234')).toBe(true);
  });
  test('abbreviations do not introduce sentence breaks', () => {
    const tokens = normalize('Dr. Rao reads. He smiles!', CONFIG);
    expect(tokens.map(t => t.boundary)).toEqual(['none', 'none', 'sentence', 'none', 'sentence']);
  });
  test('pagination preserves the complete original string and expansion groups', () => {
    const source = Array.from({ length: 7 }, () => "Dr. Rao can't read 21 words today. ").join('');
    const pages = paginate(source, 'LKG', CONFIG);
    expect(pages.map(p => p.text).join('')).toBe(source);
    const tokens = normalize(source, CONFIG);
    pages.slice(0, -1).forEach(p => expect(tokens[p.endToken - 1].sourceWord).not.toBe(tokens[p.endToken].sourceWord));
  });
  test('3,000-word alignment is bounded and deterministic', () => {
    const source = Array.from({ length: 3000 }, (_, i) => `word${i}`).join(' '); const tokens = normalize(source, CONFIG);
    const first = align(tokens, tokens.map(t => t.text), CONFIG);
    expect(first.attempted).toBe(3000); expect(first.bounded).toBe(false); expect(first.cells).toBeLessThan(600000);
    expect(align(tokens, tokens.map(t => t.text), CONFIG)).toEqual(first);
    expect(paginate(source, 'C5', CONFIG).map(p => p.text).join('')).toBe(source);
    expect(() => paginate(`${source} extra`, 'C5', CONFIG)).toThrow('3,000');
  });
  test('exceeding the alignment corridor fails closed', () => {
    const result = align(normalize('cat dog', CONFIG), Array(200).fill('cat'), CONFIG);
    expect(result.bounded).toBe(true); expect(result.operations).toEqual([]);
  });
  test('page aggregates use counts and durations and deduplicate resume revisions', () => {
    const first = assessReading(input('one two three four five', 'one two three'), CONFIG).counts!;
    const second = assessReading(input('six seven', 'six'), CONFIG).counts!;
    const pages = [{ id: 'one', revision: 1, counts: first, readingMs: 30000 }, { id: 'two', revision: 1, counts: second, readingMs: 10000 }];
    const sum = aggregatePages([...pages, pages[0]]);
    expect(sum.counts.correct).toBe(4); expect(sum.completion).toBeCloseTo(400 / 7); expect(sum.wcpm).toBe(6);
    expect(() => aggregatePages([pages[0], { ...pages[0], readingMs: 1 }])).toThrow('Conflicting');
  });
});

describe('timing and evidence availability', () => {
  test('overlapping app pauses and VAD spans are unioned, not double counted', () => {
    const request = input(); request.timing.appPauses = [{ startMs: 10000, endMs: 15000 }, { startMs: 14000, endMs: 16000 }];
    request.timing.speech = [{ startMs: 0, endMs: 20000 }, { startMs: 15000, endMs: 25000 }];
    expect(analyzeTiming(request.timing)).toMatchObject({ recordingMs: 30000, readingMs: 24000, activeMs: 19000 });
  });
  test('invalid timing hides rates but preserves independent text evidence', () => {
    const request = input(); request.timing.reading.endMs = 40000;
    const result = assessReading(request, CONFIG);
    expect(result.metrics.wcpm.value).toBeNull(); expect(result.metrics.wcpm.reason).toBe('invalid-timing'); expect(result.metrics.accuracy.value).toBe(100);
  });
  test('arrival times cannot produce acoustic scores', () => {
    const result = assessReading(input(), CONFIG);
    expect(result.metrics.smoothness.reason).toBe('unsupported'); expect(result.metrics.phrasing.value).toBeNull();
  });
  test('same acoustic pause has a different penalty at punctuation', () => {
    const request = input('red birds fly', 'red birds fly'); request.wordTiming = 'precise';
    request.words = [{ text: 'red', startMs: 0, endMs: 200 }, { text: 'birds', startMs: 1400, endMs: 1600 }, { text: 'fly', startMs: 1700, endMs: 1900 }];
    const mid = assessReading(request, CONFIG); const punctuation = assessReading({ ...request, reference: 'red. Birds fly' }, CONFIG);
    expect(punctuation.metrics.smoothness.value!).toBeGreaterThan(mid.metrics.smoothness.value!);
    expect(punctuation.metrics.phrasing.value).toBe(100);
  });
  test('estimated word distributions cannot enable acoustic pause scores', () => {
    const request = input(); request.wordTiming = 'estimated'; expect(assessReading(request, CONFIG).metrics.smoothness.value).toBeNull();
  });
  test('full fixed-weight profile is available only when all required evidence exists', () => {
    const passage = Array.from({ length: 40 }, (_, i) => `word${i}${i % 5 === 4 ? '.' : ''}`).join(' ');
    const request = input(passage); request.wordTiming = 'precise';
    request.words = request.words.map((w, i) => ({ ...w, startMs: i * 600, endMs: i * 600 + 300 }));
    const result = assessReading(request, CONFIG);
    expect(result.metrics.fluency.value).toBe(100); expect(result.eligibleForMastery).toBe(true);
    const unmeasured = assessReading({ ...request, wordTiming: 'unavailable' }, CONFIG);
    expect(unmeasured.metrics.fluency.value).toBeNull(); expect(unmeasured.eligibleForMastery).toBe(false);
  });
  test('a missing punctuation pause affects phrasing', () => {
    const request = input('red. Birds fly'); request.wordTiming = 'precise';
    request.words = [{ text: 'red', startMs: 0, endMs: 200 }, { text: 'birds', startMs: 200, endMs: 400 }, { text: 'fly', startMs: 500, endMs: 700 }];
    expect(assessReading(request, CONFIG).metrics.phrasing.value).toBe(0);
  });
});

describe('recognizer revisions and live cursor', () => {
  test('duplicate and revised cumulative segments never double count', () => {
    let state = { sessionId: 's', segments: [] as RecognitionEvent[] };
    state = reduceRecognition(state, event(1)); state = reduceRecognition(state, event(2, 'the bright bird'));
    state = reduceRecognition(state, event(2, 'wrong'));
    expect(state.segments).toHaveLength(1); expect(state.segments[0].words).toHaveLength(3);
    state = reduceRecognition(state, { ...event(3), final: true });
    expect(reduceRecognition(state, event(4))).toBe(state);
    expect(reduceRecognition(state, { ...event(5), sessionId: 'other' })).toBe(state);
  });
  test('two distinct revisions or final evidence commit; cursor never moves back', () => {
    let state: LiveState = { sessionId: 's', committed: 0, tentative: 0, stable: 0, lastRevision: -1, segmentId: null, segmentOrder: -1 };
    const reference = normalize(text, CONFIG);
    state = guideLive(state, reference, event(1), CONFIG); expect(state.committed).toBe(0);
    state = guideLive(state, reference, event(1), CONFIG); expect(state.committed).toBe(0);
    state = guideLive(state, reference, event(2), CONFIG); expect(state.committed).toBe(2);
    state = guideLive(state, reference, { ...event(3, 'the'), final: true }, CONFIG); expect(state.committed).toBe(2);
    expect(guideLive(state, reference, { ...event(4), sessionId: 'other' }, CONFIG)).toBe(state);
  });
  test('final evidence can recover a bounded sentence skip', () => {
    const reference = normalize('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty', CONFIG);
    const state: LiveState = { sessionId: 's', committed: 0, tentative: 0, stable: 0, lastRevision: -1, segmentId: null, segmentOrder: -1 };
    expect(guideLive(state, reference, { ...event(1, 'sixteen seventeen eighteen'), final: true }, CONFIG).committed).toBe(18);
  });
});

describe('Talk and authored feedback', () => {
  test('arbitrary topics have flow metrics but no semantic relevance or keyword claim', () => {
    const request = input(); const metrics = assessTalk({ transcript: Array(3).fill(text).join(' '), timing: request.timing, targetSeconds: 30, usable: true }, CONFIG);
    expect(metrics.flow.value).not.toBeNull(); expect(metrics.keywordCoverage.value).toBeNull(); expect(metrics.semanticRelevance).toBeUndefined();
  });
  test('short sample does not invent MATTR or aggregate; silence cannot earn stamina', () => {
    const request = input();
    const metrics = assessTalk({ transcript: text, timing: request.timing, targetSeconds: 30, usable: true }, CONFIG);
    expect(metrics.variety.value).toBeNull(); expect(metrics.talk.value).toBeNull();
    expect(assessTalk({ transcript: '', timing: { ...request.timing, speech: [] }, targetSeconds: 30, usable: true }, CONFIG).stamina.value).toBeNull();
  });
  test('five draft topic packs are ineligible until reviewed; keywords require exact phrases', () => {
    expect(TOPIC_DRAFTS).toHaveLength(5); expect(TOPIC_DRAFTS.every(p => p.starters.length === 3)).toBe(true);
    const args = { transcript: 'school morning play evening ' + text, timing: input().timing, targetSeconds: 30, usable: true };
    expect(assessTalk({ ...args, pack: TOPIC_DRAFTS[0] }, CONFIG).keywordCoverage.value).toBeNull();
    expect(assessTalk({ ...args, pack: { ...TOPIC_DRAFTS[0], status: 'reviewed' } }, CONFIG).keywordCoverage.value).toBe(100);
  });
  test('feedback is deterministic, rotates from explicit history and never invents a strength', () => {
    const result = assessReading(input(), CONFIG);
    const first = feedback(result.metrics, [], 40, 25); expect(first[0].ruleId).toBe('accurate');
    expect(feedback(result.metrics, [], 40, 25)).toEqual(first);
    expect(feedback(result.metrics, first, 40, 25)[0].variant).toBe(1);
    expect(feedback(result.metrics, [], 2, 25)).toEqual([]);
    expect(feedback({}, [], 40, 25)).toEqual([]);
  });
  test('faster reading advice requires adequate accuracy and a below-target pace', () => {
    const m = (n: number) => metric(n, '%', 'test', 'estimated', CONFIG);
    expect(paceAdvice(m(20), m(80), [70, 90])).toBeNull(); expect(paceAdvice(m(20), m(100), [70, 90])).not.toBeNull();
  });
  test('incompatible history produces no progress delta', () => {
    const identity: ComparisonIdentity = { assessmentVersion: '1', configVersion: '1', contentVersion: '1', contentId: 'c', engineVersion: '1', modelVersion: '1', mode: 'textbook', timingQuality: 'precise', capabilityProfile: 'full', grade: 'C3' };
    const before = { identity, metric: metric(80, '%', 'test', 'precise', CONFIG) }, after = { identity, metric: metric(90, '%', 'test', 'precise', CONFIG) };
    expect(compare(before, after, CONFIG).value).toBe(10);
    expect(compare(before, { ...after, identity: { ...identity, modelVersion: '2' } }, CONFIG).value).toBeNull();
  });
});

test('shipped formulas match the pinned fluency-1.0.0 contract digest',()=>{
  // Keep the same versioned digest in the backend contract test; no sibling checkout is required.
  expect(createHash('sha256').update(JSON.stringify(CONFIG)).digest('hex'))
    .toBe('2967854be715f81eddc9e909f632feb15c9e040dd4d787dba9679476a058b3c3');
});
