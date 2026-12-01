import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StatusBar, StyleSheet,
  Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { schoolColorWithAlpha } from '../../src/constants/schoolConfig';
import { Radii, Spacing, Surfaces, Typography } from '../../src/theme/themes';
import { leaveDays, formatLeaveDays as durationLabel, halfDayDescription, type HalfDayPeriod } from '../../src/utils/leaveDuration';
import { useFeatures } from '../../src/hooks/useFeatures';
import type { SchoolTheme } from '../../src/theme/types';
import AppDatePicker, { parseYMD, toYMD } from '../../src/components/AppDatePicker';
import AppTextInput from '../../src/components/AppTextInput';
import KeyboardAwareScreen from '../../components/keyboard/KeyboardAwareScreen';
import StaffHeader from '../../src/components/StaffHeader';
import ViewAsBanner from '../../src/components/ViewAsBanner';
import { TourTarget } from '../../src/features/app-tour';
import { useAccountsWebChrome } from '../../src/contexts/AccountsWebChromeContext';
import { useAuth } from '../../src/hooks/useAuth';
import { useEffectiveStaffId } from '../../src/hooks/useEffectiveStaffId';
import { useTheme } from '../../src/hooks/useTheme';
import { LeaveService, type LeaveApplication } from '../../src/services/commonServices';

const REASON_MAX = 280;
const TYPES = [
  { code: 'sick', label: 'Sick Leave', short: 'Sick', icon: 'medkit-outline' },
  { code: 'casual', label: 'Casual Leave', short: 'Casual', icon: 'sunny-outline' },
  { code: 'other', label: 'Emergency', short: 'Emergency', icon: 'flash-outline' },
] as const;
type LeaveCode = typeof TYPES[number]['code'];
type Filter = 'all' | 'pending' | 'approved' | 'rejected';
type Palette = ReturnType<typeof palette>;
const STATUS = {
  pending: { label: 'Pending', icon: 'time-outline', light: '#8A5B16', dark: '#EDC879', fill: '#FBF1DB', darkFill: '#352D1E' },
  approved: { label: 'Approved', icon: 'checkmark-circle-outline', light: '#176B53', dark: '#84D6B6', fill: '#E9F5EE', darkFill: '#18372F' },
  rejected: { label: 'Rejected', icon: 'close-circle-outline', light: '#A23F43', dark: '#F0A1A7', fill: '#FCECEE', darkFill: '#3C242D' },
} as const;

