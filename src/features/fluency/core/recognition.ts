import type { Config, RecognitionEvent, Token } from './contracts';
import { align } from './alignment';
import { normalize } from './text';

export interface RecognitionState { sessionId: string; segments: RecognitionEvent[] }
/** Revisions replace a segment; they are never appended to its previous transcript. */
export function reduceRecognition(state: RecognitionState, event: RecognitionEvent): RecognitionState {
  if (event.sessionId !== state.sessionId || !event.segmentId || !Number.isInteger(event.revision) || event.revision < 0
    || !Number.isInteger(event.segmentOrder) || event.segmentOrder < 0 || !Number.isFinite(event.arrivalMs) || event.arrivalMs < 0
    || event.words.length > 6000 || event.words.some(w => !w.text || w.text.length > 256
      || (w.confidence !== undefined && (!Number.isFinite(w.confidence) || w.confidence < 0 || w.confidence > 1)))) return state;
  const old = state.segments.find(e => e.segmentId === event.segmentId);
  if (old && (old.final || event.segmentOrder !== old.segmentOrder || event.revision <= old.revision || event.arrivalMs < old.arrivalMs)) return state;
  if (!old && state.segments.some(e => e.segmentOrder === event.segmentOrder)) return state;
  return { ...state, segments: [...state.segments.filter(e => e.segmentId !== event.segmentId), { ...event, words: event.words.map(w => ({ ...w })) }]
    .sort((a, b) => a.segmentOrder - b.segmentOrder) };
}
export interface LiveState { sessionId: string; committed: number; tentative: number; stable: number; lastRevision: number; segmentId: string | null; segmentOrder: number; spokenCommitted?:number }
export function guideLive(state: LiveState, reference: Token[], event: RecognitionEvent, config: Config): LiveState {
  if (event.sessionId !== state.sessionId || event.segmentOrder < state.segmentOrder) return state;
  if (state.segmentId === event.segmentId && event.revision <= state.lastRevision) return state;
  const start = Math.max(0, state.committed - config.live.repetition);
  const finish = Math.min(reference.length, state.committed + config.live.forward);
  const spokenStart=state.segmentId===event.segmentId?Math.max(0,(state.spokenCommitted??0)-config.live.repetition):0;
  const normalized = event.words.flatMap(w => normalize(w.text, config).map(t => ({ text: t.text, confidence: w.confidence }))).slice(spokenStart);
  const words = normalized.map(w => w.text);
  let result = align(reference.slice(start, finish), words, config, true);
  // Recovery only on a final segment, and only if it supplies two adjacent exact anchors.
  if (event.final && result.operations.filter(o => o.kind === 'match').length < 2) {
    const recovery = align(reference.slice(start, state.committed + config.live.recovery), words, config, true);
    if (recovery.operations.some((o, i) => o.kind === 'match' && recovery.operations[i + 1]?.kind === 'match')) result = recovery;
  }
  const matched = result.operations.filter(o => o.kind === 'match' && o.spoken !== null
    && (normalized[o.spoken].confidence === undefined || normalized[o.spoken].confidence! >= config.confidenceFloor));
  const next = matched.length ? start + matched[matched.length - 1].reference! + 1 : state.committed;
  const tentative = Math.max(state.committed, next);
  const stable = state.segmentId === event.segmentId && tentative === state.tentative ? state.stable + 1 : 1;
  return { sessionId: state.sessionId, committed: event.final || stable >= config.live.stableRevisions ? Math.max(state.committed, tentative) : state.committed,
    tentative, stable, lastRevision: event.revision, segmentId: event.segmentId, segmentOrder: event.segmentOrder,
    spokenCommitted:(event.final||stable>=config.live.stableRevisions)&&matched.length?spokenStart+matched[matched.length-1].spoken!+1:state.segmentId===event.segmentId?state.spokenCommitted:0 };
}
