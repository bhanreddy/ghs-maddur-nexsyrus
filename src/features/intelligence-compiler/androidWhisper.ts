import { requireOptionalNativeModule } from 'expo-modules-core';
import { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import type { Locale } from './client';

type ModelStatus = { state: 'unavailable' | 'missing' | 'downloading' | 'ready' | 'failed'; bytes?: number; downloaded?: number; error?: string };
type SpeechEvent = { requestId: string; text?: string; failed?: boolean };
type Subscription = { remove(): void };
type NativeWhisper = {
  whisperStatus?(): Promise<ModelStatus>;
  prepareBundledWhisper?(): Promise<boolean>;
  downloadWhisper(): Promise<boolean>;
  cancelWhisperDownload(): Promise<void>;
  removeWhisper(): Promise<boolean>;
  startWhisper(locale: Locale, id: string): Promise<boolean>;
  finishWhisper(id: string): Promise<void>;
  cancelWhisper(id: string): Promise<void>;
  addListener(name: 'onWhisperModel', listener: (event: ModelStatus) => void): Subscription;
  addListener(name: 'onTranscript' | 'onEnd', listener: (event: SpeechEvent) => void): Subscription;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<NativeWhisper>('SicLocalSpeech') : null;
const whisper = native?.whisperStatus ? native : null;
const unavailable: ModelStatus = { state: 'unavailable' };
let generation = 0;

export function useAndroidWhisper(enabled: boolean) {
  const [status, setStatus] = useState<ModelStatus>(unavailable);
  const [bundled, setBundled] = useState(false);
  useEffect(() => {
    if (!whisper?.whisperStatus || (!enabled && !whisper.prepareBundledWhisper)) return;
    const engine = whisper;
    let active = true;
    let receivedEvent = false;
    const subscription = engine.addListener('onWhisperModel', event => {
      receivedEvent = true;
      if (active) setStatus(event);
    });
    void (async () => {
      const availableOffline = await engine.prepareBundledWhisper?.().catch(() => false) ?? false;
      if (!active) return;
      setBundled(availableOffline);
      if (!enabled && !availableOffline) return;
      const initial = await engine.whisperStatus?.();
      if (active && !receivedEvent) setStatus(initial ?? unavailable);
    })().catch(() => { if (active && !receivedEvent) setStatus(unavailable); });
    return () => { active = false; subscription.remove(); };
  }, [enabled]);
  return {
    status: enabled || bundled ? status : unavailable,
    download: () => whisper?.downloadWhisper(),
    cancelDownload: () => whisper?.cancelWhisperDownload(),
    remove: async () => {
      if (await whisper?.removeWhisper()) setStatus({ ...status, state: 'missing', downloaded: 0 });
    },
  };
}

export function startWhisperRecognition(locale: Locale, update: (text: string) => void, end: (failed: boolean) => void, listening?: () => void) {
  if (!whisper) throw new Error('Offline dictation unavailable');
  const engine = whisper;
  const id = `whisper-${++generation}`;
  let active = true;
  let started = false;
  let finishRequested = false;
  const transcript = engine.addListener('onTranscript', event => {
    if (active && event.requestId === id && event.text) update(event.text);
  });
  const completed = engine.addListener('onEnd', event => {
    if (event.requestId === id) finish(event.failed ?? true);
  });
  function detach() {
    active = false;
    transcript.remove();
    completed.remove();
  }
  function finish(failed: boolean) {
    if (!active) return;
    detach();
    end(failed);
  }
  const startup = (async () => {
    const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (!active) return;
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) return finish(true);
    const running = await engine.startWhisper(locale, id);
    if (!active || !running) {
      if (running) await engine.cancelWhisper(id);
      return finish(true);
    }
    started = true;
    listening?.();
    if (finishRequested) await engine.finishWhisper(id);
  })().catch(() => finish(true));
  return {
    cancel: async () => {
      detach();
      if (started) await engine.cancelWhisper(id).catch(() => undefined);
      // A pending start observes the closed session and cancels its native recording.
      void startup;
    },
    finish: () => {
      if (!active) return;
      finishRequested = true;
      if (started) void engine.finishWhisper(id).catch(() => finish(true));
    },
  };
}
