import brand from '../constants/brand.json';
import extras from '../Locale/extras.json';

export const isNamma = brand.mode === 'namma';
export const diaryLanguage = isNamma ? 'auto-kn' : 'auto';
export const localLanguage = isNamma ? 'kn' : 'te';
export const localLocale = isNamma ? 'kn-IN' : 'te-IN';
export const localName = isNamma ? 'ಕನ್ನಡ' : 'తెలుగు';
export const localEnglishName = isNamma ? 'Kannada' : 'Telugu';
export const appLanguages = ['en', localLanguage] as const;
export type AppLanguage = typeof appLanguages[number];

export function appLanguage(value?: string | null): AppLanguage {
  const code = value?.split(/[-_]/)[0].toLowerCase();
  if (code === 'en' || code === localLanguage) return code;
  return isNamma ? 'kn' : 'en';
}

export function isLocal(language?: string | null) {
  return appLanguage(language) === localLanguage;
}

export function dateLanguage(language?: string | null) {
  return isLocal(language) ? localLocale : 'en-IN';
}

// Legacy *_te fields can contain Telugu from the server. Prefer the original
// record when the secondary text is unsuitable for a Kannada reader.
export function regionalField(value?: string | null) {
  if (value && (isNamma ? /[\u0C00-\u0C7F]/ : /[\u0C80-\u0CFF]/).test(value)) return undefined;
  return value;
}

export function localizedField(language: string, original?: string | null, translation?: string | null) {
  return (isLocal(language) && regionalField(translation)) || original;
}

const labels: Record<string, string> = extras.labels;
export function regionalText(english: string) {
  return labels[english] || english;
}

export function regionalLabels<T extends Record<string, string>>(english: T): Record<keyof T, string> {
  return Object.fromEntries(Object.entries(english).map(([key, text]) => [key, regionalText(text)])) as Record<keyof T, string>;
}
