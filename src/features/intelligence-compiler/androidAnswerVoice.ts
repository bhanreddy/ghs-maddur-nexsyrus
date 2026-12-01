import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import type { SpeechSynthesis } from './recognition';

interface NativeVoice {
  voiceAvailable(locale: string): Promise<boolean>;
  speakAnswer(text: string, locale: string, id: string): Promise<boolean>;
  stopAnswer(): Promise<void>;
  addListener(event: 'onVoiceEnd', callback: (event: { requestId: string; failed: boolean }) => void): { remove(): void };
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<NativeVoice>('SicLocalSpeech') : null;
let generation = 0;
let subscription: { remove(): void } | undefined;

export const androidAnswerVoice: SpeechSynthesis = {
  async available(locale) {
    try { return !!(await native?.voiceAvailable?.(locale)); } catch { return false; }
  },
  speak(text, locale, end) {
    if (!native?.speakAnswer) return end(true);
    const id = String(++generation);
    subscription?.remove();
    const finish = (failed: boolean) => {
      if (String(generation) !== id || !subscription) return;
      subscription.remove();
      subscription = undefined;
      end(failed);
    };
    subscription = native.addListener('onVoiceEnd', event => {
      if (event.requestId === id) finish(event.failed);
    });
    void native.speakAnswer(text, locale, id).then(started => { if (!started) finish(true); }).catch(() => finish(true));
  },
  async stop() {
    generation++;
    subscription?.remove();
    subscription = undefined;
    await native?.stopAnswer?.();
  },
};
