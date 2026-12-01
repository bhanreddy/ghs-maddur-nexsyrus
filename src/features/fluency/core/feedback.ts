import type { Config, Metric, Mode } from './contracts';
export interface Rule {
  id: string; severity: number; kind: 'strength' | 'improvement'; audience: 'child' | 'parent';
  metric: string; test: 'at-least' | 'below'; threshold: number;
  variants: [string, string, string]; exercise: string;
}
export const RULE_BANK_VERSION = 'authored-1';
export const RULES: Rule[] = [
  { id: 'accurate', severity: 1, kind: 'strength', audience: 'child', metric: 'accuracy', test: 'at-least', threshold: 95,
    variants: ['Many words matched the text clearly.', 'Your reading matched most of the words.', 'You kept close to the written words.'], exercise: 'Read the same sentence once more.' },
  { id: 'steady', severity: 1, kind: 'strength', audience: 'child', metric: 'smoothness', test: 'at-least', threshold: 90,
    variants: ['Your reading moved steadily.', 'You joined many words smoothly.', 'You kept a steady flow between words.'], exercise: 'Try another short sentence.' },
  { id: 'match-first', severity: 3, kind: 'improvement', audience: 'child', metric: 'accuracy', test: 'below', threshold: 85,
    variants: ['Try one short sentence slowly.', 'Point to each word as you read.', 'Read a few words carefully, then continue.'], exercise: 'Repeat a source sentence with Unclear or Missed observations; these are recognition observations, not pronunciation diagnoses.' },
  { id: 'natural-pauses', severity: 2, kind: 'improvement', audience: 'child', metric: 'smoothness', test: 'below', threshold: 70,
    variants: ['Try joining a few words before pausing.', 'Practise a short phrase in one breath.', 'Read a small group of words together.'], exercise: 'Parent models one source phrase; child repeats it.' },
  { id: 'punctuation', severity: 2, kind: 'improvement', audience: 'parent', metric: 'phrasing', test: 'below', threshold: 70,
    variants: ['Practise pausing at punctuation.', 'Model a short sentence with punctuation pauses.', 'Read together and notice the commas and full stops.'], exercise: 'Use one source sentence containing a measured punctuation boundary.' },
];
export interface FeedbackHistory { ruleId: string; variant: number }
export function feedback(metrics: Record<string, Metric>, history: FeedbackHistory[], evidenceUnits: number, minimumUnits: number) {
  if (history.some(h => !Number.isInteger(h.variant) || h.variant < 0 || h.variant > 2)) throw new Error('Invalid feedback history');
  if (evidenceUnits < minimumUnits) return [];
  const applicable = RULES.filter(rule => {
    const evidence = metrics[rule.metric];
    return evidence?.value !== null && evidence?.value !== undefined && evidence.reason === null
      && (rule.test === 'at-least' ? evidence.value >= rule.threshold : evidence.value < rule.threshold);
  });
  const recent = history.slice(-3);
  const priority = (a: Rule, b: Rule) => b.severity - a.severity
    || Number(recent.some(h => h.ruleId === a.id)) - Number(recent.some(h => h.ruleId === b.id)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const chosen = [...applicable.filter(r => r.kind === 'strength').sort(priority).slice(0, 1), ...applicable.filter(r => r.kind === 'improvement').sort(priority).slice(0, 3)];
  return chosen.map(rule => {
    const previous = [...history].reverse().find(h => h.ruleId === rule.id);
    const variant = previous ? (previous.variant + 1) % 3 : 0;
    return { ruleId: rule.id, bankVersion: RULE_BANK_VERSION, variant, text: rule.variants[variant], exercise: rule.exercise, audience: rule.audience, kind: rule.kind };
  });
}
export function paceAdvice(wcpm: Metric, accuracy: Metric, band: [number, number] | null): string | null {
  return wcpm.value !== null && accuracy.value !== null && accuracy.value >= 95 && band && wcpm.value < band[0]
    ? 'Keep the words accurate, then try joining a short phrase a little more quickly.' : null;
}
export interface ComparisonIdentity {
  assessmentVersion: string; configVersion: string; contentVersion: string; contentId: string;
  engineVersion: string; modelVersion: string; mode: Mode; timingQuality: string; capabilityProfile: string; grade: string;
}
export function compare(previous: { identity: ComparisonIdentity; metric: Metric }, current: { identity: ComparisonIdentity; metric: Metric }, config: Config): Metric {
  const keys = Object.keys(current.identity) as (keyof ComparisonIdentity)[];
  const compatible = keys.every(key => previous.identity[key] === current.identity[key])
    && previous.metric.unit === current.metric.unit && previous.metric.version === current.metric.version
    && previous.metric.provenance === current.metric.provenance && previous.metric.quality === current.metric.quality;
  return { value: compatible && previous.metric.value !== null && current.metric.value !== null
    ? Math.round((current.metric.value - previous.metric.value) * 10 ** config.rounding) / 10 ** config.rounding : null,
  unit: current.metric.unit, provenance: 'compatible-attempt-difference', quality: compatible ? current.metric.quality : 'unavailable',
  version: config.version, reason: compatible && previous.metric.value !== null && current.metric.value !== null ? null : 'insufficient-evidence' };
}
