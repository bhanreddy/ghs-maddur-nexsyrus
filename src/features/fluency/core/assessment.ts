import type { Config, Grade, Metric, Mode, TimingInput, Token, Word } from './contracts';
import { clamp, metric } from './config';
import { reconcileFinal, type Alignment } from './alignment';
import { normalize } from './text';
import { analyzeTiming, elapsed } from './timing';

export interface ReadingInput {
  reference: string;
  words: Word[]; // final, reconciled hypothesis; normalize using the same config as reference
  grade: Grade;
  mode: Exclude<Mode, 'talk'>;
  timing: TimingInput;
  inputQuality: 'usable' | 'insufficient';
  wordTiming: 'precise' | 'estimated' | 'unavailable';
  globalOffset?: number;
}
export interface Counts {
  correct: number; uncertain: number; substitutions: number; deletions: number;
  insertions: number; repetitions: number; selfCorrections: number; attempted: number; total: number; spoken: number;
}
export interface ReadingResult {
  counts: Counts | null;
  metrics: Record<string, Metric>;
  observations: { index: number | null; spokenIndex: number | null; label: 'Clear' | 'Unclear' | 'Missed' | 'Repeated' | 'Extra' }[];
  rushing: boolean | null;
  eligibleForMastery: boolean;
  alignment: Alignment;
}
export function paceScore(wcpm: number, band: [number, number]): number {
  'worklet';
  const [low, high] = band;
  return clamp(wcpm < low ? 100 * (wcpm - 0.5 * low) / (0.5 * low) : wcpm > high ? 100 * (2.5 * high - wcpm) / (1.5 * high) : 100);
}
function expandWords(words: Word[], config: Config): Word[] {
  return words.flatMap(w => {
    const parts = normalize(w.text, config);
    return parts.map(p => ({ text: p.text, confidence: w.confidence,
      // Expanded units share a source span but do not have separately measured acoustic bounds.
      startMs: parts.length === 1 ? w.startMs : undefined, endMs: parts.length === 1 ? w.endMs : undefined }));
  });
}
export function assessReading(input: ReadingInput, config: Config, workerAlignment?: Alignment): ReadingResult {
  if (input.words.length > config.maxSpoken || input.words.some(w => typeof w.text !== 'string' || w.text.length > 256)) throw new Error('Hypothesis exceeds limits');
  if (input.globalOffset !== undefined && (!Number.isSafeInteger(input.globalOffset) || input.globalOffset < 0)) throw new Error('Invalid reference offset');
  const reference = normalize(input.reference, config);
  if (reference.length && reference[reference.length - 1].sourceWord + 1 > config.maxWords) throw new Error('Passage exceeds 3,000 words');
  const words = expandWords(input.words, config);
  if (words.some(w => w.confidence !== undefined && (!Number.isFinite(w.confidence) || w.confidence < 0 || w.confidence > 1))) throw new Error('Invalid confidence');
  const result = input.mode!=='tap'&&workerAlignment?workerAlignment:reconcileFinal(reference, input.mode === 'tap' ? [] : words.map(w => w.text), config);
  const metrics: Record<string, Metric> = {};
  const make = (v: number | null, unit: string, provenance = 'recognized-text', quality: Metric['quality'] = 'estimated', reason: Metric['reason'] = null) => metric(v, unit, provenance, quality, config, reason);
  let timing: ReturnType<typeof analyzeTiming> | null = null;
  try { timing = analyzeTiming(input.timing); } catch { /* Invalid timing does not erase independent text evidence. */ }
  metrics.recordingDuration = make(timing?.recordingMs ?? null, 'ms', 'monotonic-clock', 'precise', 'invalid-timing');
  metrics.readingElapsed = make(timing?.readingMs ?? null, 'ms', 'monotonic-clock', input.mode === 'tap' ? 'tap' : 'precise', 'invalid-timing');
  metrics.appPausedDuration = make(timing ? input.timing.reading.endMs - input.timing.reading.startMs - timing.readingMs : null, 'ms', 'app-controls', 'precise', 'invalid-timing');
  const acoustic = input.mode !== 'tap' && (input.timing.speechQuality === 'precise' || input.timing.speechQuality === 'vad');
  metrics.activeSpeech = make(acoustic ? timing?.activeMs ?? null : null, 'ms', 'audio-segmentation', input.timing.speechQuality, 'unsupported');
  metrics.pronunciation = make(null, 'score', 'acoustic-pronunciation', 'unavailable', 'unvalidated');
  const reason = input.mode === 'tap' ? 'parent-reported' : result.bounded ? 'alignment-bound' : 'insufficient-evidence';
  const supported = input.mode !== 'tap' && input.inputQuality === 'usable' && !result.bounded && result.operations.some(o => o.kind === 'match');
  if (!supported) {
    for (const name of ['accuracy', 'completion', 'wer', 'wpm', 'wcpm', 'articulationRate', 'pace', 'smoothness', 'phrasing', 'fluency','correct','uncertain','substitutions','deletions','insertions','repetitions','selfCorrections','attempted','total','spoken']) {
      metrics[name] = make(null, ['correct','uncertain','substitutions','deletions','insertions','repetitions','selfCorrections','attempted','total','spoken'].includes(name)?'normalized-units':['wpm', 'wcpm', 'articulationRate'].includes(name) ? 'units/min' : '%', 'assessment', 'unavailable', reason);
    }
    return { counts: null, metrics, observations: [], rushing: null, eligibleForMastery: false, alignment: result };
  }
  const counts: Counts = { correct: 0, uncertain: 0, substitutions: 0, deletions: 0, insertions: 0, repetitions: 0, selfCorrections: 0,
    attempted: result.attempted, total: reference.length, spoken: words.length };
  const observations: ReadingResult['observations'] = [];
  let correction = false;
  for (const op of result.operations) {
    const word = op.spoken === null ? null : words[op.spoken];
    const uncertain = op.kind === 'uncertain' || (!!word && word.confidence !== undefined && word.confidence < config.confidenceFloor);
    let label: ReadingResult['observations'][number]['label'];
    if (op.kind === 'insertion') {
      counts.insertions++;
      const repeated = !!word && (words.slice(Math.max(0, op.spoken! - config.live.repetition), op.spoken!).some(w => w.text === word.text)
        || words.slice(op.spoken! + 1, op.spoken! + 1 + config.live.repetition).some(w => w.text === word.text));
      if (repeated) counts.repetitions++;
      if (word?.text === 'sorry') correction = true;
      label = repeated ? 'Repeated' : 'Extra';
    } else if (op.kind === 'deletion') { counts.deletions++; label = 'Missed'; }
    else if (uncertain) { counts.uncertain++; label = 'Unclear'; }
    else if (op.kind === 'substitution') { counts.substitutions++; label = 'Unclear'; }
    else { counts.correct++; label = 'Clear'; if (correction) { counts.selfCorrections++; correction = false; } }
    observations.push({ index: op.reference === null ? null : (input.globalOffset ?? 0) + op.reference, spokenIndex: op.spoken, label });
  }
  for(const [name,value] of Object.entries(counts))metrics[name]=make(value,'normalized-units','recognized-text-counts');
  const accuracy = 100 * counts.correct / counts.attempted;
  const enough = counts.attempted >= config.grades[input.grade].minimumUnits;
  metrics.accuracy = make(accuracy, '%');
  metrics.completion = make(100 * counts.attempted / counts.total, '%');
  metrics.wer = make(100 * (counts.substitutions + counts.deletions + counts.insertions + counts.uncertain) / counts.attempted, '%', 'conservative-normalized-wer');
  const minutes = timing && timing.readingMs > 0 ? timing.readingMs / 60000 : null;
  // Deletions are not spoken; insertions/repeats are aligned spoken units.
  const spokenCount = result.operations.filter(o => o.spoken !== null).length;
  const wcpm = minutes ? counts.correct / minutes : null;
  metrics.wpm = make(minutes ? spokenCount / minutes : null, 'units/min', 'alignment+elapsed', 'precise', 'invalid-timing');
  metrics.wcpm = make(wcpm, 'units/min', 'alignment+elapsed', 'precise', 'invalid-timing');
  metrics.articulationRate = make(acoustic && timing?.activeMs ? spokenCount / (timing.activeMs / 60000) : null, 'units/min', 'alignment+speech-segmentation', input.timing.speechQuality, 'unsupported');
  const band = config.grades[input.grade].pace;
  metrics.pace = make(wcpm !== null && band ? paceScore(wcpm, band) : null, 'score', 'provisional-wcpm-band', 'precise', 'unsupported');
  const pauses = timing ? pauseScores(reference, words, result, input, config) : null;
  metrics.smoothness = make(pauses?.smoothness ?? null, 'score', 'punctuation-aware-acoustic-gaps', 'precise', 'unsupported');
  metrics.phrasing = make(pauses?.phrasing ?? null, 'score', 'punctuation-aware-acoustic-gaps', 'precise', 'unsupported');
  const components = [metrics.accuracy, metrics.pace, metrics.smoothness, metrics.phrasing];
  const weights = config.grades[input.grade].weights;
  const complete = enough && weights.every((weight, i) => weight === 0 || components[i].value !== null);
  metrics.fluency = make(complete ? clamp(weights.reduce((sum, w, i) => sum + w * (components[i].value ?? 0), 0)) : null,
    'score', 'fixed-weight-provisional-profile', 'precise', enough ? 'unsupported' : 'insufficient-evidence');
  return { counts, metrics, observations, rushing: wcpm !== null && band ? wcpm > 1.25 * band[1] && accuracy < 85 : null,
    eligibleForMastery: complete && counts.attempted / counts.total >= config.minimumCompletion, alignment: result };
}

