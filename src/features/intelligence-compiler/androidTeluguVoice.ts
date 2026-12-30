import * as Crypto from 'expo-crypto';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { PermissionsAndroid, Platform } from 'react-native';

type Capture = {
  startTeluguRecording?(id: string): Promise<boolean>;
  finishTeluguRecording(id: string): Promise<void>;
  discardTeluguRecording(id: string): Promise<void>;
  addListener(name: 'onTeluguRecording', handler: (event: { requestId: string; uri?: string }) => void): { remove(): void };
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Capture>('SicLocalSpeech') : null;
export const androidTeluguVoiceAvailable = !!native?.startTeluguRecording;

export function startTeluguVoice(
  upload: (uri: string, id: string, signal: AbortSignal) => Promise<string>,
  uploading: () => void,
  complete: (result: { transcript: string } | { error?: unknown }) => void,
  listening?: () => void,
) {
  if (!native?.startTeluguRecording) throw new Error('Telugu recording requires a newer Android build');
  const engine = native;
  const id = Crypto.randomUUID();
  const controller = new AbortController();
  let active = true;
  let finishRequested = false;
  let started = false;
  let waitingForResult = false;
  let pendingStart: Promise<boolean> | undefined;
  let cleanup: Promise<void> | undefined;

  function discard() {
    return cleanup ??= engine.discardTeluguRecording(id).catch(() => undefined);
  }

  async function settle(result: { transcript: string } | { error?: unknown }) {
    await discard();
    if (!active) return;
    active = false;
    event.remove();
    complete(result);
  }

  const event = engine.addListener('onTeluguRecording', ({ requestId, uri }) => {
    if (!active || waitingForResult || requestId !== id) return;
    waitingForResult = true;
    if (!uri) { void settle({}); return; }
    uploading();
    void upload(uri, id, controller.signal).then(transcript => settle({ transcript }), error => settle({ error }));
  });

  void (async () => {
    const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (!active) return;
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) { await settle({}); return; }
    pendingStart = engine.startTeluguRecording!(id);
    started = await pendingStart;
    if (!active) return;
    if (!started) { await settle({}); return; }
    listening?.();
    if (finishRequested) await engine.finishTeluguRecording(id);
  })().catch(error => settle({ error }));

  return {
    finish: () => {
      if (!active || finishRequested || waitingForResult) return;
      finishRequested = true;
      // The startup task handles stop requests made before capture has started.
      if (started) void engine.finishTeluguRecording(id).catch(error => settle({ error }));
    },
    cancel: async () => {
      active = false;
      event.remove();
      controller.abort();
      if (pendingStart) {
        await pendingStart.catch(() => false);
        await discard();
      }
    },
  };
}
