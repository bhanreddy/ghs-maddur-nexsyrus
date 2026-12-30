import { reconcileFinal } from './alignment';
import { CONFIG } from './config';
import type { Word, Span } from './contracts';
import { normalize } from './text';
import { elapsed } from './timing';
import rules from './nexyRules.json';

type Position = 'matched' | 'skipped' | 'unresolved' | 'unread';
type Input = {
  text: string;
  words: Word[];
  source: 'child' | 'tap' | 'narration' | 'sound';
  quality: 'reliable' | 'poor' | 'interrupted';
  model: string;
  revision: string;
  mode: 'full' | 'drill';
  acoustic: boolean;
  pauses: Span[];
  spokenForms?: Record<string, string[]>;
};
const version = 'nexy-1';
const round = (n: number) => Math.round(n * 100) / 100;
type Counts = { total: number; reached: number; matched: number; unresolved: number; ms: number | null };
export function readingMetrics(pages: Counts[], model: string, drill = false) {
  const sums = pages.reduce<Counts>(
    (a, b) => ({
      total: a.total + b.total,
      reached: a.reached + b.reached,
      matched: a.matched + b.matched,
      unresolved: a.unresolved + b.unresolved,
      ms: a.ms === null || b.ms === null ? null : a.ms + b.ms,
    }),
    { total: 0, reached: 0, matched: 0, unresolved: 0, ms: 0 },
  );
  const { total, reached, matched, unresolved, ms } = sums;
  const reason = !total || !reached ? 'insufficient-evidence' : unresolved ? 'unresolved' : null;
  const rateReason =
    reason ?? (drill ? 'practice' : !ms ? 'missing-timing' : reached < 20 ? 'short-sample' : null);
  const metric = (value: number | null, why: string | null, origin: string) => ({
    value: value === null ? null : round(value),
    reason: why,
    origin,
    quality: value === null ? 'unavailable' : 'estimated',
    model,
    version,
  });
  return {
    counts: sums,
    progress: metric(
      total && reached ? (100 * reached) / total : null,
      reached ? null : 'insufficient-evidence',
      'alignment',
    ),
    match: metric(reason ? null : (100 * matched) / reached, reason, 'alignment'),
    wcpm: metric(rateReason ? null : (60000 * matched) / ms!, rateReason, 'acoustic'),
  };
}

