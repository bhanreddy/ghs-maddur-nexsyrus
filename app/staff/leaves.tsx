import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StatusBar, StyleSheet,
  Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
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
  { code: 'sick', label: 'Sick Leave', short: 'Sick', hint: 'Health & recovery', icon: 'medkit-outline', color: '#16776D', soft: '#EAF5F1' },
  { code: 'casual', label: 'Casual Leave', short: 'Casual', hint: 'Personal time', icon: 'sunny-outline', color: '#526A9B', soft: '#EDF1FA' },
  { code: 'other', label: 'Emergency', short: 'Emergency', hint: 'Unexpected needs', icon: 'flash-outline', color: '#956A26', soft: '#FBF3E5' },
] as const;
type LeaveCode = typeof TYPES[number]['code'];
type Filter = 'all' | 'pending' | 'approved' | 'rejected';
type Palette = ReturnType<typeof palette>;
const STATUS = {
  pending: { label: 'Pending', icon: 'time-outline', light: '#8A5B16', dark: '#EDC879', fill: '#FBF1DB', darkFill: '#352D1E' },
  approved: { label: 'Approved', icon: 'checkmark-circle-outline', light: '#176B53', dark: '#84D6B6', fill: '#E9F5EE', darkFill: '#18372F' },
  rejected: { label: 'Rejected', icon: 'close-circle-outline', light: '#A23F43', dark: '#F0A1A7', fill: '#FCECEE', darkFill: '#3C242D' },
} as const;

