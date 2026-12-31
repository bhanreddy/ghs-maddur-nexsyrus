import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { appLanguage, appLanguages, localLanguage } from './config/language';
import en from './Locale/en.json';
import { dictionary } from './Locale/region';

import AsyncStorage from '@react-native-async-storage/async-storage';

const MODULE_ID = 'appLanguage';

const languageDetector = {
  type: 'languageDetector',
  async: true,
  detect: async (callback: (lang: string) => void) => {
    try {
      const savedLanguage = await AsyncStorage.getItem(MODULE_ID);
      callback(appLanguage(savedLanguage));
    } catch {
      callback(appLanguage());
    }
  },
  init: () => {},
  cacheUserLanguage: async (language: string) => {
    try {
      await AsyncStorage.setItem(MODULE_ID, language);
    } catch {

    }
  }
};

i18n.
use(languageDetector as any).
use(initReactI18next).
init({
  resources: {
    en: { translation: en },
    [localLanguage]: { translation: dictionary }
  },
  supportedLngs: [...appLanguages],
  load: 'languageOnly',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false
  },
  react: {
    useSuspense: false
  }
});

export default i18n;