function palette(theme: SchoolTheme, dark: boolean) {
  return {
    background: theme.colors.background,
    card: theme.colors.card,
    inset: dark ? Surfaces.dark.muted : Surfaces.light.tinted,
    text: theme.colors.textStrong,
    muted: theme.colors.textSecondary,
    border: theme.colors.border,
    accent: theme.colors.primary,
    onAccent: dark ? Surfaces.dark.base : Surfaces.light.raised,
    accentFill: schoolColorWithAlpha(theme.colors.primary, dark ? 0.18 : 0.07),
    error: theme.colors.danger,
    errorFill: theme.colors.alertBgDanger,
  };
}
function dateLabel(value: string) {
  return parseYMD(value.slice(0, 10)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
function period(start: string, end: string) {
  return start === end ? dateLabel(start) : `${dateLabel(start)} – ${dateLabel(end)}`;
}
function timestamp(value?: string | null) {
  return value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}
function leaveLabel(code: string) { return TYPES.find(type => type.code === code)?.label || code.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase()); }

function Button({ label, onPress, disabled, secondary, icon, colors, busy }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name']; colors: Palette; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, busy: !!busy }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, { backgroundColor: secondary ? colors.card : colors.accent, borderColor: secondary ? colors.border : colors.accent, opacity: disabled ? 0.5 : pressed ? 0.8 : 1, transform: [{ scale: pressed && !disabled ? 0.98 : 1 }] }]}>
    {busy ? <ActivityIndicator color={colors.onAccent} size="small" /> : icon && <Ionicons name={icon} size={18} color={secondary ? colors.text : colors.onAccent} />}
    <Text style={[styles.buttonText, { color: secondary ? colors.text : colors.onAccent }]}>{label}</Text>
  </Pressable>;
}
function SectionTitle({ title, colors, children }: { title: string; colors: Palette; children?: React.ReactNode }) {
  return <View style={styles.sectionHeading}><Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>{title}</Text>{children}</View>;
}
function StatusBadge({ status, dark }: { status: LeaveApplication['status']; dark: boolean }) {
  const cfg = STATUS[status as keyof typeof STATUS] || STATUS.pending;
  const color = dark ? cfg.dark : cfg.light;
  return <View style={[styles.status, { backgroundColor: dark ? cfg.darkFill : cfg.fill }]}>
    <Ionicons name={cfg.icon} size={14} color={color} /><Text style={[styles.statusText, { color }]}>{cfg.label}</Text>
  </View>;
}
function HistoryCard({ item, colors, dark, expanded, onToggle }: { item: LeaveApplication; colors: Palette; dark: boolean; expanded: boolean; onToggle: () => void }) {
  const days = leaveDays(item.start_date, item.end_date, item.half_day);
  const halfDayDetail = halfDayDescription(item);
  return <View style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
    <View style={styles.historyTop}><Text style={[styles.historyType, { color: colors.text }]}>{leaveLabel(item.leave_type)}</Text><StatusBadge status={item.status} dark={dark} /></View>
    <View style={styles.historyDates}><Ionicons name="calendar-outline" size={16} color={colors.accent} /><Text style={[styles.bodyText, styles.flex, { color: colors.text }]}>{period(item.start_date.slice(0, 10), item.end_date.slice(0, 10))}</Text></View>
    <Text style={[styles.helper, { color: colors.muted }]}>{durationLabel(days)}{item.created_at ? `  ·  Applied ${timestamp(item.created_at)}` : ''}</Text>
    {!!halfDayDetail && <Text style={[styles.helper, { color: colors.accent }]}>{halfDayDetail}</Text>}
    <Text numberOfLines={expanded ? undefined : 2} style={[styles.historyReason, { color: colors.muted }]}>{item.reason}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? 'Hide' : 'View'} details for ${leaveLabel(item.leave_type)}, ${dateLabel(item.start_date)}`}
      accessibilityState={{ expanded }} onPress={onToggle} style={({ pressed }) => [styles.disclosure, { borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.linkText, { color: colors.accent }]}>{expanded ? 'Hide details' : 'View details'}</Text><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accent} />
    </Pressable>
    {expanded && <View style={[styles.review, { backgroundColor: colors.inset }]}>
      <Text style={[styles.smallHeading, { color: colors.text }]}>{item.status === 'pending' ? 'Awaiting review' : 'Review details'}</Text>
      <Text style={[styles.helper, { color: colors.muted }]}>{item.status === 'pending' ? 'Your request has been sent for review. Check here for the decision.' : `${item.reviewed_by_name ? `Reviewed by ${item.reviewed_by_name}` : STATUS[item.status as keyof typeof STATUS]?.label || item.status}${item.reviewed_at ? ` · ${timestamp(item.reviewed_at)}` : ''}`}</Text>
      {!!item.review_remarks && <Text style={[styles.bodyText, { color: colors.text, marginTop: 8 }]}>{item.review_remarks}</Text>}
    </View>}
  </View>;
}

export default function ApplyLeave({ embedded = false }: { embedded?: boolean } = {}) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { shellActive } = useAccountsWebChrome();
  const { user } = useAuth();
  const { isViewingAsAdmin, viewAsName } = useEffectiveStaffId();
  const { width, fontScale } = useWindowDimensions();
  const colors = palette(theme, isDark);
  const wide = width >= 1100;
  const compact = width < 768;
  const narrow = width < 360 || fontScale > 1.2;
  const [tab, setTab] = useState<'request' | 'history'>('request');
  const [type, setType] = useState<LeaveCode>('sick');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [halfDaySelected, setHalfDay] = useState(false);
  const [halfDayDate, setHalfDayDate] = useState('');
  const [halfDayPeriod, setHalfDayPeriod] = useState<HalfDayPeriod | ''>('');
  const [reason, setReason] = useState('');
  const [reasonFocused, setReasonFocused] = useState(false);
  const [errors, setErrors] = useState<{ dates?: string; halfDay?: string; reason?: string }>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [leaves, setLeaves] = useState<LeaveApplication[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ label: string; dates: string; days: string; halfDayDetail: string } | null>(null);
  const submissionLock = useRef(false);
  const fetchId = useRef(0);
  const reasonInput = useRef<TextInput>(null);
  const scroll = useRef<ScrollView>(null);
  const datesY = useRef(0);
  const datesValid = !!fromDate && !!toDate && toDate >= fromDate;
  const sameDay = !!fromDate && fromDate === toDate;
  const { isEnabled } = useFeatures();
  const canSelectHalfDay = sameDay || isEnabled('leave_mixed_days');
  const halfDay = halfDaySelected && canSelectHalfDay;
  const days = leaveDays(fromDate, toDate, halfDay);
  const effectiveHalfDate = sameDay ? fromDate : halfDayDate;
  const halfDayDetail = halfDayDescription({ start_date: fromDate, half_day: halfDay, half_day_date: effectiveHalfDate, half_day_period: halfDayPeriod });

  useEffect(() => {
    if (!datesValid) { setHalfDayDate(''); return; }
    setHalfDayDate(previous => previous >= fromDate && previous <= toDate ? previous : toDate);
  }, [datesValid, fromDate, toDate]);
  const activeType = TYPES.find(value => value.code === type)!;
  const userId = user?.userId;

  const loadLeaves = useCallback(async () => {
    const id = ++fetchId.current;
    if (!userId) { setLeaves([]); setFetching(false); return; }
    setFetching(true);
    setHistoryError(false);
    try {
      const rows = await LeaveService.getAll({ limit: 100 });
      if (id === fetchId.current) setLeaves(rows);
    } catch {
      if (id === fetchId.current) setHistoryError(true);
    } finally {
      if (id === fetchId.current) setFetching(false);
    }
  }, [userId]);
  useEffect(() => {
    setLeaves([]);
    void loadLeaves();
    return () => { fetchId.current += 1; };
  }, [loadLeaves]);
  const counts = useMemo(() => ({
    all: leaves.length,
    pending: leaves.filter(value => value.status === 'pending').length,
    approved: leaves.filter(value => value.status === 'approved').length,
    rejected: leaves.filter(value => value.status === 'rejected').length,
  }), [leaves]);
  const filteredLeaves = useMemo(() => filter === 'all' ? leaves : leaves.filter(value => value.status === filter), [filter, leaves]);
  const switchTab = (next: 'request' | 'history') => { setTab(next); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const changeFrom = (value: string) => {
    setFromDate(value);
    if (!toDate || toDate < value) setToDate(value);
    setErrors(previous => ({ ...previous, dates: undefined, halfDay: undefined })); setSubmitError('');
  };
  const changeTo = (value: string) => {
    setToDate(value);
    setErrors(previous => ({ ...previous, dates: undefined, halfDay: undefined })); setSubmitError('');
  };
  const quickDate = (tomorrow: boolean) => {
    const date = new Date();
    if (tomorrow) date.setDate(date.getDate() + 1);
    const value = toYMD(date);
    setFromDate(value); setToDate(value); setErrors(previous => ({ ...previous, dates: undefined, halfDay: undefined })); setSubmitError('');
  };
  const submit = async () => {
    if (submissionLock.current) return;
    const nextErrors: typeof errors = {};
    if (!fromDate || !toDate) nextErrors.dates = 'Choose a start and end date for your leave.';
    else if (!datesValid) nextErrors.dates = 'End date must be on or after the start date.';
    if (halfDay && datesValid && (!effectiveHalfDate || effectiveHalfDate < fromDate || effectiveHalfDate > toDate)) nextErrors.halfDay = 'Choose the half-day date within your leave dates.';
    else if (halfDay && !halfDayPeriod) nextErrors.halfDay = 'Choose morning or afternoon for your half-day leave.';
    if (reason.trim().length < 3) nextErrors.reason = 'Please add a short reason (at least 3 characters).';
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length) {
      if (nextErrors.dates || nextErrors.halfDay) scroll.current?.scrollTo({ y: datesY.current, animated: true });
      else reasonInput.current?.focus();
      return;
    }
    if (!userId) { setSubmitError('Your session is unavailable. Please sign in again to submit.'); return; }
    submissionLock.current = true;
    setLoading(true);
    try {
      await LeaveService.create({ leave_type: type, start_date: fromDate, end_date: toDate, half_day: halfDay, ...(halfDay ? { half_day_date: effectiveHalfDate, half_day_period: halfDayPeriod as HalfDayPeriod } : {}), reason: reason.trim() });
      setSuccess({ label: activeType.label, dates: period(fromDate, toDate), days: durationLabel(days), halfDayDetail });
      setReason(''); setFromDate(''); setToDate(''); setHalfDay(false); setHalfDayDate(''); setHalfDayPeriod(''); setFilter('pending');
      scroll.current?.scrollTo({ y: 0, animated: true });
      await loadLeaves();
    } catch (error: any) {
      const message = error?.response?.data?.error;
      setSubmitError(typeof message === 'string' ? message : 'We couldn’t submit your request. Your details are saved here. Please try again.');
    } finally { submissionLock.current = false; setLoading(false); }
  };

  const summary = <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
    <View style={styles.row}><View style={[styles.summaryIcon, { backgroundColor: colors.accentFill }]}><Ionicons name="calendar-clear-outline" size={21} color={colors.accent} /></View><Text style={[styles.smallHeading, { color: colors.text }]}>Request summary</Text></View>
    <Text style={[styles.summaryDays, { color: colors.text }]}>{datesValid ? durationLabel(days) : 'Select dates'}</Text>
    <Text style={[styles.bodyText, { color: colors.muted }]}>{datesValid ? period(fromDate, toDate) : 'Choose your dates to see the details here.'}</Text>
    <View style={[styles.summaryLine, { borderTopColor: colors.border }]}><Text style={[styles.helper, { color: colors.muted }]}>Leave type</Text><Text style={[styles.smallHeading, { color: colors.text }]}>{activeType.label}</Text></View>
    <View style={styles.summaryLinePlain}><Text style={[styles.helper, { color: colors.muted }]}>Duration</Text><Text style={[styles.smallHeading, { color: colors.text }]}>{halfDay ? 'Includes half day' : 'Full days'}</Text></View>
    {!!halfDayDetail && <Text style={[styles.helper, { color: colors.accent, marginTop: Spacing.xs }]}>{halfDayDetail}</Text>}
    <View style={[styles.note, { backgroundColor: colors.accentFill }]}><Ionicons name="information-circle-outline" size={19} color={colors.accent} /><Text style={[styles.helper, styles.flex, { color: colors.accent }]}>Your request will be sent for review. You can follow its status in My applications.</Text></View>
  </View>;

  return <TourTarget id="screen.staff-leaves.overview" native><View style={[styles.screen, { backgroundColor: colors.background }]}>
    <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    {!embedded && !shellActive && <StaffHeader title="Apply Leave" showBackButton minimal={compact} />}
    {!embedded && isViewingAsAdmin && <ViewAsBanner name={viewAsName} />}
    <TourTarget id="screen.staff-leaves.workspace" style={styles.flex}><KeyboardAwareScreen variant="scroll" scrollViewRef={scroll} contentContainerStyle={[styles.scroll, compact && styles.scrollCompact]} bottomOffset={24} extraScrollPadding={0}>
      <View style={styles.container}>
        <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: colors.border }]}>
          {([{ key: 'request', label: 'New request' }, { key: 'history', label: 'My applications' }] as const).map(item => <Pressable key={item.key} accessibilityRole="tab" aria-selected={tab === item.key} accessibilityState={{ selected: tab === item.key }} onPress={() => switchTab(item.key)}
            style={({ pressed }) => [styles.tab, { backgroundColor: tab === item.key ? colors.card : 'transparent', opacity: pressed ? 0.7 : 1 }]}>
            <Text style={[styles.tabText, { color: tab === item.key ? colors.accent : colors.muted }]}>{item.label}</Text>
            {item.key === 'history' && counts.all > 0 && <View style={[styles.tabCount, { backgroundColor: colors.inset }]}><Text style={[styles.statusText, { color: colors.muted }]}>{counts.all}</Text></View>}
          </Pressable>)}
        </View>

        {tab === 'request' ? success ? <View accessibilityLiveRegion="polite" style={[styles.success, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.successIcon, { backgroundColor: colors.accentFill }]}><Ionicons name="checkmark" size={34} color={colors.accent} /></View>
          <Text accessibilityRole="header" style={[styles.successTitle, { color: colors.text }]}>Request submitted</Text>
          <Text style={[styles.successDescription, { color: colors.muted }]}>Your leave request has been sent for review.</Text>
          <View style={[styles.successReceipt, { backgroundColor: colors.inset }]}><Text style={[styles.smallHeading, { color: colors.text }]}>{success.label} · {success.days}</Text><Text style={[styles.bodyText, { color: colors.muted }]}>{success.dates}</Text>{!!success.halfDayDetail && <Text style={[styles.helper, { color: colors.accent }]}>{success.halfDayDetail}</Text>}<StatusBadge status="pending" dark={isDark} /></View>
          <View style={styles.successActions}><Button label="View application" icon="file-tray-outline" onPress={() => switchTab('history')} colors={colors} /><Button label="Make another request" secondary onPress={() => { setSuccess(null); setType('sick'); }} colors={colors} /></View>
        </View> : <View style={[styles.contentColumns, wide && styles.contentColumnsWide]}>
          <View style={[styles.form, compact && styles.formCompact, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.section}>
              <SectionTitle title="Leave type" colors={colors} />
              <View accessibilityRole="radiogroup" accessibilityLabel="Leave type" style={[styles.typeChoices, narrow && styles.typeChoicesStacked]}>{TYPES.map(item => {
                const selected = type === item.code;
                return <Pressable key={item.code} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={selected} accessibilityState={{ checked: selected, disabled: loading }} disabled={loading} onPress={() => setType(item.code)}
                  style={({ pressed }) => [styles.typeCard, narrow && styles.typeCardStacked, { borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentFill : colors.card, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                  <Ionicons name={item.icon} size={24} color={selected ? colors.accent : colors.muted} />
                  <Text style={[styles.typeLabel, { color: selected ? colors.accent : colors.text }]}>{narrow ? item.label : item.short}</Text>
                  <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={selected ? colors.accent : colors.muted} style={narrow ? styles.typeCheckStacked : styles.typeCheck} />
                </Pressable>;
              })}</View>
            </View>
            <View onLayout={event => { datesY.current = event.nativeEvent.layout.y; }} style={[styles.section, styles.separated, { borderTopColor: colors.border }]}>
              <SectionTitle title="Dates" colors={colors}>
              <View style={styles.quickDates}>{['Today', 'Tomorrow'].map((label, index) => <Pressable key={label} disabled={loading} accessibilityRole="button" accessibilityLabel={`Set leave dates to ${label.toLowerCase()}`} onPress={() => quickDate(index === 1)} style={({ pressed }) => [styles.quickDate, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}><Text style={[styles.linkText, { color: colors.accent }]}>{label}</Text></Pressable>)}</View></SectionTitle>
              <View style={[styles.dateRow, narrow && { flexDirection: 'column' }]}>
                <AppDatePicker label="Start date" value={fromDate} onChange={changeFrom} disabled={loading} isDark={isDark} accentColor={colors.accent} placeholderColor={colors.muted} textColor={colors.text} showSelectedBadge={false} containerStyle={narrow ? styles.dateFieldStacked : styles.flex} labelStyle={{ color: colors.muted, fontWeight: '600' }} wrapperStyle={{ backgroundColor: colors.inset, borderColor: errors.dates ? colors.error : colors.border, borderRadius: 12, minHeight: 52 }} />
                <AppDatePicker label="End date" value={toDate} onChange={changeTo} disabled={loading} minimumDate={fromDate || undefined} isDark={isDark} accentColor={colors.accent} placeholderColor={colors.muted} textColor={colors.text} showSelectedBadge={false} containerStyle={narrow ? styles.dateFieldStacked : styles.flex} labelStyle={{ color: colors.muted, fontWeight: '600' }} wrapperStyle={{ backgroundColor: colors.inset, borderColor: errors.dates ? colors.error : colors.border, borderRadius: 12, minHeight: 52 }} />
              </View>
              {!!errors.dates && <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.error }]}>{errors.dates}</Text>}
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Duration</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Leave duration" style={[styles.duration, { backgroundColor: colors.inset, borderColor: colors.border }]}>
                {([{ value: false, label: sameDay ? 'Full day' : 'Full days' }, { value: true, label: sameDay ? 'Half day' : 'Includes half day' }] as const).filter(item => !item.value || canSelectHalfDay).map(item => <Pressable key={String(item.value)} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={halfDay === item.value} accessibilityState={{ checked: halfDay === item.value, disabled: loading }} disabled={loading} onPress={() => { setHalfDay(item.value); setErrors(previous => ({ ...previous, halfDay: undefined })); setSubmitError(''); if (!item.value) setHalfDayPeriod(''); }} style={({ pressed }) => [styles.durationOption, { backgroundColor: halfDay === item.value ? colors.card : 'transparent', borderColor: halfDay === item.value ? colors.border : 'transparent', opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                  <Text style={[styles.smallHeading, styles.durationLabel, { color: halfDay === item.value ? colors.accent : colors.muted }]}>{item.label}</Text>
                </Pressable>)}
              </View>
              {halfDay && <Animated.View entering={FadeIn.duration(180)} style={[styles.halfDayDetails, { borderColor: errors.halfDay ? colors.error : colors.border, backgroundColor: colors.inset }]}>
                {!sameDay && <AppDatePicker label="Half-day date" value={halfDayDate} onChange={value => { setHalfDayDate(value); setErrors(previous => ({ ...previous, halfDay: undefined })); setSubmitError(''); }} disabled={loading} minimumDate={fromDate || undefined} maximumDate={toDate || undefined} isDark={isDark} accentColor={colors.accent} textColor={colors.text} placeholderColor={colors.muted} labelStyle={{ color: colors.muted, fontWeight: '600' }} wrapperStyle={{ borderColor: colors.border, backgroundColor: colors.card, borderRadius: Radii.md, minHeight: 48 }} />}
                <Text style={[styles.smallHeading, { color: colors.text }]}>Which half will you be away?</Text>
                <View accessibilityRole="radiogroup" accessibilityLabel="Half-day session" style={[styles.sessionChoices, fontScale > 1.2 && styles.typeChoicesStacked]}>
                  {([{ value: 'morning', label: 'Morning', hint: 'First half', icon: 'partly-sunny-outline' }, { value: 'afternoon', label: 'Afternoon', hint: 'Second half', icon: 'sunny-outline' }] as const).map(item => <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={`${item.label} leave`} aria-checked={halfDayPeriod === item.value} accessibilityState={{ checked: halfDayPeriod === item.value, disabled: loading }} disabled={loading} onPress={() => { setHalfDayPeriod(item.value); setErrors(previous => ({ ...previous, halfDay: undefined })); setSubmitError(''); }} style={({ pressed }) => [styles.sessionOption, fontScale > 1.2 && styles.sessionOptionStacked, { borderColor: halfDayPeriod === item.value ? colors.accent : colors.border, backgroundColor: halfDayPeriod === item.value ? colors.accentFill : colors.card, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                    <View style={styles.sessionTop}><Ionicons name={item.icon} size={20} color={halfDayPeriod === item.value ? colors.accent : colors.muted} /><Ionicons name={halfDayPeriod === item.value ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={halfDayPeriod === item.value ? colors.accent : colors.muted} /></View>
                    <Text style={[styles.smallHeading, { color: halfDayPeriod === item.value ? colors.accent : colors.text }]}>{item.label}</Text>
                    <Text style={[styles.helper, { color: colors.muted }]}>{item.hint}</Text>
                  </Pressable>)}
                </View>
                {datesValid && <Text style={[styles.helper, { color: colors.muted }]}>{sameDay ? 'Only the selected half is leave.' : `${durationLabel(days)} total. All other selected dates are full days.`}</Text>}
              </Animated.View>}
              {!!errors.halfDay && <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.error }]}>{errors.halfDay}</Text>}
              {datesValid && <View accessibilityLiveRegion="polite" style={[styles.dateSummary, { backgroundColor: colors.accentFill }]}><Ionicons name="checkmark-circle-outline" size={18} color={colors.accent} /><Text style={[styles.helper, styles.flex, { color: colors.accent }]}>{durationLabel(days)} of leave · {period(fromDate, toDate)}{halfDayDetail ? `\n${halfDayDetail}` : ''}</Text></View>}
            </View>
            <View style={[styles.section, styles.separated, { borderTopColor: colors.border }]}>
              <SectionTitle title="Reason" colors={colors} />
              <AppTextInput ref={reasonInput} accessibilityLabel="Reason for leave" editable={!loading} multiline maxLength={REASON_MAX} textAlignVertical="top" placeholder="Briefly explain why you need leave" placeholderTextColor={colors.muted} value={reason} onFocus={() => setReasonFocused(true)} onBlur={() => setReasonFocused(false)} onChangeText={value => { setReason(value); setErrors(previous => ({ ...previous, reason: undefined })); setSubmitError(''); }}
                style={[styles.reasonInput, { backgroundColor: colors.inset, color: colors.text, borderColor: errors.reason ? colors.error : reasonFocused ? colors.accent : colors.border }]} />
              <View style={styles.reasonMeta}><Text accessibilityLiveRegion="polite" style={[styles.helper, styles.flex, { color: errors.reason ? colors.error : colors.muted }]}>{errors.reason || ''}</Text><Text style={[styles.counter, { color: colors.muted }]}>{reason.length}/{REASON_MAX}</Text></View>
            </View>
            {!!submitError && <View accessibilityRole="alert" style={[styles.errorBanner, { backgroundColor: colors.errorFill }]}><Ionicons name="alert-circle-outline" size={20} color={colors.error} /><Text style={[styles.bodyText, styles.flex, { color: colors.error }]}>{submitError}</Text></View>}
            {!compact && <View style={[styles.formFooter, { borderTopColor: colors.border }]}>
              <Button label={loading ? 'Submitting request…' : 'Submit request'} busy={loading} disabled={loading} icon="arrow-forward" onPress={() => { void submit(); }} colors={colors} />
            </View>}
          </View>
          {wide && <View style={styles.aside}>{summary}</View>}
        </View> : <View>
          <View style={styles.historyHeading}><View style={styles.flex}><Text accessibilityRole="header" style={[styles.formTitle, { color: colors.text }]}>My applications</Text><Text style={[styles.bodyText, { color: colors.muted }]}>Your recent requests and review updates.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Refresh applications" disabled={fetching} onPress={() => { void loadLeaves(); }} style={[styles.refresh, { borderColor: colors.border, backgroundColor: colors.card }]}>{fetching ? <ActivityIndicator size="small" color={colors.accent} /> : <Ionicons name="refresh-outline" size={20} color={colors.accent} />}</Pressable></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {(['all', 'pending', 'approved', 'rejected'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: filter === value }} onPress={() => setFilter(value)} style={({ pressed }) => [styles.filter, { borderColor: filter === value ? colors.accent : colors.border, backgroundColor: filter === value ? colors.accentFill : colors.card, opacity: pressed ? 0.7 : 1 }]}><Text style={[styles.smallHeading, { color: filter === value ? colors.accent : colors.muted }]}>{value === 'all' ? 'All' : STATUS[value].label} {counts[value]}</Text></Pressable>)}
          </ScrollView>
          {historyError && <View accessibilityRole="alert" style={[styles.errorBanner, { backgroundColor: colors.errorFill }]}><View style={styles.flex}><Text style={[styles.smallHeading, { color: colors.error }]}>Couldn’t refresh applications</Text><Text style={[styles.helper, { color: colors.error }]}>{leaves.length ? 'Your last loaded requests are shown below.' : 'Please try again to see your requests.'}</Text></View><Pressable accessibilityRole="button" onPress={() => { void loadLeaves(); }}><Text style={[styles.linkText, { color: colors.error }]}>Retry</Text></Pressable></View>}
          {fetching && !leaves.length ? <View style={styles.empty}><ActivityIndicator color={colors.accent} /><Text style={[styles.bodyText, { color: colors.muted }]}>Loading applications…</Text></View> : (!historyError || leaves.length > 0) && !filteredLeaves.length ? <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.accentFill }]}><Ionicons name="file-tray-outline" size={30} color={colors.accent} /></View><Text style={[styles.sectionTitle, { color: colors.text }]}>{leaves.length ? `No ${filter} requests` : 'Your time off starts here'}</Text><Text style={[styles.emptyDescription, { color: colors.muted }]}>{leaves.length ? 'Choose another filter to see more applications.' : 'Once you send your first request, you can follow its progress right here.'}</Text>
            <Button label={leaves.length ? 'Show all applications' : 'Create a request'} onPress={() => leaves.length ? setFilter('all') : switchTab('request')} colors={colors} secondary />
          </View> : <View style={styles.historyList}>{filteredLeaves.map(item => <HistoryCard key={item.id} item={item} colors={colors} dark={isDark} expanded={expandedId === item.id} onToggle={() => setExpandedId(previous => previous === item.id ? null : item.id)} />)}</View>}
        </View>}
      </View>
    </KeyboardAwareScreen></TourTarget>
    {compact && tab === 'request' && !success && <View testID="leave-mobile-submit" style={[styles.mobileFooter, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.sm) }]}>
      <View style={styles.mobileSummary} accessibilityLiveRegion="polite">
        <Text style={[styles.smallHeading, { color: colors.text }]}>{datesValid ? `${activeType.label} · ${durationLabel(days)}` : 'Select your leave dates'}</Text>
        <Text style={[styles.helper, { color: colors.muted }]}>{halfDayDetail || (halfDay && !halfDayPeriod ? 'Choose morning or afternoon' : 'Approval required')}</Text>
      </View>
      <Button label={loading ? 'Submitting request…' : 'Submit request'} busy={loading} disabled={loading} icon="arrow-forward" onPress={() => { void submit(); }} colors={colors} />
    </View>}
  </View></TourTarget>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  screen: { flex: 1 },
  scroll: { padding: Spacing.lg, paddingBottom: Spacing.lg },
  scrollCompact: { padding: Spacing.md, paddingBottom: Spacing.lg },
  container: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabs: { flexDirection: 'row', padding: Spacing.xxs, borderRadius: Radii.lg, marginBottom: Spacing.md, gap: Spacing.xxs, width: '100%', maxWidth: 460 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: Spacing.sm, borderRadius: Radii.md, minHeight: 44 },
  tabText: { fontSize: 14, fontWeight: '700' },
  tabCount: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  contentColumns: { gap: 22 },
  contentColumnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  form: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, borderWidth: 1, borderRadius: Radii.xl, overflow: 'hidden' },
  formCompact: { flexGrow: 0, flexShrink: 0 },
  formTitle: { ...Typography.subheading },
  bodyText: { fontSize: 14, lineHeight: 22 },
  section: { padding: Spacing.md },
  separated: { borderTopWidth: 1 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.xs, marginBottom: Spacing.sm },
  dateFieldStacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minWidth: 0 },
  sectionTitle: { ...Typography.title, marginBottom: Spacing.sm },
  helper: { fontSize: 12, lineHeight: 19 },
  typeChoices: { flexDirection: 'row', gap: Spacing.xs },
  typeChoicesStacked: { flexDirection: 'column' },
  typeCard: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, minHeight: 100, padding: Spacing.sm, paddingTop: Spacing.lg, borderWidth: 1, borderRadius: Radii.lg, gap: Spacing.xs, alignItems: 'center', justifyContent: 'center' },
  typeCardStacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minHeight: 60, padding: Spacing.md, flexDirection: 'row', justifyContent: 'flex-start', gap: Spacing.sm },
  typeLabel: { ...Typography.caption, fontWeight: '600' },
  typeCheck: { position: 'absolute', top: Spacing.xs, right: Spacing.xs },
  typeCheckStacked: { marginLeft: 'auto' },
  quickDates: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  quickDate: { paddingHorizontal: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1 },
  linkText: { fontSize: 12, fontWeight: '700' },
  dateRow: { flexDirection: 'row', gap: 12 },
  fieldLabel: { ...Typography.caption, fontWeight: '600', marginTop: Spacing.md, marginBottom: Spacing.xs },
  halfDayDetails: { marginTop: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderRadius: Radii.lg, gap: Spacing.sm },
  sessionChoices: { flexDirection: 'row', gap: Spacing.xs },
  sessionOption: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, padding: Spacing.sm, borderWidth: 1, borderRadius: Radii.md, gap: Spacing.xxs },
  sessionOptionStacked: { flexBasis: 'auto' },
  sessionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.xxs },
  duration: { flexDirection: 'row', padding: 4, borderWidth: 1, borderRadius: 12, gap: 4 },
  durationLabel: { flexShrink: 1, textAlign: 'center' },
  durationOption: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, borderWidth: 1 },
  smallHeading: { fontSize: 13, fontWeight: '600', lineHeight: 20 },
  dateSummary: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 10, marginTop: 12 },
  reasonInput: { borderWidth: 1, borderRadius: 12, padding: 15, minHeight: 104, maxWidth: '100%', fontSize: 15, lineHeight: 23, marginBottom: 0, width: '100%' },
  mobileFooter: { borderTopWidth: 1, paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, gap: Spacing.xs },
  mobileSummary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.xxs },
  reasonMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 8 },
  counter: { fontSize: 11, lineHeight: 19, fontVariant: ['tabular-nums'] },
  errorText: { fontSize: 12, lineHeight: 19, marginTop: 8 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 20, padding: 14, borderRadius: 12 },
  formFooter: { borderTopWidth: 1, padding: 24, gap: 10 },
  button: { borderRadius: Radii.lg, minHeight: 52, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  aside: { width: 300, gap: 22 },
  summary: { borderRadius: 20, borderWidth: 1, padding: 24 },
  summaryIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  summaryDays: { fontSize: 27, fontWeight: '600', letterSpacing: -0.8, marginTop: 25, marginBottom: 6 },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, marginTop: 22, paddingTop: 18 },
  summaryLinePlain: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 10 },
  note: { flexDirection: 'row', gap: 8, padding: 14, borderRadius: 12, marginTop: 24 },
  success: { borderWidth: 1, borderRadius: 20, alignItems: 'center', padding: 30, gap: 12 },
  successIcon: { height: 72, width: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  successTitle: { fontSize: 26, fontWeight: '600', letterSpacing: -0.6, textAlign: 'center' },
  successDescription: { fontSize: 14, lineHeight: 22, textAlign: 'center' },
  successReceipt: { borderRadius: 14, padding: 20, gap: 10, alignItems: 'center', width: '100%', maxWidth: 460, marginVertical: 12 },
  successActions: { width: '100%', maxWidth: 350, gap: 10 },
  historyHeading: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  refresh: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 },
  filters: { gap: 8, paddingBottom: 18 },
  filter: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  historyList: { gap: 14 },
  historyCard: { borderWidth: 1, padding: 20, borderRadius: 16 },
  historyTop: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 14 },
  historyType: { fontSize: 16, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, alignSelf: 'flex-start' },
  statusText: { fontSize: 11, fontWeight: '600' },
  historyDates: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  historyReason: { fontSize: 13, lineHeight: 21, marginVertical: 14 },
  disclosure: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingTop: 12, minHeight: 44 },
  review: { padding: 14, gap: 6, borderRadius: 10, marginTop: 12 },
  empty: { padding: 32, borderRadius: 18, alignItems: 'center', gap: 16 },
  emptyIcon: { width: 66, height: 66, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emptyDescription: { fontSize: 14, lineHeight: 23, maxWidth: 340, textAlign: 'center' },
});