function pauseScores(reference: Token[], words: Word[], alignment: Alignment, input: ReadingInput, config: Config) {
  if (input.wordTiming !== 'precise' || words.length < 2) return null;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.startMs === undefined || w.endMs === undefined || !Number.isFinite(w.startMs) || !Number.isFinite(w.endMs)
      || w.endMs < w.startMs || w.startMs < input.timing.reading.startMs || w.endMs > input.timing.reading.endMs
      || (i > 0 && w.startMs < words[i - 1].endMs!)) return null;
  }
  const mapped = alignment.operations.filter(o => o.kind === 'match' && (words[o.spoken!].confidence === undefined || words[o.spoken!].confidence! >= config.confidenceFloor));
  let excess = 0, phraseSum = 0, boundaries = 0, pairs = 0;
  for (let i = 1; i < mapped.length; i++) {
    const before = mapped[i - 1], after = mapped[i];
    if (after.reference !== before.reference! + 1 || after.spoken !== before.spoken! + 1) continue;
    const gap = elapsed({ startMs: words[before.spoken!].endMs!, endMs: words[after.spoken!].startMs! }, input.timing.appPauses);
    const boundary = reference[before.reference!].boundary;
    const grace = boundary === 'sentence' ? config.pause.sentenceGraceMs : boundary === 'clause' ? config.pause.clauseGraceMs : config.pause.phraseGraceMs;
    excess += Math.max(0, gap - grace); pairs++;
    if (boundary !== 'none') {
      const minimum = boundary === 'sentence' ? config.pause.sentenceMinimumMs : config.pause.clauseMinimumMs;
      const penalty = Math.max(0, minimum - gap) / minimum + Math.max(0, gap - grace) / config.pause.penaltyMs;
      boundaries++; phraseSum += clamp(100 * (1 - penalty));
    }
  }
  return pairs ? { smoothness: clamp(100 * (1 - excess / (pairs * config.pause.penaltyMs))), phrasing: boundaries ? phraseSum / boundaries : null } : null;
}

