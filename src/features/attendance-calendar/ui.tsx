import { dateLanguage } from '../../config/language';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../hooks/useTheme';
import { attendanceCopy } from './copy';
import { getAttendancePalette } from './palette';
import { rate } from './model';
import type { AttendanceMetrics } from './types';

export function useAttendanceUI() {
  const { theme } = useTheme(); const { i18n } = useTranslation();
  return { p: getAttendancePalette(theme.dark), c: attendanceCopy(i18n.language), language: i18n.language,
    locale: dateLanguage(i18n.language) };
}
export function Card({ children }: { children: React.ReactNode }) {
  const { p } = useAttendanceUI();
  return <View style={[ui.card, { backgroundColor: p.surface, borderColor: p.border }]}>{children}</View>;
}
export function Heading({ children }: { children: React.ReactNode }) {
  const { p } = useAttendanceUI(); return <Text accessibilityRole="header" style={[ui.heading, { color: p.text }]}>{children}</Text>;
}
export function Body({ children, live = false }: { children: React.ReactNode; live?: boolean }) {
  const { p } = useAttendanceUI(); return <Text accessibilityLiveRegion={live ? 'polite' : undefined} style={[ui.body, { color: p.secondary }]}>{children}</Text>;
}
export function Action({ children, onPress, disabled, selected, label }: { children: React.ReactNode; onPress: () => void; disabled?: boolean; selected?: boolean; label?: string }) {
  const { p } = useAttendanceUI();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [ui.action, { backgroundColor: selected ? p.actionBg : p.surface, borderColor: selected ? p.action : p.border, opacity: disabled ? 0.55 : pressed ? 0.7 : 1 }]}>
    <Text style={[ui.actionText, { color: p.action }]}>{children}</Text>
  </Pressable>;
}
export function Summary({ metrics, title, compact = false }: { metrics: AttendanceMetrics; title: string; compact?: boolean }) {
  const { p, c } = useAttendanceUI();
  const items: [string, number][] = [[c.present, metrics.present], [c.absent, metrics.absent], [c.half_day, metrics.half_day],
    ...(metrics.late ? [[c.late, metrics.late] as [string, number]] : []), [c.pendingDays, metrics.not_marked], [c.holidays, metrics.holidays]];
  return <View style={ui.stack}>
    <View style={ui.between}><Heading>{title}</Heading><Text accessibilityLabel={`${c.percentage}: ${rate(metrics.attendance_percentage)}`} style={[ui.percentage, { color: p.action }]}>{rate(metrics.attendance_percentage)}</Text></View>
    <Body>{metrics.marked_days} {c.markedDays} · {metrics.not_marked} {c.pendingDays}</Body>
    <Text style={[ui.badge, { color: metrics.report_status === 'FINALIZED' ? p.present.ink : p.NOT_MARKED.ink, backgroundColor: metrics.report_status === 'FINALIZED' ? p.present.bg : p.NOT_MARKED.bg }]}>{c[metrics.report_status]}</Text>
    {!metrics.marked_days && <Body>{c.noData}</Body>}
    <View style={ui.wrap}>{items.map(([label, value]) => <View key={label} style={[ui.metric, { backgroundColor: p.base }]}><Text style={[ui.metricValue, { color: p.text }]}>{value}</Text><Body>{label}</Body></View>)}</View>
    {!compact && <><Body>{c.scheduled}: {metrics.scheduled_working_days} · {c.elapsed}: {metrics.elapsed_working_days} · {c.remaining}: {metrics.remaining_working_days}</Body>
      <Body>{c.formula}</Body></>}
    {!!metrics.conflicts && <Body>{c.conflict}</Body>}
  </View>;
}
export const ui = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 14 }, heading: { fontSize: 18, lineHeight: 26, fontWeight: '700', flexShrink: 1 },
  body: { fontSize: 14, lineHeight: 21, flexShrink: 1 }, action: { minHeight: 48, minWidth: 48, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 14, lineHeight: 21, fontWeight: '600', textAlign: 'center', flexShrink: 1 }, stack: { gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { padding: 12, borderRadius: 12, flexBasis: '45%', flexGrow: 1, gap: 3 }, metricValue: { fontSize: 24, fontWeight: '700' },
  percentage: { fontSize: 28, fontWeight: '700' }, badge: { fontSize: 12, lineHeight: 20, alignSelf: 'flex-start', fontWeight: '600', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
});
