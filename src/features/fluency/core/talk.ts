import type { Config, Metric, TimingInput } from './contracts';
import { clamp, metric } from './config';
import { normalize } from './text';
import { analyzeTiming, elapsed } from './timing';
export interface TopicPack { id: string; version: string; status: 'draft' | 'reviewed'; title: string; keywords: string[]; starters: [string, string, string] }
export function assessTalk(input: { transcript: string; timing: TimingInput; targetSeconds: number; usable: boolean; pack?: TopicPack }, config: Config): Record<string, Metric> {
  if (!Number.isFinite(input.targetSeconds) || input.targetSeconds < 20 || input.targetSeconds > 120) throw new Error('Talk target must be 20–120 seconds');
  const tokens = normalize(input.transcript, config).map(t => t.text);
  const make = (n: number | null, unit: string, source: string, quality: Metric['quality'] = 'estimated', reason: Metric['reason'] = null) => metric(n, unit, source, quality, config, reason);
  const out: Record<string, Metric> = {};
  let timing: ReturnType<typeof analyzeTiming> | null = null;
  try { timing = analyzeTiming(input.timing); } catch { /* Fail timing separately. */ }
  const enough = input.usable && tokens.length >= config.minimumTalkTokens;
  out.duration = make(timing?.readingMs ?? null, 'ms', 'monotonic-clock', 'precise', 'invalid-timing');
  const fillers = tokens.filter(t => config.fillers.includes(t)).length;
  const repetitions = tokens.filter((t, i) => i > 0 && t === tokens[i - 1]).length;
  out.fillersPer100 = make(enough ? 100 * fillers / tokens.length : null, 'per-100-units', 'recognized-text');
  out.repetitionsPer100 = make(enough ? 100 * repetitions / tokens.length : null, 'per-100-units', 'adjacent-recognized-text');
  out.elapsedPace = make(enough && timing?.readingMs ? tokens.length * 60000 / timing.readingMs : null, 'units/min', 'recognized-text+elapsed', 'precise');
  let mattr = 0;
  for (let i = 0; i + config.mattrWindow <= tokens.length; i++) mattr += new Set(tokens.slice(i, i + config.mattrWindow)).size / config.mattrWindow;
  out.variety = make(enough && tokens.length >= config.mattrWindow ? 100 * mattr / (tokens.length - config.mattrWindow + 1) : null, 'score', 'mattr-25');
  const acoustic = ['precise', 'vad'].includes(input.timing.speechQuality);
  let excess = 0;
  if (timing?.speech) for (let i = 1; i < timing.speech.length; i++) {
    excess += Math.max(0, elapsed({ startMs: timing.speech[i - 1].endMs, endMs: timing.speech[i].startMs }, input.timing.appPauses) - config.pause.phraseGraceMs);
  }
  const flow = enough && acoustic && timing?.speech?.length && timing.readingMs > 0
    ? clamp(100 * (1 - excess / timing.readingMs) - config.talk.fillerPenalty * (out.fillersPer100.value ?? 0) - config.talk.repetitionPenalty * (out.repetitionsPer100.value ?? 0)) : null;
  out.flow = make(flow, 'score', 'vad+recognized-text', input.timing.speechQuality, 'unsupported');
  out.stamina = make(enough && acoustic && timing?.activeMs !== null && timing?.activeMs !== undefined && timing.readingMs > 0
    && timing.activeMs / timing.readingMs >= 0.5 ? clamp(100 * timing.readingMs / (input.targetSeconds * 1000)) : null,
  'score', 'elapsed+minimum-half-active-speech', input.timing.speechQuality, 'insufficient-evidence');
  const components = [out.flow, out.variety, out.stamina];
  out.talk = make(components.every(c => c.value !== null) ? clamp(components.reduce((sum, c, i) => sum + c.value! * config.talk.weights[i], 0)) : null, 'score', 'fixed-talk-profile', input.timing.speechQuality, 'unsupported');
  const pack = input.pack;
  const keywords = pack?.status === 'reviewed' ? [...new Set(pack.keywords.map(k => normalize(k, config).map(t => t.text).join(' ')))] : [];
  const stream = ` ${tokens.join(' ')} `;
  out.keywordCoverage = make(enough && keywords.length ? 100 * keywords.filter(k => stream.includes(` ${k} `)).length / keywords.length : null,
    '%', pack ? `curated-keywords:${pack.id}:${pack.version}` : 'no-curated-pack', 'estimated', 'unsupported');
  out.pronunciation = make(null, 'score', 'acoustic-pronunciation', 'unavailable', 'unvalidated');
  return out;
}
