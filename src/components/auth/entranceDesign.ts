import { isLocal } from '../../config/language';
import { entranceFont } from '../../Locale/region';
import { useFonts } from 'expo-font';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../hooks/useTheme';
import { SCHOOL_CONFIG, schoolTheme } from '../../constants/schoolConfig';
import { entrancePalette } from './entrancePalette';

const fonts = {
  CampusBody: require('../../../assets/fonts/entrance/CampusBody.ttf'),
  CampusBold: require('../../../assets/fonts/entrance/CampusBold.ttf'),
  CampusTitle: require('../../../assets/fonts/entrance/CampusTitle.ttf'),
  CampusGreeting: require('../../../assets/fonts/entrance/CampusGreeting.ttf'),
  CampusAccent: require('../../../assets/fonts/entrance/CampusAccent.ttf'),
  CampusMotto: require('../../../assets/fonts/entrance/CampusMotto.ttf'),
  CampusLocal: entranceFont(),
};

// The release process supplies a different schoolConfig for each build.
// Resolve both modes once, outside the animation and input render paths.
const brand = schoolTheme.light.colors;
const day = entrancePalette(brand, brand, SCHOOL_CONFIG.theme.accent, false);
const night = entrancePalette(brand, schoolTheme.dark.colors, SCHOOL_CONFIG.theme.accent, true);

// The artwork is drawn on a 400 × 864 canvas. On short screens reduce the
// sky and the spaces between rows, keeping controls large and scrollable.
export function entranceMetrics(width: number, height: number, bottom: number) {
  const unit = Math.min(width / 400, 1.28, Math.max(0.92, height / 760));
  const delta = Math.min(68, Math.max(-184, (height - Math.max(0, bottom - 22 * unit)) / unit - 864));
  const trim = Math.max(0, -delta / 184);
  const shift = delta + 60 * trim;
  return { unit, trim, shift, sceneScale: 1 + Math.max(0, delta) / 450 };
}

export function schoolIdentity(name: string) {
  // School builds can change the entire name. Never substitute the base
  // campus name into a different school's release or an account-based app.
  const match = name
    .trim()
    .match(/^(.+?)\s+(High School|Public School|International School|School)(?:[\s,]+(.+))?$/i);
  if (!match) return { title: name, kind: '', location: '', full: name };
  const [, title, kind, location = ''] = match;
  return { title, kind, location, full: title + ' ' + kind + (location ? ', ' + location : '') };
}
export const school = schoolIdentity(SCHOOL_CONFIG.name);

export function useEntranceDesign() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { isDark, toggleTheme } = useTheme();
  const { i18n } = useTranslation();
  const local = isLocal(i18n.language);
  const [loaded, error] = useFonts(fonts);
  const metrics = entranceMetrics(width, height, insets.bottom);
  const { unit, trim } = metrics;
  const s = (size: number, reduce = 0) => (size - reduce * trim) * unit;
  const face = (key: keyof typeof fonts) => (loaded ? key : undefined);
  return {
    ...metrics,
    s,
    dark: isDark,
    toggleTheme,
    c: isDark ? night : day,
    ready: loaded || !!error,
    local,
    i18n,
    insets,
    label: face(local ? 'CampusLocal' : 'CampusBold'),
    body: face(local ? 'CampusLocal' : 'CampusBody'),
    bold: face('CampusBold'),
    roman: face('CampusBody'),
    title: face('CampusTitle'),
    greeting: face(local ? 'CampusLocal' : 'CampusGreeting'),
    accent: face(local ? 'CampusLocal' : 'CampusAccent'),
    motto: face(local ? 'CampusLocal' : 'CampusMotto'),
  };
}

export type EntranceDesign = ReturnType<typeof useEntranceDesign>;