export interface AggregatePage { id: string; revision: number; counts: Counts; readingMs: number }
/** Latest revision per stable page ID wins. Aggregate counts/time, never percentages. */
export function aggregatePages(pages: AggregatePage[]) {
  const latest = new Map<string, AggregatePage>();
  for (const page of pages) {
    if (!page.id || !Number.isInteger(page.revision) || page.revision < 0 || !Number.isFinite(page.readingMs) || page.readingMs < 0
      || Object.values(page.counts).some(n => !Number.isInteger(n) || n < 0)) throw new Error('Invalid page aggregate');
    const old = latest.get(page.id);
    if (old && page.revision === old.revision && JSON.stringify(page) !== JSON.stringify(old)) throw new Error('Conflicting page revision');
    if (!old || page.revision > old.revision) latest.set(page.id, page);
  }
  const counts: Counts = { correct: 0, uncertain: 0, substitutions: 0, deletions: 0, insertions: 0, repetitions: 0, selfCorrections: 0, attempted: 0, total: 0, spoken: 0 };
  let readingMs = 0;
  for (const page of latest.values()) {
    (Object.keys(counts) as (keyof Counts)[]).forEach(key => { counts[key] += page.counts[key]; }); readingMs += page.readingMs;
  }
  return { counts, readingMs, accuracy: counts.attempted ? 100 * counts.correct / counts.attempted : null,
    completion: counts.total ? 100 * counts.attempted / counts.total : null, wcpm: readingMs ? counts.correct * 60000 / readingMs : null };
}
