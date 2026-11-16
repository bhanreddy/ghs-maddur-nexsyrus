import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../hooks/useTheme';
import type { AttendanceRecord } from '../../types/models';
import type { AttendanceDay, DisplayStatus } from '../../features/attendance-calendar/types';
import { getAttendancePalette } from '../../features/attendance-calendar/palette';
import { attendanceCopy } from '../../features/attendance-calendar/copy';
import { activityKind, formatDay } from '../../features/attendance-calendar/model';

export const attendanceDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const getAttendanceStatusColors = (dark: boolean): Record<string, string> => {
  const p = getAttendancePalette(dark);
  return { present: p.present.ink, absent: p.absent.ink, late: p.late.ink, half_day: p.half_day.ink, holiday: p.HOLIDAY.ink,
    leave: p.NOT_MARKED.ink, not_marked: p.NOT_MARKED.ink };
};
export const attendanceStatusColors = getAttendanceStatusColors(true);

interface Props {
  month: Date; selectedDate: string | null; records?: readonly AttendanceRecord[]; days?: AttendanceDay[];
  dateLocale: string; loading?: boolean; today?: string; onMonthChange: (month: Date) => void;
  onSelectDate: (date: string) => void; onChooseMonth?: () => void;
}
function ParentAttendanceCalendar({ month, selectedDate, records = [], days, dateLocale, loading, today = attendanceDateKey(new Date()), onMonthChange, onSelectDate, onChooseMonth }: Props) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const { i18n } = useTranslation();
  const c = attendanceCopy(i18n.language);
  const p = getAttendancePalette(theme.dark);
  const year = month.getFullYear(); const index = month.getMonth();
  const dayMap = useMemo(() => new Map(days?.map(d => [d.date, d])), [days]);
  const recordsByDate = useMemo(() => new Map(records.map(r => [r.attendance_date.slice(0, 10), r])), [records]);
  const count = Math.ceil((new Date(Date.UTC(year, index, 1)).getUTCDay() + new Date(Date.UTC(year, index + 1, 0)).getUTCDate()) / 7) * 7;
  const offset = new Date(Date.UTC(year, index, 1)).getUTCDay();
  const monthKey = `${year}-${String(index + 1).padStart(2, '0')}`;
  const legend: DisplayStatus[] = ['present', 'absent', 'half_day', ...(days ? ['NOT_MARKED' as const, 'HOLIDAY' as const] : records.some(r => r.status === 'late') ? ['late' as const] : [])];
  return <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border, padding: width < 400 ? 0 : 10 }]}>
    <View style={[styles.header, width < 400 && { paddingHorizontal: 6 }]}>
      <Pressable accessibilityRole={onChooseMonth ? 'button' : 'header'} accessibilityLabel={onChooseMonth ? c.selectMonth : undefined} onPress={onChooseMonth} disabled={!onChooseMonth} style={styles.monthTarget}>
        <Text style={[styles.month, { color: p.text }]} accessibilityLiveRegion="polite">{formatDay(`${monthKey}-01`, dateLocale, { month: 'long', year: 'numeric' })}</Text>
        {onChooseMonth && <Ionicons name="chevron-down" size={16} color={p.action} />}
      </Pressable>
      <View style={styles.navigation}>{([-1, 1] as const).map(direction => <Pressable key={direction} accessibilityRole="button" accessibilityLabel={direction < 0 ? c.previous : c.next}
        onPress={() => onMonthChange(new Date(year, index + direction, 1))} style={({ pressed }) => [styles.arrow, { backgroundColor: p.actionBg, opacity: pressed ? 0.7 : 1 }]}>
        <Ionicons name={direction < 0 ? 'chevron-back' : 'chevron-forward'} size={20} color={p.action} />
      </Pressable>)}</View>
    </View>
    <View style={styles.weekdays}>{Array.from({ length: 7 }, (_, i) => <Text key={i} style={[styles.weekday, { color: p.secondary }]}>{formatDay(`2026-11-0${i + 1}`, dateLocale, { weekday: 'short' })}</Text>)}</View>
    <View style={styles.grid} accessibilityState={{ busy: !!loading }}>
      {Array.from({ length: count }, (_, i) => {
        const date = new Date(Date.UTC(year, index, i - offset + 1)); const key = date.toISOString().slice(0, 10);
        const inMonth = key.startsWith(monthKey); const day = dayMap.get(key); const future = key > today;
        const raw = recordsByDate.get(key)?.status;
        const status: DisplayStatus = day?.attendance_display_status || (future ? 'UPCOMING' : raw === 'holiday' ? 'HOLIDAY' : raw || 'UNAVAILABLE');
        const selected = inMonth && key === selectedDate;
        const disabled = !inMonth || !!loading || future || day?.day_type === 'OUTSIDE_ENROLLMENT';
        const statusPalette = p[status];
        const events = day?.events || []; const kind = events[0] ? activityKind(events[0]) : null;
        const label = status === 'UNAVAILABLE' && !days ? c.noAttendance : c[status];
        return <View key={key} style={[styles.slot, width < 400 && { padding: 0 }]}><Pressable disabled={disabled} accessibilityRole="button"
          accessibilityState={{ selected, disabled }} accessibilityLabel={`${formatDay(key, dateLocale, { day: 'numeric', month: 'long', year: 'numeric' })}, ${label}${events.length ? `, ${events.length} ${c.activities}` : ''}`}
          onPress={() => onSelectDate(key)} style={({ pressed }) => [styles.day, { backgroundColor: inMonth ? statusPalette.bg : p.base,
            borderColor: selected ? p.action : 'transparent', opacity: !inMonth ? 0.45 : pressed ? 0.7 : 1 }]}>
          <Text style={[styles.number, { color: future || !inMonth ? p.UPCOMING.ink : p.text }, key === today && { textDecorationLine: 'underline', fontWeight: '800' }]}>{date.getUTCDate()}</Text>
          <View style={styles.markers}><Text accessibilityElementsHidden importantForAccessibility="no" style={[styles.symbol, { color: statusPalette.ink }]}>{inMonth ? statusPalette.symbol : ' '}</Text>
            {kind && <Text accessibilityElementsHidden importantForAccessibility="no" style={[styles.eventSymbol, { color: p[kind].ink }]}>{events.length > 1 ? `+${events.length}` : p[kind].symbol}</Text>}</View>
        </Pressable></View>;
      })}
    </View>
    <View style={styles.legend}>{legend.map(status => <View key={status} style={styles.legendItem}><Text style={{ color: p[status].ink, fontWeight: '700' }}>{p[status].symbol}</Text><Text style={[styles.legendText, { color: p.secondary }]}>{c[status]}</Text></View>)}</View>
    {days && <View style={styles.legend}>{(['EXAM', 'SCHOOL_EVENT'] as const).map(kind => <View key={kind} style={styles.legendItem}><Text style={{ color: p[kind].ink }}>{p[kind].symbol}</Text><Text style={[styles.legendText, { color: p.secondary }]}>{c[kind]}</Text></View>)}</View>}
  </View>;
}
export default memo(ParentAttendanceCalendar);
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, padding: 10 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  monthTarget: { minHeight: 48, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 }, month: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  navigation: { flexDirection: 'row', gap: 4 }, arrow: { minWidth: 44, minHeight: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  weekdays: { flexDirection: 'row', paddingBottom: 7 }, weekday: { width: '14.285714%', textAlign: 'center', fontSize: 11, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' }, slot: { width: '14.285714%', padding: 1 },
  day: { minHeight: 48, paddingVertical: 3, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }, number: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  markers: { minHeight: 17, flexDirection: 'row', gap: 2, alignItems: 'center', justifyContent: 'center' }, symbol: { fontSize: 13, fontWeight: '700' }, eventSymbol: { fontSize: 10, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 10 }, legendItem: { flexDirection: 'row', gap: 4, alignItems: 'center' }, legendText: { fontSize: 12, flexShrink: 1 },
});
