import type { Capabilities, Preparation, RecognitionEvent, SessionIdentity, SpeechAdapter, PronunciationAdapter } from '../core/contracts';
import { CONFIG, metric } from '../core/config';

const unavailable: Capabilities = {
  engineVersion: 'not-installed', modelVersion: 'not-installed', onDeviceVerified: false, locales: [],
  streaming: false, timestamps: 'none', confidence: 'none', audioAccess: false, pronunciation: 'unavailable',
};
/** Native port must own capture, inference and cleanup. This interface never accepts an upload URL. */
export interface NativeSpeechPort {
  prepare(locale: string): Promise<Preparation>;
  start(identity: SessionIdentity, consentVersion: string, emit: (event: RecognitionEvent) => void): Promise<void>;
  finalize(): Promise<void>;
  cancel(): Promise<void>;
  dispose(): Promise<void>;
}
export function createSpeechBoundary(port: NativeSpeechPort | null): SpeechAdapter {
  let prepared: Preparation | null = null;
  let active = false, disposed = false, generation = 0, busy = false;
  const cancel = async () => { generation++; active = false; prepared = null; await port?.cancel(); };
  return {
    async prepare(locale) {
      if (disposed || active || busy) throw new Error('Adapter is unavailable or busy');
      busy = true;
      const ticket = ++generation;
      try {
        const result = port ? await port.prepare(locale) : { ready: false, capabilities: { ...unavailable }, blockers: ['NATIVE_SHERPA_MODULE_NOT_INSTALLED'] };
        if (ticket !== generation || disposed) { await port?.cancel(); throw new Error('Preparation cancelled'); }
        const eligible = result.capabilities.onDeviceVerified && result.capabilities.audioAccess && result.capabilities.locales.includes(locale);
        prepared = { ...result, ready: result.ready && eligible && result.blockers.length === 0,
          blockers: eligible || !result.ready ? result.blockers : [...result.blockers, 'UNVERIFIED_OFFLINE_CAPABILITY'] };
        return prepared;
      } finally { busy = false; }
    },
    async start(identity, consentVersion, emit) {
      if (disposed || busy || active || !prepared?.ready || !port) throw new Error('Offline ASR unavailable; install verified assets or use Tap-along');
      if (!consentVersion.trim() || !identity.accountId || !identity.childId || !identity.sessionId || !Number.isSafeInteger(identity.schoolId) || identity.schoolId <= 0) throw new Error('Consent and scoped identity required');
      const ticket = ++generation;
      active = true;
      try {
        await port.start(identity, consentVersion, event => { if (active && ticket === generation && event.sessionId === identity.sessionId) emit(event); });
        if (ticket !== generation || disposed) await port.cancel();
      } catch (error) { await cancel(); throw error; }
    },
    async finalize() {
      if (!active || !port) return;
      try { await port.finalize(); } finally { await cancel(); }
    },
    cancel,
    async dispose() { disposed = true; try { await cancel(); } finally { await port?.dispose(); } },
  };
}
/** Explicit M4 blocker; text matching and ASR confidence cannot enable this adapter. */
export function createUnavailablePronunciation(): PronunciationAdapter {
  return {
    async prepare() { return { ready: false, capabilities: { ...unavailable }, blockers: ['LICENSED_PHONEME_MODEL_MISSING', 'CHILD_GOP_CALIBRATION_MISSING'] }; },
    async assess() { return metric(null, 'score', 'acoustic-pronunciation', 'unavailable', CONFIG, 'unvalidated'); },
    async cancel() {}, async dispose() {},
  };
}
