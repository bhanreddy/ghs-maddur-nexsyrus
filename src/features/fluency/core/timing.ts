import type { Span, TimingInput } from './contracts';
export function union(spans: Span[]): Span[] {
  'worklet';
  const ordered = spans.map(s => ({ ...s })).sort((a, b) => a.startMs - b.startMs);
  const out: Span[] = [];
  for (const span of ordered) {
    if (!Number.isFinite(span.startMs) || !Number.isFinite(span.endMs) || span.startMs < 0 || span.endMs < span.startMs) throw new Error('Invalid monotonic interval');
    const last = out[out.length - 1];
    if (last && span.startMs <= last.endMs) last.endMs = Math.max(last.endMs, span.endMs);
    else out.push(span);
  }
  return out;
}
export function intersect(spans: Span[], range: Span): Span[] {
  'worklet';
  return union(spans).map(s => ({ startMs: Math.max(s.startMs, range.startMs), endMs: Math.min(s.endMs, range.endMs) }))
    .filter(s => s.endMs > s.startMs);
}
export function duration(spans: Span[]): number {
  'worklet';
  return union(spans).reduce((sum, s) => sum + s.endMs - s.startMs, 0);
}
export function elapsed(range: Span, pauses: Span[]): number {
  'worklet';
  union([range]);
  return range.endMs - range.startMs - duration(intersect(pauses, range));
}
export function analyzeTiming(input: TimingInput) {
  'worklet';
  union([input.recording, input.reading]); union(input.appPauses);
  if (input.reading.startMs < input.recording.startMs || input.reading.endMs > input.recording.endMs) throw new Error('Reading is outside recording');
  const readingMs = elapsed(input.reading, input.appPauses);
  const speech = input.speech === null ? null : intersect(input.speech, input.reading);
  const activeMs = speech === null ? null : speech.reduce((sum, s) => sum + elapsed(s, input.appPauses), 0);
  return { recordingMs: input.recording.endMs - input.recording.startMs, readingMs, activeMs, speech };
}