// Offline evaluation only. A caller must establish reliable evidence independently of the transcript.
export function evaluateNexy(input: Input) {
  const config = { ...CONFIG, expansions: { ...CONFIG.expansions, ...input.spokenForms } };
  const reference = normalize(input.text, config);
  const spans = reference.filter((t, i) => !i || t.sourceWord !== reference[i - 1].sourceWord);
  const positions: Position[] = spans.map(() => 'unread');
  const words = input.words.flatMap((w, index) =>
    normalize(w.text, config).map((t) => ({ ...w, index, text: t.text })),
  );
  const usable = input.source === 'child' && input.quality === 'reliable';
  const alignment = reconcileFinal(reference, usable ? words.map((w) => w.text) : [], config);
  const groups = spans.map(() => ({ matches: 0, missing: 0, unknown: 0, needed: 0 }));
  for (const t of reference) groups[t.sourceWord].needed++;
  let repetitions = 0,
    extras = 0,
    corrections = 0;
  let pendingCorrection = false;
  const intervals = new Map<number, Word>();
  const good = (w: Word) =>
    w.confidence === undefined || (w.confidence >= CONFIG.confidenceFloor && w.confidence <= 1);
  for (const op of alignment.operations) {
    const w = op.spoken === null ? null : words[op.spoken];
    if (op.reference === null) {
      if (w && good(w)) {
        if (w.text === 'sorry') pendingCorrection = true;
        else if (
          words
            .slice(Math.max(0, op.spoken! - 6), op.spoken! + 7)
            .some((a) => a.index !== w.index && a.text === w.text)
        )
          repetitions++;
        else extras++;
      }
      continue;
    }
    const i = reference[op.reference].sourceWord;
    const group = groups[i];
    if (op.kind === 'match' && w && good(w)) {
      group.matches++;

      if (pendingCorrection) corrections++;
      intervals.set(w.index, w);
    } else if (op.kind === 'deletion') group.missing++;
    else group.unknown++;
    pendingCorrection = false;
  }

  const supported = groups.map((g, i) => (g.matches === g.needed ? i : -1)).filter((i) => i !== -1);
  const first = supported[0] ?? -1;
  const last = supported.at(-1) ?? -1;
  // A low-confidence word adjacent to a reliable anchor is attempted, even at the end.
  // A deletion with no following anchor remains neutral.
  let reached = supported.length >= 2 && !alignment.bounded ? last + 1 : 0;
  while (reached && reached < groups.length && (groups[reached].unknown || groups[reached].matches))
    reached++;
  for (let i = 0; i < reached; i++) {
    const g = groups[i];
    if (g.matches === g.needed) positions[i] = 'matched';
    else if (g.missing === g.needed && i > first && i < last) positions[i] = 'skipped';
    else positions[i] = 'unresolved';
  }
  const timed = [...intervals.values()];
  let ms: number | null = null;
  if (
    input.acoustic &&
    reached &&
    timed.every(
      (w, i) =>
        Number.isFinite(w.startMs) &&
        Number.isFinite(w.endMs) &&
        w.startMs! >= 0 &&
        w.endMs! > w.startMs! &&
        (!i || w.startMs! >= timed[i - 1].endMs!),
    )
  ) {
    ms = elapsed({ startMs: timed[0].startMs!, endMs: timed[timed.length - 1].endMs! }, input.pauses);
  }
  const matched = positions.filter((s) => s === 'matched').length;
  const unresolved = positions.filter((s) => s === 'unresolved').length;
  const metrics = readingMetrics(
    [{ total: positions.length, reached, matched, unresolved, ms }],
    input.model,
    input.mode === 'drill',
  );
  const identity = JSON.stringify([
    input.text,
    input.revision,
    input.model,
    input.mode,
    input.source,
    input.quality,
    version,
    input.spokenForms ?? {},
  ]);
  return {
    ...metrics,
    identity,
    positions,
    spans,
    corrections,
    extras,
    repetitions,
    clean: matched === positions.length && reached > 0 && !extras && !repetitions,
    full: input.mode === 'full' && reached === positions.length && reached > 0 && !unresolved,
  };
}
type Read = ReturnType<typeof evaluateNexy>;
export function recoveredWords(before: Read, after: Read) {
  if (!before.full || !after.full || !after.clean || before.identity !== after.identity) return [];
  return before.positions.flatMap((p, i) => (p === 'skipped' ? [i] : []));
}

export function coachReading(
  result: Read,
  phrases: { start: number; end: number; text: string }[],
  age: number,
  recent: string[] = [],
  repeatedTimedPause?: number,
) {
  const { unresolved, reached, total } = result.counts;
  const skipped = result.positions.indexOf('skipped');
  const evidence: Record<string, boolean> = {
    uncertain: !reached || !!unresolved,
    partial: reached < total,
    skip: skipped >= 0,
    correction: result.corrections > 0,
    pause: repeatedTimedPause !== undefined && result.counts.ms !== null,
    clean: result.clean,
  };
  const rule = [...rules]
    .sort((a, b) => a.priority - b.priority)
    .find((r) => evidence[r.id] && age >= r.minAge && age <= r.maxAge);
  if (!rule) return null;
  const index =
    rule.id === 'partial'
      ? reached
      : rule.id === 'skip'
        ? skipped
        : rule.id === 'pause'
          ? repeatedTimedPause!
          : result.positions.indexOf('unresolved');
  const phrase = phrases.find((p) => index >= p.start && index < p.end)?.text.trim();
  if (rule.id === 'skip' && !phrase) return null;
  const repeated =
    rule.cooldown > 0 &&
    recent.slice(-rule.cooldown).every((id) => id === rule.id) &&
    recent.length >= rule.cooldown;
  const variant = recent.filter((id) => id === rule.id).length % rule.variants.length;
  return {
    id: rule.id,
    phrase,
    action: repeated ? 'together' : rule.action,
    cue: repeated ? 'Read together' : rule.variants[variant].replace('{phrase}', phrase ?? ''),
  };
}
