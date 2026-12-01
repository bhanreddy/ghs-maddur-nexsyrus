import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { acquireAudio, audioOwnedBy, releaseAudio } from '../../services/audioOwner';
import type { Locale } from './client';
import { androidAnswerVoice } from './androidAnswerVoice';
import { androidRecognition } from './androidRecognition';
import { localRecognition, type AudioSession, type SpeechSynthesis } from './recognition';

const browser = Platform.OS === 'web' && typeof window !== 'undefined'
  ? window as Window & { SpeechRecognition?: Parameters<typeof localRecognition>[0] } : undefined;
export const recognition = androidRecognition ?? localRecognition(browser?.SpeechRecognition);

async function deviceVoice(locale: Locale) {
  const language = locale.toLowerCase().split('-')[0];
  try {
    const choices = (await Speech.getAvailableVoicesAsync()).filter(voice =>
      voice.language.replace('_', '-').toLowerCase().split('-')[0] === language
      && (Platform.OS !== 'web' || ('localService' in voice && voice.localService === true))
      && !/network/i.test(`${voice.identifier} ${voice.name}`));
    return choices.find(voice => voice.language.replace('_', '-').toLowerCase() === locale.toLowerCase()) ?? choices[0];
  } catch { return undefined; }
}

function formatCurrencySpoken(amountStr: string, locale: Locale): string {
  const clean = amountStr.replace(/[₹,]/g, '').trim();
  const [whole, fraction = ''] = clean.replace(/^-/, '').split('.');
  const sign = clean.startsWith('-') ? ({ 'en-IN': 'minus ', 'te-IN': 'మైనస్ ', 'hi-IN': 'ऋण ' })[locale] : '';
  const subunit = Number(fraction.padEnd(2, '0'));
  const num = Number(whole);

  const englishSums: Record<number, string> = {
    5000: 'five thousand', 10000: 'ten thousand', 15000: 'fifteen thousand',
    20000: 'twenty thousand', 25000: 'twenty five thousand', 50000: 'fifty thousand',
    75000: 'seventy five thousand', 100000: 'one lakh',
  };
  const teluguSums: Record<number, string> = {
    5000: 'ఐదు వేల', 10000: 'పది వేల', 15000: 'పదిహేను వేల',
    20000: 'ఇరవై వేల', 25000: 'ఇరవై ఐదు వేల', 50000: 'యాభై వేల',
    75000: 'డెబ్బై ఐదు వేల', 100000: 'లక్ష',
  };
  const hindiSums: Record<number, string> = {
    5000: 'पाँच हजार', 10000: 'दस हजार', 15000: 'पंद्रह हजार',
    20000: 'बीस हजार', 25000: 'पच्चीस हजार', 50000: 'पचास हजार',
    75000: 'पचहत्तर हजार', 100000: 'एक लाख',
  };

  if (locale === 'te-IN') {
    const sumWord = teluguSums[num] ?? whole;
    const paise = subunit > 0 ? ` ${subunit} పైసలు` : '';
    return `${sign}${sumWord} రూపాయలు${paise}`;
  }
  if (locale === 'hi-IN') {
    const sumWord = hindiSums[num] ?? whole;
    const paise = subunit > 0 ? ` ${subunit} ${subunit === 1 ? 'पैसा' : 'पैसे'}` : '';
    return `${sign}${sumWord} ${num === 1 ? 'रुपया' : 'रुपये'}${paise}`;
  }
  const sumWord = englishSums[num] ?? whole;
  const paise = subunit > 0 ? ` and ${subunit} ${subunit === 1 ? 'paisa' : 'paise'}` : '';
  return `${sign}${sumWord} ${num === 1 ? 'rupee' : 'rupees'}${paise}`;
}

export function formatSpokenText(text: string, locale: Locale): string {
  let spoken = text;
  spoken = spoken.replace(/(?:\bINR|\bRs\.?|₹)\s*(-?[\d,]+(?:\.\d{1,2})?)/gi, (_, amount) =>
    formatCurrencySpoken(amount, locale)
  );
  if (locale === 'te-IN') {
    spoken = spoken.replace(/%/g, ' శాతం');
    spoken = spoken.replace(/≤\s*(\d+)/g, 'గరిష్ఠంగా $1');
  } else if (locale === 'hi-IN') {
    spoken = spoken.replace(/%/g, ' प्रतिशत');
    spoken = spoken.replace(/≤\s*(\d+)/g, 'अधिकतम $1');
  } else {
    spoken = spoken.replace(/%/g, ' percent');
    spoken = spoken.replace(/≤\s*(\d+)/g, 'up to $1');
    spoken = spoken.replace(/\b1 class(?:es)?\b/gi, 'One class');
    spoken = spoken.replace(/\b2 class(?:es)?\b/gi, 'Two classes');
    spoken = spoken.replace(/\b3 class(?:es)?\b/gi, 'Three classes');
    spoken = spoken.replace(/\b4 class(?:es)?\b/gi, 'Four classes');
    spoken = spoken.replace(/\b5 class(?:es)?\b/gi, 'Five classes');
  }
  spoken = spoken.replace(/\s*·\s*/g, ', ');
  return spoken.trim();
}

export const synthesis: SpeechSynthesis = {
  async available(locale) { return Platform.OS === 'android' ? androidAnswerVoice.available(locale) : Boolean(await deviceVoice(locale)); },
  speak(text, locale, end) {
    if (Platform.OS === 'android') return androidAnswerVoice.speak(formatSpokenText(text, locale), locale, end);
    // The caller acquires the audio session and rechecks ownership before invoking this callback.
    let stopped = false;
    const token = ++speechGeneration;
    const finish = (failed: boolean) => {
      if (stopped || token !== speechGeneration) return;
      stopped = true;
      end(failed);
    };
    const spoken = formatSpokenText(text, locale);
    void deviceVoice(locale).then(voice => {
      if (token !== speechGeneration) return;
      if (!voice) return finish(true);
      if (Platform.OS === 'web') {
        const local = window.speechSynthesis.getVoices().find(v => v.localService && v.voiceURI === voice.identifier);
        if (!local) return finish(true);
        const utterance = new SpeechSynthesisUtterance(spoken);
        utterance.lang = locale;
        utterance.voice = local;
        utterance.rate = 0.95;
        utterance.onend = () => finish(false);
        utterance.onerror = () => finish(true);
        window.speechSynthesis.speak(utterance);
        return;
      }
      Speech.speak(spoken, { language: locale, voice: voice.identifier, rate: 0.95,
        onDone: () => finish(false), onStopped: () => finish(false), onError: () => finish(true) });
    }).catch(() => finish(true));
  },
  async stop() {
    speechGeneration++;
    if (Platform.OS === 'android') await androidAnswerVoice.stop();
    else if (Platform.OS === 'web') window.speechSynthesis.cancel();
    else await Speech.stop();
  },
};
let speechGeneration = 0;

export function audioSession(owner: string): AudioSession {
  return { acquire: stop => acquireAudio(owner, stop), release: () => releaseAudio(owner), owns: () => audioOwnedBy(owner) };
}
