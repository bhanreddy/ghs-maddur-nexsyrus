import { requireOptionalNativeModule } from 'expo-modules-core';
import { PermissionsAndroid, Platform } from 'react-native';
import type { RecognitionSession, SpeechRecognition } from './recognition';

type Event = { requestId: string; text?: string; alternatives?: string[]; confidence?: number; failed?: boolean };
interface NativeSpeech {
  available(locale: string): Promise<boolean>;
  start(locale: string, requestId: string): Promise<boolean>;
  startWithHints?(locale: string, requestId: string, hints: string[]): Promise<boolean>;
  cancel(requestId: string): Promise<void>;
  finish?(requestId: string): Promise<void>;
  addListener(event: 'onTranscript' | 'onEnd', callback: (event: Event) => void): { remove(): void };
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<NativeSpeech>('SicLocalSpeech') : null;
let generation = 0;

export const androidRecognition: SpeechRecognition | null = native && {
  async available(locale) {
    try { return await native.available(locale); } catch { return false; }
  },
  start(locale, update, end, hints = [], listening) {
    const requestId = String(++generation);
    let active = true;
    const detach = () => {
      active = false;
      transcript.remove();
      completed.remove();
    };
    const finish = (failed: boolean) => {
      if (!active) return;
      detach();
      end(failed);
    };
    const transcript = native.addListener('onTranscript', event => {
      if (!active || event.requestId !== requestId || !event.text) return;
      if (event.alternatives?.length || event.confidence !== undefined) {
        update(event.text, { alternatives: event.alternatives, confidence: event.confidence });
      } else update(event.text);
    });
    const completed = native.addListener('onEnd', event => {
      if (event.requestId === requestId) finish(event.failed ?? true);
    });
    void (async () => {
      if (!await native.available(locale) || !active) return finish(true);
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      if (!active) return;
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) return finish(true);
      const started = native.startWithHints && hints.length
        ? await native.startWithHints(locale, requestId, hints)
        : await native.start(locale, requestId);
      if (!active) {
        if (started) await native.cancel(requestId);
      } else if (started) listening?.();
      else finish(true);
    })().catch(() => finish(true));
    const cancel: RecognitionSession = () => {
      detach();
      return native.cancel(requestId).catch(() => undefined);
    };
    if (native.finish) cancel.finish = () => { void native.finish?.(requestId).catch(() => finish(true)); };
    return cancel;
  },
};
