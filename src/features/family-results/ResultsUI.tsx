import { dateLanguage } from '../../config/language';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { schoolColorWithAlpha } from '@/src/constants/schoolConfig';
import { useTheme, type SchoolTheme } from '@/src/hooks/useTheme';
import { Radii, Spacing, Typography } from '@/src/theme/themes';
import { resultNumber } from './resultComparison';

const changeInk = {
  light: { up: '#08724E', down: '#A53D37' },
  dark: { up: '#79DCAC', down: '#FF9D94' },
};
const tabular = ['tabular-nums'] as const;

export function useResultsUI() {
  const { theme, isDark } = useTheme();
  return useMemo(() => ({ styles: makeStyles(theme, isDark), colors: theme.colors, ink: changeInk[isDark ? 'dark' : 'light'] }), [theme, isDark]);
}

export type ResultsStyles = ReturnType<typeof makeStyles>;

export function useResultFormat() {
  const { i18n, t } = useTranslation();
  const locale = dateLanguage(i18n.language);
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), [locale]);
  const percentFormat = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }), [locale]);
  const number = (value: number | string | null) => {
    const parsed = resultNumber(value);
    return parsed === null ? '—' : numberFormat.format(parsed);
  };
  return {
    number,
    percent: (value: number | string | null) => {
      const parsed = resultNumber(value);
      return parsed === null ? '—' : `${percentFormat.format(parsed)}%`;
    },
    points: (delta: number) => t('results.points', { value: `${delta > 0 ? '+' : ''}${percentFormat.format(delta)}` }),
    date: (value: string | null | undefined) => {
      const time = value ? Date.parse(value) : NaN;
      return Number.isFinite(time) ? dateFormat.format(time) : '';
    },
  };
}

export function ResultsMessage({ title, message, retry }: { title: string; message?: string; retry?: () => void }) {
  const { styles } = useResultsUI();
  const { t } = useTranslation();
  return (
    <View style={styles.message}>
      <Text accessibilityRole="header" style={styles.cardTitle}>{title}</Text>
      {message ? <Text style={styles.caption}>{message}</Text> : null}
      {retry ? <Pressable accessibilityRole="button" onPress={retry} style={({ pressed }) => [styles.retry, pressed && styles.pressed]}>
        <Text style={[styles.cardTitle, styles.brandText]}>{t('results.retry')}</Text>
      </Pressable> : null}
    </View>
  );
}

export function ResultsSkeleton() {
  const { styles } = useResultsUI();
  const { t } = useTranslation();
  return (
    <View accessibilityLabel={t('results.loading')} accessibilityState={{ busy: true }} style={styles.card}>
      <View style={[styles.skeleton, { width: '40%', height: 16 }]} />
      <View style={[styles.skeleton, { width: '65%', height: 36 }]} />
      <View style={[styles.skeleton, { width: '90%', height: 12 }]} />
    </View>
  );
}

export function ResultBack({ onPress }: { onPress: () => void }) {
  const { styles, colors } = useResultsUI();
  const { t } = useTranslation();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('results.go_back')} onPress={onPress} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <Ionicons name="arrow-back" size={18} color={colors.textSecondary} />
      <Text style={styles.caption}>{t('results.back')}</Text>
    </Pressable>
  );
}

function makeStyles(theme: SchoolTheme, isDark: boolean) {
  const c = theme.colors;
  const brandText = isDark ? c.primaryLight : c.primaryDark;
  const brandEdge = schoolColorWithAlpha(c.primary, isDark ? 0.30 : 0.22);
  return StyleSheet.create({
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: Spacing.md, paddingTop: Spacing.md, paddingBottom: Spacing.xxl, gap: Spacing.lg },
    tabContent: { paddingBottom: Spacing.xxxxl * 2 },
    listHeading: { paddingBottom: 0, gap: Spacing.xxs },
    examList: { gap: 0 },
    listCount: { paddingBottom: Spacing.xs },
    headingBlock: { gap: Spacing.xxs },
    heading: { ...Typography.heading, fontWeight: '600', color: c.textStrong },
    section: { gap: Spacing.xs },
    sectionTitle: { ...Typography.subheading, color: c.textStrong },
    card: { backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radii.xl, padding: Spacing.md, gap: Spacing.sm },
    list: { backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radii.lg, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 64, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
    rowCopy: { flex: 1, minWidth: 0, gap: Spacing.xxs },
    cardTitle: { ...Typography.title, color: c.textStrong },
    caption: { ...Typography.caption, color: c.textSecondary },
    body: { ...Typography.body, color: c.text },
    label: { ...Typography.caption, fontWeight: '600', color: c.textStrong },
    stat: { ...Typography.stat, fontWeight: '600', fontVariant: [...tabular], color: c.textStrong },
    value: { ...Typography.body, fontVariant: [...tabular], fontWeight: '600', color: c.textStrong },
    figureMeta: { ...Typography.caption, fontVariant: [...tabular], color: c.textSecondary },
    brandText: { color: brandText },
    featured: {
      backgroundColor: schoolColorWithAlpha(c.primary, isDark ? 0.16 : 0.09),
      borderColor: brandEdge,
      borderLeftColor: c.accent,
      borderLeftWidth: Spacing.xxs,
    },
    featuredBody: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    right: { alignItems: 'flex-end', maxWidth: '43%' },
    pressed: { opacity: 0.74, transform: [{ scale: 0.99 }] },
    message: { gap: Spacing.xxs, backgroundColor: c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: Radii.lg, padding: Spacing.md },
    retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    skeleton: { borderRadius: Radii.sm, backgroundColor: c.borderLight, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth },
    back: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
    examHeading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingBottom: Spacing.sm, borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
    comparisonTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap' },
    comparisonValue: { ...Typography.stat, fontSize: 28, lineHeight: 34, fontWeight: '600', fontVariant: [...tabular] },
    comparisonText: { flexGrow: 1, flexShrink: 1, minWidth: 132, gap: Spacing.xxs },
    comparisonCard: {
      backgroundColor: schoolColorWithAlpha(c.primary, isDark ? 0.10 : 0.05),
      borderColor: brandEdge,
    },
    chart: { gap: Spacing.sm, paddingTop: Spacing.xs },
    chartRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
    chartLabel: { ...Typography.caption, color: c.textStrong, width: '23%', flexShrink: 0 },
    chartRail: { flex: 1, height: 12, backgroundColor: schoolColorWithAlpha(c.primary, isDark ? 0.20 : 0.12), borderRadius: Radii.xs, overflow: 'hidden', justifyContent: 'center' },
    middleTick: { position: 'absolute', left: '50%', height: '100%', width: StyleSheet.hairlineWidth, backgroundColor: c.textMuted, opacity: 0.48 },
    chartBar: { height: '100%', borderRadius: Radii.xs },
    previousBar: { backgroundColor: c.accent },
    currentBar: { backgroundColor: c.primary },
    chartScore: { ...Typography.caption, fontVariant: [...tabular], fontWeight: '600', color: c.textStrong, width: '19%', textAlign: 'right' },
    chartTicks: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
    tableRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xxs, minHeight: 52, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
    tableHeader: { backgroundColor: schoolColorWithAlpha(c.primary, isDark ? 0.14 : 0.08) },
    subjectCol: { flex: 1, minWidth: 0 },
    scoreCol: { width: '19%', textAlign: 'right' },
    changeCol: { width: '20%', textAlign: 'right' },
    singleScoreCol: { maxWidth: '50%', textAlign: 'right' },
  });
}
