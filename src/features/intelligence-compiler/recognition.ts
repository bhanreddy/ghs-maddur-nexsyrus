import type { Locale } from './client';

export type RecognitionEvidence = { alternatives?: string[]; confidence?: number };
export function reviewChoices(text: string, evidence?: RecognitionEvidence): string[] {
  const choices = [text, ...(evidence?.alternatives ?? [])].map(value => value.trim()).filter(Boolean);
  const unique = [...new Map(choices.map(value => [value.toLowerCase().replace(/\s+/g, ' '), value])).values()];
  const confidence = evidence?.confidence;
  const uncertain = confidence !== undefined && confidence >= 0 && confidence < 0.65;
  return unique.length > 1 || uncertain ? unique.slice(0, 5) : [];
}

// Bias only catalog vocabulary. Never send names, numeric choices, negation, or previous dictation as hints.
const schoolTerms = new Set(('attendance register registers timetable fees ledger collections admissions exams enrollment library loans ' +
  'హాజరు తరగతి పీరియడ్లు ఫీజు వసూళ్లు ప్రవేశ గ్రంథాలయ పరీక్షలు ' +
  'उपस्थिति कक्षा समय सारणी फीस संग्रह प्रवेश परीक्षा पुस्तकालय').split(' '));
export function catalogSpeechHints(examples: readonly string[]): string[] {
  const words = examples.join(' ').toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  return [...new Set(words.filter(word => schoolTerms.has(word)))];
}

export type RecognitionSession = (() => void | Promise<void>) & { finish?: () => void };
export interface SpeechRecognition {
  available(locale: Locale): Promise<boolean>;
  start(locale: Locale, update: (text: string, evidence?: RecognitionEvidence) => void, end: (failed: boolean) => void,
    hints?: string[], started?: () => void): RecognitionSession;
}
export interface SpeechSynthesis {
  available(locale: Locale): Promise<boolean>;
  speak(text: string, locale: Locale, end: (failed: boolean) => void): void;
  stop(): Promise<void>;
}
export interface AudioSession {
  acquire(stop: () => void | Promise<void>): Promise<(() => boolean) | null>;
  release(): void;
  owns(): boolean;
}

type RecognitionSegment = ArrayLike<{ transcript: string; confidence?: number }> & { isFinal?: boolean };
type RecognitionEvent = { results: ArrayLike<RecognitionSegment> };
type LocalRecognizer = {
  lang: string;
  processLocally: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onstart?: (() => void) | null;
  start(): void;
  stop?(): void;
  abort(): void;
};
type LocalRecognitionConstructor = {
  new(): LocalRecognizer;
  available?(options: { langs: string[]; processLocally: true }): Promise<string>;
};

export function localRecognition(Recognizer?: LocalRecognitionConstructor): SpeechRecognition {
  return {
    async available(locale) {
      try {
        return !!(Recognizer?.available && 'processLocally' in new Recognizer()
          && await Recognizer.available({ langs: [locale], processLocally: true }) === 'available');
      } catch { return false; }
    },
    start(locale, update, end, _hints, started) {
      if (!Recognizer?.available) throw new Error('Local speech recognition is unavailable');
      const engine = new Recognizer();
      if (!('processLocally' in engine)) throw new Error('Local speech recognition is unavailable');
      engine.processLocally = true;
      engine.lang = locale;
      engine.interimResults = true;
      if ('maxAlternatives' in engine) engine.maxAlternatives = 5;
      let heard = false;
      const clear = () => {
        engine.onresult = null;
        engine.onerror = null;
        engine.onstart = null;
        engine.onend = null;
      };
      engine.onresult = ({ results }) => {
        const segments = Array.from(results, segment => Array.from(segment));
        const words = segments.map(segment => segment[0]?.transcript ?? '');
        const text = words.join(' ').trim();
        if (!text) return;
        heard = Array.from(results).every(segment => segment.isFinal !== false);
        const alternatives: string[] = [];
        const scores: number[] = [];
        for (const [i, segment] of segments.entries()) {
          const score = segment[0]?.confidence;
          if (score !== undefined && Number.isFinite(score) && score >= 0 && score <= 1) scores.push(score);
          for (const other of segment.slice(1, 5)) {
            if (alternatives.length === 4) break;
            alternatives.push([...words.slice(0, i), other.transcript, ...words.slice(i + 1)].join(' '));
          }
        }
        if (scores.length || alternatives.length) update(text, { alternatives, confidence: scores.length ? Math.min(...scores) : undefined });
        else update(text);
      };
      engine.onend = () => { clear(); end(!heard); };
      engine.onerror = () => { clear(); end(true); };
      engine.onstart = started ?? null;
      engine.start();
      const cancel: RecognitionSession = () => {
        clear();
        // Browser abort is asynchronous. Hold the app audio session through its end event.
        return new Promise<void>(resolve => {
          const finish = () => { clearTimeout(timer); clear(); resolve(); };
          const timer = setTimeout(finish, 1500);
          engine.onend = finish;
          try { engine.abort(); } catch { finish(); }
        });
      };
      if (engine.stop) cancel.finish = () => { try { engine.stop?.(); } catch { clear(); end(true); } };
      return cancel;
    },
  };
}