function palette(dark: boolean) {
  return {
    background: dark ? '#0D1921' : '#F5F6F3',
    card: dark ? '#152731' : '#FFFFFF',
    inset: dark ? '#10212B' : '#F7F9F7',
    text: dark ? '#EBF3F1' : '#18313D',
    muted: dark ? '#A5B9C1' : '#60747D',
    border: dark ? '#2B414A' : '#DFE7E5',
    accent: dark ? '#87D8C7' : '#176F64',
    accentFill: dark ? '#1C3D3C' : '#EBF5F0',
    error: dark ? '#F0A1A7' : '#A23F43',
    errorFill: dark ? '#3C242D' : '#FCECEE',
  };
}
function daysBetween(start: string, end: string) {
  if (!start || !end || end < start) return 0;
  // Calendar dates, independent of daylight-saving or local timezone offsets.
  const utc = (value: string) => { const [y, m, d] = value.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((utc(end) - utc(start)) / 86400000) + 1;
}
function dateLabel(value: string) {
  return parseYMD(value.slice(0, 10)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
function period(start: string, end: string) {
  return start === end ? dateLabel(start) : `${dateLabel(start)} – ${dateLabel(end)}`;
}
function durationLabel(days: number) { return days === 0.5 ? 'Half day' : `${days} ${days === 1 ? 'day' : 'days'}`; }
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
    style={({ pressed }) => [styles.button, { backgroundColor: secondary ? colors.card : colors.accent, borderColor: secondary ? colors.border : colors.accent, opacity: disabled ? 0.6 : pressed ? 0.8 : 1 }]}>
    {busy ? <ActivityIndicator color={colors.background} size="small" /> : icon && <Ionicons name={icon} size={18} color={secondary ? colors.text : colors.background} />}
    <Text style={[styles.buttonText, { color: secondary ? colors.text : colors.background }]}>{label}</Text>
  </Pressable>;
}
function SectionTitle({ number, title, hint, colors }: { number: string; title: string; hint: string; colors: Palette }) {
  return <View style={styles.sectionHeading}>
    <View style={[styles.number, { backgroundColor: colors.accentFill }]}><Text style={[styles.numberText, { color: colors.accent }]}>{number}</Text></View>
    <View style={styles.flex}><Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text><Text style={[styles.helper, { color: colors.muted }]}>{hint}</Text></View>
  </View>;
}
function StatusBadge({ status, dark }: { status: LeaveApplication['status']; dark: boolean }) {
  const cfg = STATUS[status as keyof typeof STATUS] || STATUS.pending;
  const color = dark ? cfg.dark : cfg.light;
  return <View style={[styles.status, { backgroundColor: dark ? cfg.darkFill : cfg.fill }]}>
    <Ionicons name={cfg.icon} size={14} color={color} /><Text style={[styles.statusText, { color }]}>{cfg.label}</Text>
  </View>;
}
function HistoryCard({ item, colors, dark, expanded, onToggle }: { item: LeaveApplication; colors: Palette; dark: boolean; expanded: boolean; onToggle: () => void }) {
  const days = item.half_day ? 0.5 : daysBetween(item.start_date.slice(0, 10), item.end_date.slice(0, 10));
  return <View style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
    <View style={styles.historyTop}><Text style={[styles.historyType, { color: colors.text }]}>{leaveLabel(item.leave_type)}</Text><StatusBadge status={item.status} dark={dark} /></View>
    <View style={styles.historyDates}><Ionicons name="calendar-outline" size={16} color={colors.accent} /><Text style={[styles.bodyText, styles.flex, { color: colors.text }]}>{period(item.start_date.slice(0, 10), item.end_date.slice(0, 10))}</Text></View>
    <Text style={[styles.helper, { color: colors.muted }]}>{durationLabel(days)}{item.created_at ? `  ·  Applied ${timestamp(item.created_at)}` : ''}</Text>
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
  const { isDark } = useTheme();
  const { shellActive } = useAccountsWebChrome();
  const { user } = useAuth();
  const { isViewingAsAdmin, viewAsName } = useEffectiveStaffId();
  const { width } = useWindowDimensions();
  const colors = palette(isDark);
  const wide = width >= 1100;
  const compact = width < 480;
  const narrow = width < 360;
  const [tab, setTab] = useState<'request' | 'history'>('request');
  const [type, setType] = useState<LeaveCode>('sick');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonFocused, setReasonFocused] = useState(false);
  const [errors, setErrors] = useState<{ dates?: string; reason?: string }>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [leaves, setLeaves] = useState<LeaveApplication[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ label: string; dates: string; days: string } | null>(null);
  const submissionLock = useRef(false);
  const fetchId = useRef(0);
  const reasonInput = useRef<TextInput>(null);
  const scroll = useRef<ScrollView>(null);
  const datesValid = !!fromDate && !!toDate && toDate >= fromDate;
  const sameDay = !!fromDate && fromDate === toDate;
  const days = halfDay && sameDay ? 0.5 : daysBetween(fromDate, toDate);
  const activeType = TYPES.find(value => value.code === type)!;
  const formError = submitError || (errors.dates || errors.reason ? 'Please check your request. ' + [errors.dates, errors.reason].filter(Boolean).join(' ') : '');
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
    if (halfDay && toDate && value !== toDate) setHalfDay(false);
    setErrors(previous => ({ ...previous, dates: undefined })); setSubmitError('');
  };
  const changeTo = (value: string) => {
    setToDate(value);
    if (value !== fromDate) setHalfDay(false);
    setErrors(previous => ({ ...previous, dates: undefined })); setSubmitError('');
  };
  const quickDate = (tomorrow: boolean) => {
    const date = new Date();
    if (tomorrow) date.setDate(date.getDate() + 1);
    const value = toYMD(date);
    setFromDate(value); setToDate(value); setErrors(previous => ({ ...previous, dates: undefined })); setSubmitError('');
  };
  const submit = async () => {
    if (submissionLock.current) return;
    const nextErrors: typeof errors = {};
    if (!fromDate || !toDate) nextErrors.dates = 'Choose a start and end date for your leave.';
    else if (!datesValid) nextErrors.dates = 'End date must be on or after the start date.';
    if (reason.trim().length < 3) nextErrors.reason = 'Please add a short reason (at least 3 characters).';
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length) { if (!nextErrors.dates) reasonInput.current?.focus(); return; }
    if (!userId) { setSubmitError('Your session is unavailable. Please sign in again to submit.'); return; }
    submissionLock.current = true;
    setLoading(true);
    try {
      await LeaveService.create({ leave_type: type, start_date: fromDate, end_date: toDate, half_day: halfDay && sameDay, reason: reason.trim() });
      setSuccess({ label: activeType.label, dates: period(fromDate, toDate), days: durationLabel(days) });
      setReason(''); setFromDate(''); setToDate(''); setHalfDay(false); setFilter('pending');
      scroll.current?.scrollTo({ y: 0, animated: true });
      await loadLeaves();
    } catch (error: any) {
      const message = error?.response?.data?.error;
      setSubmitError(typeof message === 'string' ? message : 'We couldn’t submit your request. Your details are saved here. Please try again.');
    } finally { submissionLock.current = false; setLoading(false); }
  };

  const summary = <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
    <View style={styles.row}><View style={[styles.summaryIcon, { backgroundColor: colors.accentFill }]}><Ionicons name="calendar-clear-outline" size={21} color={colors.accent} /></View><Text style={[styles.smallHeading, { color: colors.text }]}>Request summary</Text></View>
    <Text style={[styles.summaryDays, { color: colors.text }]}>{datesValid ? durationLabel(days) : 'Your next pause'}</Text>
    <Text style={[styles.bodyText, { color: colors.muted }]}>{datesValid ? period(fromDate, toDate) : 'Choose your dates to see the details here.'}</Text>
    <View style={[styles.summaryLine, { borderTopColor: colors.border }]}><Text style={[styles.helper, { color: colors.muted }]}>Leave type</Text><Text style={[styles.smallHeading, { color: colors.text }]}>{activeType.label}</Text></View>
    <View style={styles.summaryLinePlain}><Text style={[styles.helper, { color: colors.muted }]}>Duration</Text><Text style={[styles.smallHeading, { color: colors.text }]}>{halfDay && sameDay ? 'Half day' : 'Full day'}</Text></View>
    <View style={[styles.note, { backgroundColor: colors.accentFill }]}><Ionicons name="information-circle-outline" size={19} color={colors.accent} /><Text style={[styles.helper, styles.flex, { color: colors.accent }]}>Your request will be sent for review. You can follow its status in My applications.</Text></View>
  </View>;

  return <TourTarget id="screen.staff-leaves.overview" native><View style={[styles.screen, { backgroundColor: colors.background }]}>
    <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    {!embedded && !shellActive && <StaffHeader title="Apply Leave" showBackButton />}
    {!embedded && isViewingAsAdmin && <ViewAsBanner name={viewAsName} />}
    <TourTarget id="screen.staff-leaves.workspace" style={styles.flex}><KeyboardAwareScreen variant="scroll" scrollViewRef={scroll} contentContainerStyle={[styles.scroll, compact && styles.scrollCompact]} bottomOffset={24}>
      <View style={styles.container}>
        <LinearGradient colors={isDark ? ['#163B46', '#102E3A'] : ['#173C4B', '#102F3E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, compact && styles.heroCompact]}>
          <View pointerEvents="none" style={styles.heroOrbit} /><View pointerEvents="none" style={styles.heroOrbitInner} />
          <View style={styles.heroTop}><View style={styles.eyebrowRow}><View style={styles.heroDot} /><Text style={styles.eyebrow}>YOUR TIME OFF</Text></View><Ionicons name="leaf-outline" size={23} color="#9ED3C4" /></View>
          <Text accessibilityRole="header" style={[styles.heroTitle, compact && { fontSize: 29 }]}>A little space.{compact ? '\n' : ' '}A fresh start.</Text>
          <Text style={styles.heroDescription}>Plan your leave with clarity. We’ll keep every request in one place.</Text>
          <View style={styles.heroStats}>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{fetching && !leaves.length ? '–' : historyError && !leaves.length ? '–' : counts.pending}</Text><Text style={styles.heroStatLabel}>Pending review</Text></View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{fetching && !leaves.length ? '–' : historyError && !leaves.length ? '–' : counts.approved}</Text><Text style={styles.heroStatLabel}>Approved requests</Text></View>
          </View>
          <Text style={styles.heroCaption}>From your recent applications</Text>
        </LinearGradient>
        <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {([{ key: 'request', label: 'New request', icon: 'add-circle-outline' }, { key: 'history', label: 'My applications', icon: 'file-tray-outline' }] as const).map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }} onPress={() => switchTab(item.key)}
            style={({ pressed }) => [styles.tab, { backgroundColor: tab === item.key ? colors.accentFill : 'transparent', opacity: pressed ? 0.7 : 1 }]}>
            <Ionicons name={item.icon} size={18} color={tab === item.key ? colors.accent : colors.muted} /><Text style={[styles.tabText, { color: tab === item.key ? colors.accent : colors.muted }]}>{item.label}</Text>
            {item.key === 'history' && counts.all > 0 && <View style={[styles.tabCount, { backgroundColor: colors.inset }]}><Text style={[styles.statusText, { color: colors.muted }]}>{counts.all}</Text></View>}
          </Pressable>)}
        </View>

        {tab === 'request' ? success ? <View accessibilityLiveRegion="polite" style={[styles.success, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.successIcon, { backgroundColor: colors.accentFill }]}><Ionicons name="checkmark" size={34} color={colors.accent} /></View>
          <Text accessibilityRole="header" style={[styles.successTitle, { color: colors.text }]}>Request submitted</Text>
          <Text style={[styles.successDescription, { color: colors.muted }]}>Your leave request has been sent for review.</Text>
          <View style={[styles.successReceipt, { backgroundColor: colors.inset }]}><Text style={[styles.smallHeading, { color: colors.text }]}>{success.label} · {success.days}</Text><Text style={[styles.bodyText, { color: colors.muted }]}>{success.dates}</Text><StatusBadge status="pending" dark={isDark} /></View>
          <View style={styles.successActions}><Button label="View application" icon="file-tray-outline" onPress={() => switchTab('history')} colors={colors} /><Button label="Make another request" secondary onPress={() => { setSuccess(null); setType('sick'); }} colors={colors} /></View>
        </View> : <View style={[styles.contentColumns, wide && styles.contentColumnsWide]}>
          <View style={[styles.form, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.formHeader}><Text accessibilityRole="header" style={[styles.formTitle, { color: colors.text }]}>Create a leave request</Text><Text style={[styles.bodyText, { color: colors.muted }]}>A few details, and you’re ready to send.</Text></View>
            <View style={[styles.section, compact && styles.sectionCompact]}>
              <SectionTitle number="01" title="What kind of leave?" hint="Choose the option that fits your needs." colors={colors} />
              <View accessibilityRole="radiogroup" style={[styles.typeChoices, compact && { flexDirection: 'column' }]}>{TYPES.map(item => {
                const selected = type === item.code;
                return <Pressable key={item.code} accessibilityRole="radio" accessibilityLabel={item.label} accessibilityState={{ checked: selected, disabled: loading }} disabled={loading} onPress={() => setType(item.code)}
                  style={({ pressed }) => [styles.typeCard, compact && { flex: 0, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }, { borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentFill : colors.card, opacity: pressed ? 0.7 : 1 }]}>
                  <View style={[styles.typeIcon, { backgroundColor: isDark ? colors.inset : item.soft, marginBottom: compact ? 0 : 8 }]}><Ionicons name={item.icon} size={21} color={isDark ? colors.accent : item.color} /></View>
                  <View style={compact ? styles.flex : undefined}><Text style={[styles.typeLabel, { color: colors.text }]}>{compact ? item.label : item.short}</Text><Text style={[styles.typeHint, { color: colors.muted }]}>{item.hint}</Text></View>
                  <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={17} color={selected ? colors.accent : colors.border} style={compact ? undefined : { position: 'absolute', top: 12, right: 12 }} />
                </Pressable>;
              })}</View>
            </View>
            <View style={[styles.section, compact && styles.sectionCompact, styles.separated, { borderTopColor: colors.border }]}>
              <SectionTitle number="02" title="When will you be away?" hint="Select your dates and leave duration." colors={colors} />
              <View style={styles.quickDates}><Text style={[styles.helper, { color: colors.muted }]}>Just one day?</Text>{['Today', 'Tomorrow'].map((label, index) => <Pressable key={label} disabled={loading} accessibilityRole="button" accessibilityLabel={`Set leave dates to ${label.toLowerCase()}`} onPress={() => quickDate(index === 1)} style={({ pressed }) => [styles.quickDate, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}><Text style={[styles.linkText, { color: colors.accent }]}>{label}</Text></Pressable>)}</View>
              <View style={[styles.dateRow, narrow && { flexDirection: 'column' }]}>
                <AppDatePicker label="Start date" value={fromDate} onChange={changeFrom} disabled={loading} isDark={isDark} accentColor={colors.accent} placeholderColor={colors.muted} textColor={colors.text} showSelectedBadge={false} containerStyle={styles.flex} labelStyle={{ color: colors.muted, fontWeight: '600' }} wrapperStyle={{ backgroundColor: colors.inset, borderColor: errors.dates ? colors.error : colors.border, borderRadius: 12, minHeight: 52 }} />
                <AppDatePicker label="End date" value={toDate} onChange={changeTo} disabled={loading} minimumDate={fromDate || undefined} isDark={isDark} accentColor={colors.accent} placeholderColor={colors.muted} textColor={colors.text} showSelectedBadge={false} containerStyle={styles.flex} labelStyle={{ color: colors.muted, fontWeight: '600' }} wrapperStyle={{ backgroundColor: colors.inset, borderColor: errors.dates ? colors.error : colors.border, borderRadius: 12, minHeight: 52 }} />
              </View>
              {!!errors.dates && <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.error }]}>{errors.dates}</Text>}
              <View accessibilityRole="radiogroup" accessibilityLabel="Leave duration" style={[styles.duration, { backgroundColor: colors.inset, borderColor: colors.border }]}>
                {([{ value: false, label: 'Full day', icon: 'sunny-outline' }, { value: true, label: 'Half day', icon: 'contrast-outline' }] as const).map(item => <Pressable key={item.label} accessibilityRole="radio" accessibilityState={{ checked: halfDay === item.value, disabled: loading || (item.value && !sameDay) }} disabled={loading || (item.value && !sameDay)} onPress={() => setHalfDay(item.value)} style={({ pressed }) => [styles.durationOption, { backgroundColor: halfDay === item.value ? colors.card : 'transparent', borderColor: halfDay === item.value ? colors.border : 'transparent', opacity: item.value && !sameDay ? 0.5 : pressed ? 0.7 : 1 }]}>
                  <Ionicons name={item.icon} size={17} color={halfDay === item.value ? colors.accent : colors.muted} /><Text style={[styles.smallHeading, { color: halfDay === item.value ? colors.accent : colors.muted }]}>{item.label}</Text>
                </Pressable>)}
              </View>
              <Text style={[styles.helper, { color: colors.muted, marginTop: 8 }]}>{sameDay ? 'Need only part of the day? You can choose half day.' : 'Half day is available for a single date.'}</Text>
              {datesValid && <View accessibilityLiveRegion="polite" style={[styles.dateSummary, { backgroundColor: colors.accentFill }]}><Ionicons name="checkmark-circle-outline" size={18} color={colors.accent} /><Text style={[styles.helper, styles.flex, { color: colors.accent }]}>{durationLabel(days)} of leave · {period(fromDate, toDate)}</Text></View>}
            </View>
            <View style={[styles.section, compact && styles.sectionCompact, styles.separated, { borderTopColor: colors.border }]}>
              <SectionTitle number="03" title="Add a short reason" hint="Give your reviewer a little context." colors={colors} />
              <AppTextInput ref={reasonInput} accessibilityLabel="Reason for leave" editable={!loading} multiline maxLength={REASON_MAX} textAlignVertical="top" placeholder="For example, a medical appointment or a family commitment…" placeholderTextColor={colors.muted} value={reason} onFocus={() => setReasonFocused(true)} onBlur={() => setReasonFocused(false)} onChangeText={value => { setReason(value); setErrors(previous => ({ ...previous, reason: undefined })); setSubmitError(''); }}
                style={[styles.reasonInput, { backgroundColor: colors.inset, color: colors.text, borderColor: errors.reason ? colors.error : reasonFocused ? colors.accent : colors.border }]} />
              <View style={styles.reasonMeta}><Text accessibilityLiveRegion="polite" style={[styles.helper, styles.flex, { color: errors.reason ? colors.error : colors.muted }]}>{errors.reason || 'Keep it brief and clear.'}</Text><Text style={[styles.counter, { color: colors.muted }]}>{reason.length}/{REASON_MAX}</Text></View>
            </View>
            {!!formError && <View accessibilityRole="alert" style={[styles.errorBanner, { backgroundColor: colors.errorFill }]}><Ionicons name="alert-circle-outline" size={20} color={colors.error} /><Text style={[styles.bodyText, styles.flex, { color: colors.error }]}>{formError}</Text></View>}
            <View style={[styles.formFooter, { borderTopColor: colors.border }]}>
              <Button label={loading ? 'Submitting request…' : 'Submit request'} busy={loading} disabled={loading} icon="arrow-forward" onPress={() => { void submit(); }} colors={colors} />
              <Text style={[styles.footerHint, { color: colors.muted }]}>You can track the decision in My applications.</Text>
            </View>
          </View>
          {wide && <View style={styles.aside}>{summary}<View style={styles.asideNote}><Ionicons name="leaf-outline" size={23} color={colors.accent} /><Text style={[styles.smallHeading, { color: colors.text }]}>A moment to recharge.</Text><Text style={[styles.bodyText, { color: colors.muted }]}>For rest, recovery, or the unexpected. Start with your dates; we’ll help with the details.</Text></View></View>}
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
  </View></TourTarget>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  screen: { flex: 1 },
  scroll: { padding: 28, paddingBottom: 110 },
  scrollCompact: { padding: 16, paddingBottom: 100 },
  container: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hero: { borderRadius: 24, padding: 30, overflow: 'hidden' },
  heroCompact: { padding: 22, borderRadius: 20 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#9BD5BE' },
  eyebrow: { fontSize: 10, letterSpacing: 2.1, fontWeight: '700', color: '#C4DED9' },
  heroTitle: { fontSize: 34, lineHeight: 42, fontWeight: '600', letterSpacing: -1.2, color: '#F4F8F4', maxWidth: 650 },
  heroDescription: { fontSize: 14, lineHeight: 22, color: '#BED1D3', marginTop: 10, maxWidth: 470 },
  heroStats: { flexDirection: 'row', gap: 24, alignItems: 'center', marginTop: 26 },
  heroStat: { gap: 3 },
  heroStatValue: { color: '#F3F8F3', fontSize: 26, fontWeight: '600', fontVariant: ['tabular-nums'] },
  heroStatLabel: { color: '#C5D8D8', fontSize: 12 },
  heroStatDivider: { width: 1, height: 34, backgroundColor: '#42606A' },
  heroCaption: { color: '#B0C6C8', fontSize: 10, marginTop: 12 },
  heroOrbit: { position: 'absolute', width: 360, height: 360, borderRadius: 180, right: -150, top: -30, borderWidth: 1, borderColor: '#466A70', opacity: 0.5 },
  heroOrbitInner: { position: 'absolute', width: 280, height: 280, borderRadius: 140, right: -110, top: 10, borderWidth: 36, borderColor: '#37605F', opacity: 0.17 },
  tabs: { flexDirection: 'row', padding: 5, borderRadius: 15, borderWidth: 1, marginVertical: 22, gap: 4, alignSelf: 'flex-start', width: '100%', maxWidth: 460 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 13, borderRadius: 10, minHeight: 46 },
  tabText: { fontSize: 13, fontWeight: '700' },
  tabCount: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  contentColumns: { gap: 22 },
  contentColumnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  form: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  formHeader: { padding: 24, paddingBottom: 8, gap: 6 },
  formTitle: { fontSize: 22, fontWeight: '600', letterSpacing: -0.5 },
  bodyText: { fontSize: 14, lineHeight: 22 },
  section: { padding: 24 },
  sectionCompact: { padding: 18 },
  separated: { borderTopWidth: 1 },
  sectionHeading: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 19 },
  number: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  numberText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  sectionTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2, lineHeight: 23 },
  helper: { fontSize: 12, lineHeight: 19 },
  typeChoices: { flexDirection: 'row', gap: 9 },
  typeCard: { flex: 1, minWidth: 0, padding: 12, borderWidth: 1, borderRadius: 13, gap: 4 },
  typeIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  typeLabel: { fontSize: 13, fontWeight: '700' },
  typeHint: { fontSize: 10, lineHeight: 15 },
  quickDates: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 16 },
  quickDate: { paddingHorizontal: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1 },
  linkText: { fontSize: 12, fontWeight: '700' },
  dateRow: { flexDirection: 'row', gap: 12 },
  duration: { flexDirection: 'row', padding: 4, borderWidth: 1, borderRadius: 12, marginTop: 18, gap: 4 },
  durationOption: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, borderWidth: 1 },
  smallHeading: { fontSize: 13, fontWeight: '600', lineHeight: 20 },
  dateSummary: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 10, marginTop: 12 },
  reasonInput: { borderWidth: 1, borderRadius: 12, padding: 15, minHeight: 120, maxWidth: '100%', fontSize: 14, lineHeight: 23, marginBottom: 0, width: '100%' },
  reasonMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 8 },
  counter: { fontSize: 11, lineHeight: 19, fontVariant: ['tabular-nums'] },
  errorText: { fontSize: 12, lineHeight: 19, marginTop: 8 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 20, padding: 14, borderRadius: 12 },
  formFooter: { borderTopWidth: 1, padding: 24, gap: 10 },
  button: { borderRadius: 12, minHeight: 52, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  buttonText: { fontSize: 14, fontWeight: '700' },
  footerHint: { fontSize: 11, lineHeight: 18, textAlign: 'center' },
  aside: { width: 300, gap: 22 },
  summary: { borderRadius: 20, borderWidth: 1, padding: 24 },
  summaryIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  summaryDays: { fontSize: 27, fontWeight: '600', letterSpacing: -0.8, marginTop: 25, marginBottom: 6 },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, marginTop: 22, paddingTop: 18 },
  summaryLinePlain: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 10 },
  note: { flexDirection: 'row', gap: 8, padding: 14, borderRadius: 12, marginTop: 24 },
  asideNote: { gap: 10, paddingHorizontal: 16 },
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
