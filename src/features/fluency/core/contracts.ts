export type Grade = 'NURSERY' | 'LKG' | 'UKG' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5';
export type Mode = 'textbook' | 'my-text' | 'talk' | 'tap';
export type TimingQuality = 'precise' | 'vad' | 'estimated' | 'tap' | 'unavailable';
export type Reason = 'insufficient-evidence' | 'unsupported' | 'unvalidated' | 'invalid-timing' | 'alignment-bound' | 'parent-reported';
export interface Metric {
  value: number | null;
  unit: string;
  provenance: string;
  quality: TimingQuality;
  version: string;
  reason: Reason | null;
}
export interface Word {
  text: string;
  startMs?: number;
  endMs?: number;
  confidence?: number;
}
export interface RecognitionEvent {
  sessionId: string;
  segmentId: string;
  segmentOrder: number;
  revision: number;
  final: boolean;
  words: Word[];
  arrivalMs: number; // monotonic event time; NEVER acoustic word time
}
export interface Capabilities {
  engineVersion: string;
  modelVersion: string;
  onDeviceVerified: boolean;
  locales: string[];
  streaming: boolean;
  timestamps: 'word' | 'subword' | 'none';
  confidence: 'word-uncalibrated' | 'hypothesis-uncalibrated' | 'none';
  audioAccess: boolean;
  pronunciation: 'unavailable' | 'unvalidated' | 'validated';
}
export interface Preparation {
  ready: boolean;
  capabilities: Capabilities;
  blockers: string[];
}
export interface SessionIdentity {
  sessionId: string;
  accountId: string;
  schoolId: number;
  childId: string;
}
export interface SpeechAdapter {
  prepare(locale: string): Promise<Preparation>;
  start(identity: SessionIdentity, consentVersion: string, emit: (event: RecognitionEvent) => void): Promise<void>;
  finalize(): Promise<void>;
  cancel(): Promise<void>;
  dispose(): Promise<void>;
}
export interface PronunciationAdapter {
  prepare(locale: string): Promise<Preparation>;
  assess(): Promise<Metric>;
  cancel(): Promise<void>;
  dispose(): Promise<void>;
}
export interface Token {
  text: string;
  start: number;
  end: number;
  sourceWord: number;
  boundary: 'none' | 'clause' | 'sentence';
}
export interface Span { startMs: number; endMs: number }
export interface TimingInput {
  recording: Span;
  reading: Span;
  appPauses: Span[];
  speech: Span[] | null;
  speechQuality: 'precise' | 'vad' | 'estimated' | 'unavailable';
}
export interface Config {
  version: string;
  maxWords: number;
  maxSpoken: number;
  band: number;
  costs: { exact: number; near: number; substitution: number; deletion: number; insertion: number };
  variants: Record<string, string>;
  expansions: Record<string, string[]>;
  fillers: string[];
  confidenceFloor: number;
  inputEvidence:{maximumClippedFraction:number};
  live: { forward: number; repetition: number; recovery: number; stableRevisions: number };
  grades: Record<Grade, {
    weights: [number, number, number, number];
    pace: [number, number] | null;
    page: [number, number];
    minimumUnits: number;
  }>;
  minimumCompletion: number;
  minimumTalkTokens: number;
  mattrWindow: number;
  pause: { phraseGraceMs: number; clauseGraceMs: number; sentenceGraceMs: number; clauseMinimumMs: number; sentenceMinimumMs: number; penaltyMs: number };
  talk: { weights: [number, number, number]; fillerPenalty: number; repetitionPenalty: number };
  rounding: number;
}
