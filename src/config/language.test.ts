import AsyncStorage from '@react-native-async-storage/async-storage';
import { appLanguage, appLanguages, dateLanguage, isNamma, localLanguage, regionalField, regionalText } from './language';
import i18n from '../i18n';
import { attendanceCopy } from '../features/attendance-calendar/copy';
import { tourCatalog } from '../features/app-tour/catalog';
import { searchGuides } from '../features/app-tour/library';
import { tourCopy } from '../features/app-tour/copy';
import { readPreferences, savePreferences } from '../features/app-tour/storage';
import { detectSpeechLanguage } from '../services/readAloudService';
import { translateNotification } from '../services/notificationTranslations';
import extras from '../Locale/extras.json';

jest.mock('expo-speech', () => ({}));

test('the school pack resolves previous language choices, search, audio and saved tour settings', async () => {
  const language = isNamma ? 'kn' : 'te';
  const native = isNamma ? /[\u0c80-\u0cff]/ : /[\u0c00-\u0c7f]/;
  expect(appLanguages).toEqual(['en', language]);
  expect(appLanguage('en_IN')).toBe('en');
  expect(appLanguage()).toBe(isNamma ? 'kn' : 'en');
  expect(appLanguage('te-IN')).toBe(language);
  expect(dateLanguage(language)).toBe(language + '-IN');
  expect(regionalField('తెలుగు')).toBe(isNamma ? undefined : 'తెలుగు');
  const profile = { userId: 'one', contextId: 'family', schoolId: 1, portal: 'student' as const };
  await savePreferences(profile, { locale: 'te', autoAdvance: false, rate: 1, narration: true });
  expect((await readPreferences(profile)).locale).toBe(language);
  expect(detectSpeechLanguage(regionalText('Sign in'))).toBe(language + '-IN');
  expect(attendanceCopy(language).title).toMatch(native);
  expect(tourCopy(language).appTour).toMatch(native);
  expect(translateNotification('DIARY_UPDATED', 'Update', 'Grade 5').title).toMatch(native);
  expect(extras.diary).toMatch(native);
  const fees = tourCatalog.find(t => t.id === 'student.feature-fees')!;
  expect(fees.title[language]).toMatch(native);
  expect(searchGuides([fees], fees.title[language], '', '', {})).toContain(fees);
  expect(fees.steps[0].narration[language].join(' ')).toMatch(native);
});

test('the installed resources switch languages without losing nested English keys', async () => {
  if (!i18n.isInitialized) await new Promise(resolve => i18n.on('initialized', resolve));
  await i18n.changeLanguage(localLanguage);
  expect(i18n.t('header.telugu')).toBe(isNamma ? 'ಕನ್ನಡ' : 'తెలుగు');
  expect(await AsyncStorage.getItem('appLanguage')).toBe(localLanguage);
  if (isNamma) {
    expect(i18n.hasResourceBundle('te', 'translation')).toBe(false);
    expect(i18n.t('driver_ui.gps_last', { count: 7 })).toContain('7 ಸೆಕೆಂಡು');
  }
  await i18n.changeLanguage('en');
  expect(i18n.t('header.english')).toBe('English');
  expect(i18n.t('header.telugu')).toBe(isNamma ? 'Kannada' : 'Telugu');
});
