import FeeCollectionAccessGate from '../../../src/components/accounts/FeeCollectionAccessGate';
import { TourScrollView, TourTarget } from '@/src/features/app-tour';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import AppTextInput from '@/src/components/AppTextInput';
import { styles as ds } from '@/src/theme/styles';

import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, StatusBar, Pressable, Platform, ActivityIndicator, RefreshControl, Image, Linking, useWindowDimensions, TextInput, type ScrollViewProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import AdminHeader from '../../../src/components/AdminHeader';
import { useAccountsWebChrome } from '../../../src/contexts/AccountsWebChromeContext';
import Animated, {
  FadeInDown, FadeIn, useAnimatedStyle,
  useSharedValue, withSpring, interpolate
} from 'react-native-reanimated';
import { useAuth } from '../../../src/hooks/useAuth';
import { useApiQuery } from '../../../src/hooks/useApiQuery';
import { FeeService, FeeSummaryStatus } from '../../../src/services/feeService';
import { ClassService, ClassInfo } from '../../../src/services/classService';
import { useTheme } from '../../../src/hooks/useTheme';
import LogoLoader from '../../../src/components/LogoLoader';
import { useFeatures } from '../../../src/hooks/useFeatures';
import FeeRecoveryView from '../../../src/components/FeeRecoveryView';
import { accountsPalette } from '../../../src/styles/clayTokens';
import { DASHBOARD_SIDEBAR_COLLAPSED, DASHBOARD_SIDEBAR_EXPANDED } from '../../../src/components/DashboardWebSidebar';
import { accountsCardHover, accountsHoverBar, accountsHoverChip } from '../../../src/components/accounts/AccountsHoverStyles';

// ─── Constants ────────────────────────────────────────────────────────────────
const FILTERS = ['All', 'Paid', 'Partial', 'Pending'] as const;
type FilterType = typeof FILTERS[number];
const VIEW_MODES = ['Students', 'Fee Recovery', 'Class Structures'] as const;
type ViewMode = typeof VIEW_MODES[number];
const PAGE_LIMIT = 50;
const CACHE_TTL_MS = 60 * 1000;
const renderFeesScroll = (props: ScrollViewProps) => <TourScrollView {...props} />;

const EMPTY_COUNTS: Record<FilterType, number> = {
  All: 0,
  Paid: 0,
  Partial: 0,
  Pending: 0,
};

type FeeListStudent = {
  id: string;
  name: string;
  admissionNo: string;
  class: string;
  fatherName?: string;
  fatherMobile?: string;
  studentGender?: string;
  parentLine?: string;
  photoUrl?: string;
  status: FeeSummaryStatus;
  total: number | string;
  paid: number | string;
  due: number | string;
  rawId: string;
};

type SummaryStats = {
  collectedTotal: number;
  pendingDues: number;
  pendingStudents: number;
};

type FeeSummaryMeta = {
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  counts: Record<FilterType, number>;
};

type ClassFeeStructure = {
  id: string;
  class_name: string;
  section_name?: string;
  fee_type: string;
  academic_year: string;
  amount: number;
  due_date?: string;
  frequency?: string;
};

const STATUS_CONFIG = {
  Paid: { light: { bg: '#D1FAE5', text: '#065F46', dot: '#10B981' }, dark: { bg: 'rgba(16,185,129,0.15)', text: '#34D399', dot: '#10B981' } },
  Partial: { light: { bg: '#FEF3C7', text: '#92400E', dot: '#F59E0B' }, dark: { bg: 'rgba(245,158,11,0.15)', text: '#FCD34D', dot: '#F59E0B' } },
  Pending: { light: { bg: '#FEE2E2', text: '#991B1B', dot: '#EF4444' }, dark: { bg: 'rgba(239,68,68,0.15)', text: '#FCA5A5', dot: '#EF4444' } },
} as const;

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : null;

const BRAND = accountsPalette.primary;
const BRAND_DARK = accountsPalette.plum;
const BRAND_SOFT = accountsPalette.selected;
const HEADER_GOLD = accountsPalette.gold;
const SURFACE_LIGHT = '#FFFFFF';

const FILTER_ACCENT: Record<FilterType, string> = {
  All: BRAND,
  Paid: '#10B981',
  Partial: '#F59E0B',
  Pending: '#EF4444',
};

const feeSurface = (isDark: boolean) => isDark ? accountsPalette.nightPanel : SURFACE_LIGHT;
const feeBorder = (isDark: boolean) => isDark ? accountsPalette.nightBorder : accountsPalette.border;
const feeMuted = (isDark: boolean) => isDark ? accountsPalette.nightMuted : accountsPalette.muted;
const feeAccent = (isDark: boolean) => isDark ? '#DFC2F3' : BRAND;

const formatPhoneDisplay = (raw?: string): string | null => {
  if (!raw?.trim()) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${digits.slice(1, 6)} ${digits.slice(6)}`;
  }
  return raw.trim();
};

const phoneDialUri = (raw?: string): string | null => {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  return `tel:${digits}`;
};

// ─── Mini Progress Bar ────────────────────────────────────────────────────────
function MiniProgress({ paid, total, isDark }: { paid: number; total: number; isDark: boolean }) {
  const ratio = total > 0 ? Math.min(paid / total, 1) : 0;
  const pct = Math.round(ratio * 100);
  const color = ratio >= 1 ? '#10B981' : ratio >= 0.5 ? '#F59E0B' : '#EF4444';
  const track = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)';

  return (
    <View style={cardStyles.progressBlock}>
      <View style={[cardStyles.progressTrack, { backgroundColor: track }]}>
        <View {...accountsHoverBar} style={[cardStyles.progressFill, { width: `${Math.max(ratio * 100, ratio > 0 ? 4 : 0)}%`, backgroundColor: color }]} />
      </View>
      <Text style={[cardStyles.progressPct, { color: feeMuted(isDark) }]}>{pct}% paid</Text>
    </View>
  );
}

// ─── Student Card ─────────────────────────────────────────────────────────────
const StudentCard = React.memo(function StudentCard({
  item, index, isDark, wide, onPress,
}: {
  item: FeeListStudent; index: number; isDark: boolean; wide: boolean; onPress: () => void;
}) {
  const pressed = useSharedValue(0);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pressed.value, [0, 1], [1, 0.985]) }],
  }));

  const s = (STATUS_CONFIG[item.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.Pending)[isDark ? 'dark' : 'light'];
  const textPri = isDark ? '#F9FAFB' : '#0F172A';
  const textSec = feeMuted(isDark);
  const paidColor = isDark ? STATUS_CONFIG.Paid.dark.text : STATUS_CONFIG.Paid.light.text;
  const dueColor = isDark ? STATUS_CONFIG.Pending.dark.text : STATUS_CONFIG.Pending.light.text;
  const chipBg = isDark ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.78)';
  const chipBorder = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(76,90,120,0.08)';
  const phoneDisplay = formatPhoneDisplay(item.fatherMobile);
  const dialUri = phoneDialUri(item.fatherMobile);

  const due = parseFloat(String(item.due)) || 0;
  const paid = parseFloat(String(item.paid)) || 0;
  const total = parseFloat(String(item.total)) || 0;
  const collectLabel = due > 0 ? 'Collect' : 'View';

  const handleCall = useCallback(() => {
    if (!dialUri) return;
    Linking.openURL(dialUri).catch(() => {});
  }, [dialUri]);

  const statusBadge = (
    <View {...accountsHoverChip} style={[cardStyles.statusBadge, { backgroundColor: s.bg }]}>
      <View style={[cardStyles.statusDot, { backgroundColor: s.dot }]} />
      <Text style={[cardStyles.statusText, { color: s.text }]}>{item.status}</Text>
    </View>
  );
  const actionColor = due > 0 ? feeAccent(isDark) : textSec;
  const ledgerAction = (
    <View {...accountsHoverChip} style={[cardStyles.openHint, {
      backgroundColor: isDark ? accountsPalette.nightSelected : BRAND_SOFT,
    }]}>
      <Text style={[cardStyles.openHintText, { color: actionColor }]}>{collectLabel}</Text>
      <Ionicons name="arrow-forward" size={13} color={actionColor} />
    </View>
  );

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 8) * 45).duration(320).springify()}
      style={animStyle}
    >
      <Pressable
        {...accountsCardHover}
        style={[
          cardStyles.card,
          webCursor,
          {
            backgroundColor: feeSurface(isDark),
            borderWidth: 1,
            borderColor: feeBorder(isDark),
          },
        ]}
        onPress={onPress}
        onPressIn={() => { pressed.value = withSpring(1, { damping: 18, stiffness: 220 }); }}
        onPressOut={() => { pressed.value = withSpring(0, { damping: 18, stiffness: 220 }); }}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${item.status}, ${collectLabel}`}
      >
        <View style={[cardStyles.accent, { backgroundColor: s.dot }]} />

        <View style={[cardStyles.inner, wide && cardStyles.innerWide]}>
          <View style={[cardStyles.identityCol, wide && cardStyles.identityColWide]}>
            <View style={cardStyles.headerRow}>
              <View
                style={[
                  cardStyles.avatarRing,
                  {
                    borderColor: s.dot,
                    backgroundColor: isDark ? 'rgba(0,0,0,0.25)' : `${s.dot}18`,
                  },
                ]}
              >
                <View
                  {...accountsHoverChip}
                  style={[
                    cardStyles.avatarWrap,
                    {
                      backgroundColor: isDark ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.95)',
                      overflow: 'hidden',
                    },
                  ]}
                >
                  {item.photoUrl ? (
                    <Image
                      source={{ uri: item.photoUrl }}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={[cardStyles.avatarText, { color: s.dot }]}>
                      {(item.name || 'S').charAt(0).toUpperCase()}
                    </Text>
                  )}
                </View>
              </View>

              <View style={cardStyles.nameBlock}>
                <View style={cardStyles.nameTopRow}>
                  <Text style={[cardStyles.name, { color: textPri }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {!wide && statusBadge}
                </View>

                {item.parentLine ? (
                  <Text style={[cardStyles.parentLine, { color: textSec }]} numberOfLines={1}>
                    {item.parentLine}
                  </Text>
                ) : item.fatherName ? (
                  <Text style={[cardStyles.parentLine, { color: textSec }]} numberOfLines={1}>
                    Parent: {item.fatherName}
                  </Text>
                ) : null}

                <View style={cardStyles.metaRow}>
                  {item.admissionNo ? (
                    <View {...accountsHoverChip} style={[cardStyles.metaTag, { backgroundColor: chipBg, borderColor: chipBorder }]}>
                      <Ionicons name="id-card-outline" size={11} color={textSec} />
                      <Text {...accountsHoverChip} style={[cardStyles.metaTagText, { color: textSec }]}>#{item.admissionNo}</Text>
                    </View>
                  ) : null}
                  {item.class ? (
                    <View {...accountsHoverChip} style={[cardStyles.metaTag, { backgroundColor: chipBg, borderColor: chipBorder }]}>
                      <Ionicons name="school-outline" size={11} color={textSec} />
                      <Text {...accountsHoverChip} style={[cardStyles.metaTagText, { color: textSec }]}>Class {item.class}</Text>
                    </View>
                  ) : null}
                  {phoneDisplay ? (
                    <Pressable
                      {...accountsHoverChip}
                      onPress={handleCall}
                      hitSlop={8}
                      style={[
                        cardStyles.metaTag,
                        cardStyles.phoneChip,
                        {
                          backgroundColor: isDark ? accountsPalette.nightSelected : BRAND_SOFT,
                          borderColor: feeBorder(isDark),
                        },
                      ]}
                    >
                      <Ionicons name="call-outline" size={12} color={feeAccent(isDark)} />
                      <Text style={[cardStyles.phoneText, { color: feeAccent(isDark) }]} numberOfLines={1}>
                        {phoneDisplay}
                      </Text>
                    </Pressable>
                  ) : (
                    <View {...accountsHoverChip} style={[cardStyles.metaTag, { backgroundColor: chipBg, borderColor: chipBorder }]}>
                      <Ionicons name="call-outline" size={12} color={textSec} />
                      <Text style={[cardStyles.metaTagText, { color: textSec }]}>No phone on file</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
          </View>

          <View style={[cardStyles.financeCol, wide && cardStyles.financeColWide]}>
            <View style={[cardStyles.figRow, { backgroundColor: isDark ? 'rgba(0,0,0,0.20)' : 'rgba(107,47,160,0.04)' }]}>
              <FigCell
                icon="wallet-outline"
                label="Total"
                value={`₹${total.toLocaleString('en-IN')}`}
                color={textPri}
                sec={textSec}
                iconTint={isDark ? '#94A3B8' : '#64748B'}
              />
              <View style={[cardStyles.figSep, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)' }]} />
              <FigCell
                icon="checkmark-circle-outline"
                label="Collected"
                value={`₹${paid.toLocaleString('en-IN')}`}
                color={paidColor}
                sec={textSec}
                iconTint="#10B981"
              />
              <View style={[cardStyles.figSep, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)' }]} />
              <FigCell
                icon="alert-circle-outline"
                label="Due"
                value={`₹${due.toLocaleString('en-IN')}`}
                color={due > 0 ? dueColor : paidColor}
                sec={textSec}
                iconTint={due > 0 ? '#EF4444' : '#10B981'}
                emphasize={due > 0}
              />
            </View>

            <View style={cardStyles.progressRow}>
              <MiniProgress paid={paid} total={total} isDark={isDark} />
              {!wide && ledgerAction}
            </View>
          </View>
          {wide && (
            <View style={cardStyles.actions}>
              {statusBadge}
              {ledgerAction}
            </View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
});

function FigCell({
  label, value, color, sec, icon, iconTint, emphasize,
}: {
  label: string; value: string; color: string; sec: string;
  icon: keyof typeof Ionicons.glyphMap; iconTint: string; emphasize?: boolean;
}) {
  return (
    <View style={[cardStyles.figCell, emphasize && cardStyles.figCellEmphasize]}>
      <View style={cardStyles.figLabelRow}>
        <Ionicons name={icon} size={12} color={iconTint} />
        <Text style={[cardStyles.figLabel, { color: sec }]}>{label}</Text>
      </View>
      <Text
        style={[cardStyles.figValue, { color }, IS_WEB && { overflowWrap: 'anywhere' } as any]}
        numberOfLines={IS_WEB ? undefined : 1}
        adjustsFontSizeToFit={!IS_WEB}
      >
        {value}
      </Text>
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 13,
    marginBottom: 8,
    overflow: 'hidden',
  },
  accent: { width: 3, alignSelf: 'stretch', zIndex: 2 },
  inner: { flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: 10, gap: 7 },
  innerWide: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identityCol: { minWidth: 0 },
  identityColWide: { flex: 1.15 },
  financeCol: { gap: 4, minWidth: 0 },
  financeColWide: { flex: 1, minWidth: 240 },
  actions: { minWidth: 76, alignItems: 'flex-end', justifyContent: 'center', gap: 5 },
  openHint: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingHorizontal: 7, paddingVertical: 4, borderRadius: 7,
  },
  openHintText: { fontSize: 11, fontWeight: '800' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  avatarRing: {
    width: 40, height: 40, borderRadius: 12,
    borderWidth: 1.5, padding: 1,
  },
  avatarWrap: {
    flex: 1, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '800' },
  nameBlock: { flex: 1, minWidth: 0, gap: 3 },
  nameTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flex: 1, fontSize: 15, fontWeight: '800', letterSpacing: -0.25 },
  parentLine: { fontSize: 12, fontWeight: '600' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  metaTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%',
    paddingHorizontal: 5, paddingVertical: 3, borderRadius: 6, borderWidth: 1,
  },
  metaTagText: { fontSize: 11, fontWeight: '600', flexShrink: 1 },
  phoneChip: { alignSelf: 'flex-start' },
  phoneText: { fontSize: 11, fontWeight: '700', flexShrink: 1, fontVariant: ['tabular-nums'] },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '800' },
  figRow: {
    flexDirection: 'row', alignItems: 'stretch',
    borderRadius: 9, paddingVertical: 2, paddingHorizontal: 4,
  },
  figCell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingVertical: 3, paddingHorizontal: 2 },
  figCellEmphasize: { backgroundColor: 'rgba(239,68,68,0.06)', borderRadius: 7 },
  figLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  figLabel: { fontSize: 10, fontWeight: '700' },
  figValue: { maxWidth: '100%', fontSize: 14, textAlign: 'center', fontVariant: ['tabular-nums'], fontWeight: '800' },
  figSep: { width: 1, alignSelf: 'stretch', marginVertical: 4 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressBlock: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 14 },
  progressPct: { fontSize: 10, fontWeight: '700' },
  progressTrack: { flex: 1, height: 4, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
});

// ─── Workspace header ─────────────────────────────────────────────────────────
function CompactKpis({ stats, wide }: { stats: SummaryStats; wide: boolean }) {
  const cells = [
    { label: 'Collected', value: `₹${stats.collectedTotal.toLocaleString('en-IN')}`, color: '#A7F3D0', icon: 'trending-up-outline' as const },
    { label: 'Outstanding', value: `₹${stats.pendingDues.toLocaleString('en-IN')}`, color: '#FECDD3', icon: 'alert-circle-outline' as const },
    { label: 'Pending', value: String(stats.pendingStudents), color: HEADER_GOLD, icon: 'people-outline' as const },
  ];
  return (
    <View style={sumStyles.wrap}>
      {cells.map((cell) => (
        <View key={cell.label} style={sumStyles.cell}>
          <View style={sumStyles.labelRow}>
            <Ionicons name={cell.icon} size={12} color={cell.color} />
            <Text style={sumStyles.label}>{cell.label}</Text>
          </View>
          <Text
            style={[sumStyles.value, wide && sumStyles.valueWide, { color: cell.color }, IS_WEB && { overflowWrap: 'anywhere' } as any]}
            numberOfLines={IS_WEB ? undefined : 1}
            adjustsFontSizeToFit={!IS_WEB}
          >
            {cell.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function DueSlipsButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      {...accountsCardHover}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Fee due slips"
      style={({ pressed }) => [
        wsStyles.dueButton,
        webCursor,
        pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
      ]}
    >
      <Ionicons name="documents-outline" size={16} color={accountsPalette.ink} />
      <Text style={wsStyles.dueText}>Due slips</Text>
    </Pressable>
  );
}

function WorkspaceHeader({
  stats, wide, onDueSlips,
}: {
  stats: SummaryStats;
  wide: boolean;
  onDueSlips: () => void;
}) {
  return (
    <LinearGradient
      colors={[accountsPalette.ink, BRAND_DARK, BRAND]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[wsStyles.wrap, wide && wsStyles.wrapWide]}
    >
      <View style={wsStyles.intro}>
        <Ionicons name="wallet-outline" size={18} color={HEADER_GOLD} />
        <Text accessibilityRole="header" style={wsStyles.title}>Collect school fees</Text>
        {!wide && <DueSlipsButton onPress={onDueSlips} />}
      </View>
      <CompactKpis stats={stats} wide={wide} />
      {wide && <DueSlipsButton onPress={onDueSlips} />}
    </LinearGradient>
  );
}

const sumStyles = StyleSheet.create({
  wrap: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 6 },
  cell: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 3,
    paddingHorizontal: 7,
    gap: 2,
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  label: { fontSize: 11, color: '#FFFFFF', fontWeight: '600' },
  value: { fontSize: 14, fontWeight: '800', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  valueWide: { fontSize: 16 },
});

const wsStyles = StyleSheet.create({
  wrap: {
    borderRadius: 14,
    borderTopWidth: 2,
    borderTopColor: accountsPalette.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  wrapWide: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  title: { flexGrow: 1, flexShrink: 1, color: '#FFFFFF', fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  dueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 9,
    backgroundColor: HEADER_GOLD,
    flexShrink: 0,
  },
  dueText: { color: accountsPalette.ink, fontWeight: '800', fontSize: 12 },
});

// ─── Filter Pill ──────────────────────────────────────────────────────────────
function FilterPill({
  label, active, count, isDark, onPress,
}: {
  label: FilterType; active: boolean; count: number; isDark: boolean; onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const accent = FILTER_ACCENT[label];
  const showCount = count > 0;

  return (
    <Animated.View style={aStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={[
          pillStyles.pill,
          webCursor,
          active
            ? { backgroundColor: BRAND_DARK }
            : { backgroundColor: 'transparent' },
        ]}
        onPress={onPress}
        onPressIn={() => { scale.value = withSpring(0.96, { damping: 16, stiffness: 240 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 16, stiffness: 240 }); }}
      >
        {label !== 'All' ? <View style={[pillStyles.dot, { backgroundColor: accent }]} /> : null}
        <Text style={[pillStyles.label, { color: active ? '#fff' : feeMuted(isDark) }]}>
          {label}
        </Text>
        {showCount ? (
          <View style={[pillStyles.badge, { backgroundColor: active ? 'rgba(255,255,255,0.22)' : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)') }]}>
            <Text style={[pillStyles.badgeText, { color: active ? '#fff' : (isDark ? 'rgba(255,255,255,0.55)' : '#64748B') }]}>
              {count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
const pillStyles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7, minHeight: 30 },
  label: { fontSize: 13, fontWeight: '700' },
  badge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, minWidth: 20, alignItems: 'center' },
  badgeText: { fontSize: 10, fontWeight: '800' },
  dot: { width: 7, height: 7, borderRadius: 4 },
});

const formatDueDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const classBadgeLabel = (className?: string) => {
  const match = (className || '').match(/\d+/);
  return match?.[0] || (className || '?').charAt(0).toUpperCase();
};

const buildParentLine = (gender?: string, fatherName?: string): string | undefined => {
  const name = fatherName?.trim();
  if (!name) return undefined;
  const g = (gender || '').toLowerCase();
  if (g === 'male') return `S/o ${name}`;
  if (g === 'female') return `D/o ${name}`;
  return undefined;
};

const hasActiveStudentFilters = (filters: {
  submittedSearch: string;
  selectedClassId: string | null;
  submittedAdmissionNo: string;
  submittedFatherName: string;
  submittedMobile: string;
  submittedVillage: string;
  activeFilter: FilterType;
}) =>
  filters.activeFilter !== 'All'
  || filters.submittedSearch.length > 0
  || !!filters.selectedClassId
  || filters.submittedAdmissionNo.length > 0
  || filters.submittedFatherName.length > 0
  || filters.submittedMobile.length > 0
  || filters.submittedVillage.length > 0;

/** Narrow enough to query the API — avoids loading the full student roster on open. */
const hasStudentQueryCriteria = (filters: {
  submittedSearch: string;
  selectedClassId: string | null;
  submittedAdmissionNo: string;
  submittedFatherName: string;
  submittedMobile: string;
  submittedVillage: string;
}) =>
  filters.submittedSearch.length > 0
  || !!filters.selectedClassId
  || filters.submittedAdmissionNo.length > 0
  || filters.submittedFatherName.length > 0
  || filters.submittedMobile.length > 0
  || filters.submittedVillage.length > 0;

// ─── Class Structure Card ─────────────────────────────────────────────────────
const ClassStructureCard = React.memo(function ClassStructureCard({
  item, index, isDark,
}: {
  item: ClassFeeStructure; index: number; isDark: boolean;
}) {
  const textPri = isDark ? '#F9FAFB' : '#16101C';
  const textSec = feeMuted(isDark);
  const amount = Number(item.amount) || 0;

  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 35).duration(280)}>
      <View style={[structureStyles.card, {
        backgroundColor: feeSurface(isDark),
        borderColor: feeBorder(isDark),
      }]}>
        <View style={[structureStyles.classBadge, { backgroundColor: isDark ? 'rgba(107,47,160,0.22)' : BRAND_SOFT }]}>
          <Text style={[structureStyles.classBadgeText, { color: feeAccent(isDark) }]}>{classBadgeLabel(item.class_name)}</Text>
        </View>

        <View style={structureStyles.infoBlock}>
          <Text style={[structureStyles.title, { color: textPri }]} numberOfLines={1}>
            {item.fee_type} - {item.academic_year}
          </Text>
          <Text style={[structureStyles.subtitle, { color: textSec }]} numberOfLines={1}>
            {item.class_name}
            {item.section_name ? ` · ${item.section_name}` : ''}
            {' · Due '}{formatDueDate(item.due_date)}
          </Text>
        </View>

        <View style={structureStyles.amountBlock}>
          <Text style={[structureStyles.amount, { color: feeAccent(isDark) }]}>₹{amount.toLocaleString('en-IN')}</Text>
          <Text style={[structureStyles.frequency, { color: textSec }]}>
            {(item.frequency || 'MONTHLY').toUpperCase()}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
});

const structureStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    position: 'relative',
  },
  classBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  classBadgeText: {
    fontSize: 18,
    fontWeight: '800',
    color: BRAND,
  },
  infoBlock: { flex: 1, zIndex: 2 },
  title: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  subtitle: { fontSize: 12, fontWeight: '600' },
  amountBlock: { alignItems: 'flex-end', zIndex: 2 },
  amount: { fontSize: 18, fontWeight: '800', color: BRAND },
  frequency: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4, marginTop: 2 },
});

// ─── View Mode Pill ───────────────────────────────────────────────────────────
const VIEW_MODE_META: Record<ViewMode, { icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap; short: string }> = {
  Students: { icon: 'people-outline', iconActive: 'people', short: 'Students' },
  'Fee Recovery': { icon: 'shield-checkmark-outline', iconActive: 'shield-checkmark', short: 'Recovery' },
  'Class Structures': { icon: 'layers-outline', iconActive: 'layers', short: 'Structures' },
};

function ViewModePill({
  label, active, isDark, onPress,
}: {
  label: ViewMode; active: boolean; isDark: boolean; onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    flex: 1,
  }));
  const meta = VIEW_MODE_META[label];

  return (
    <Animated.View style={aStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={[
          viewModeStyles.pill,
          webCursor,
          active && {
            backgroundColor: isDark ? accountsPalette.nightSelected : accountsPalette.selected,
            borderBottomColor: feeAccent(isDark),
          },
        ]}
        onPress={onPress}
        onPressIn={() => { scale.value = withSpring(0.97, { damping: 16, stiffness: 240 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 16, stiffness: 240 }); }}
      >
        <Ionicons
          name={active ? meta.iconActive : meta.icon}
          size={15}
          color={active ? feeAccent(isDark) : feeMuted(isDark)}
        />
        <Text style={[viewModeStyles.label, { color: active ? feeAccent(isDark) : feeMuted(isDark) }]}>
          {meta.short}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const viewModeStyles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    borderRadius: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    minHeight: 36,
  },
  label: { fontSize: 13, fontWeight: '800' },
});

type FilterKey = 'admission' | 'father' | 'mobile' | 'village' | 'search';

function FilterField({
  label, icon, value, onChange, placeholder, isDark, onSubmit, keyboardType,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  isDark: boolean;
  onSubmit: () => void;
  keyboardType?: 'default' | 'phone-pad';
}) {
  return (
    <View style={filterPanelStyles.inputCell}>
      <Text style={[filterPanelStyles.label, { color: feeMuted(isDark) }]}>{label}</Text>
      <View style={[
        filterPanelStyles.field,
        {
          backgroundColor: isDark ? 'rgba(0,0,0,0.28)' : '#FFFFFF',
          borderColor: value
            ? (isDark ? 'rgba(107,47,160,0.45)' : 'rgba(107,47,160,0.28)')
            : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(76,90,120,0.12)'),
        },
      ]}>
        <Ionicons name={icon} size={14} color={value ? feeAccent(isDark) : feeMuted(isDark)} />
        <AppTextInput
          style={[ds.inputInChrome, filterPanelStyles.input, { color: isDark ? '#F9FAFB' : '#111827' }]}
          placeholder={placeholder}
          placeholderTextColor={feeMuted(isDark)}
          value={value}
          onChangeText={onChange}
          keyboardType={keyboardType}
          returnKeyType="search"
          onSubmitEditing={onSubmit}
        />
        {value ? (
          <Pressable onPress={() => onChange('')} hitSlop={8} style={webCursor}>
            <Ionicons name="close-circle" size={15} color={feeMuted(isDark)} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function StudentFiltersPanel({
  expanded,
  onToggle,
  isDark,
  classes,
  selectedClassId,
  onSelectClass,
  admissionNo,
  onAdmissionNoChange,
  fatherName,
  onFatherNameChange,
  mobile,
  onMobileChange,
  village,
  onVillageChange,
  onClear,
  onSubmit,
  hasActiveFilters,
  hasDraft,
  activeChips,
  onRemoveFilter,
}: {
  expanded: boolean;
  onToggle: () => void;
  isDark: boolean;
  classes: ClassInfo[];
  selectedClassId: string | null;
  onSelectClass: (id: string | null) => void;
  admissionNo: string;
  onAdmissionNoChange: (value: string) => void;
  fatherName: string;
  onFatherNameChange: (value: string) => void;
  mobile: string;
  onMobileChange: (value: string) => void;
  village: string;
  onVillageChange: (value: string) => void;
  onClear: () => void;
  onSubmit: () => void;
  hasActiveFilters: boolean;
  hasDraft: boolean;
  activeChips: { key: FilterKey; label: string }[];
  onRemoveFilter: (key: FilterKey) => void;
}) {
  const refineCount = [admissionNo, fatherName, mobile, village].filter((v) => v.trim().length > 0).length;
  const muted = feeMuted(isDark);

  const classChip = (active: boolean) => ({
    backgroundColor: active ? BRAND_DARK : feeSurface(isDark),
    borderColor: active ? BRAND_DARK : feeBorder(isDark),
  });
  const classText = (active: boolean) => ({
    color: active ? '#fff' : muted,
  });

  return (
    <View style={filterPanelStyles.wrap}>
      <View style={filterPanelStyles.classHead}>
        <TourTarget id="accounts.fees.filters" native><View style={filterPanelStyles.classChoices}>
          <Pressable
            style={[filterPanelStyles.chip, webCursor, classChip(!selectedClassId)]}
            onPress={() => onSelectClass(null)}
            accessibilityRole="button"
            accessibilityLabel="All classes"
            accessibilityState={{ selected: !selectedClassId }}
          >
            <Text style={[filterPanelStyles.chipText, classText(!selectedClassId)]}>All classes</Text>
          </Pressable>
          {classes.map((cls) => {
            const active = selectedClassId === cls.id;
            return (
              <Pressable
                key={cls.id}
                style={[filterPanelStyles.chip, webCursor, classChip(active)]}
                onPress={() => onSelectClass(active ? null : cls.id)}
                accessibilityRole="button"
                accessibilityLabel={`Class ${cls.name}`}
                accessibilityState={{ selected: active }}
              >
                <Text style={[filterPanelStyles.chipText, classText(active)]}>{cls.name}</Text>
              </Pressable>
            );
          })}
        </View></TourTarget>
        <View style={filterPanelStyles.classHeadRight}>
          {hasActiveFilters ? (
            <Pressable onPress={onClear} hitSlop={8} style={webCursor}>
              <Text style={[filterPanelStyles.clearText, { color: feeAccent(isDark) }]}>Clear all</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onToggle}
            style={[filterPanelStyles.moreBtn, webCursor, expanded && { backgroundColor: isDark ? 'rgba(107,47,160,0.22)' : BRAND_SOFT }]}
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Hide extra filters' : 'Show extra filters'}
            accessibilityState={{ expanded }}
          >
            <Ionicons name="options-outline" size={14} color={expanded || refineCount ? feeAccent(isDark) : muted} />
            <Text style={[filterPanelStyles.moreText, { color: expanded || refineCount ? feeAccent(isDark) : muted }]}>
              {expanded ? 'Less' : 'More filters'}
            </Text>
            {refineCount > 0 ? (
              <View style={filterPanelStyles.moreBadge}>
                <Text style={filterPanelStyles.moreBadgeText}>{refineCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      {expanded ? (
        <Animated.View entering={FadeIn.duration(220)} style={filterPanelStyles.refineBox}>
          <View style={filterPanelStyles.inputRow}>
            <FilterField
              label="Admission no"
              icon="id-card-outline"
              value={admissionNo}
              onChange={onAdmissionNoChange}
              placeholder="Exact or prefix"
              isDark={isDark}
              onSubmit={onSubmit}
            />
            <FilterField
              label="Father / guardian"
              icon="person-outline"
              value={fatherName}
              onChange={onFatherNameChange}
              placeholder="Parent name"
              isDark={isDark}
              onSubmit={onSubmit}
            />
          </View>
          <View style={filterPanelStyles.inputRow}>
            <FilterField
              label="Mobile"
              icon="call-outline"
              value={mobile}
              onChange={onMobileChange}
              placeholder="Parent phone"
              isDark={isDark}
              onSubmit={onSubmit}
              keyboardType="phone-pad"
            />
            <FilterField
              label="Village / stop"
              icon="location-outline"
              value={village}
              onChange={onVillageChange}
              placeholder="Transport stop"
              isDark={isDark}
              onSubmit={onSubmit}
            />
          </View>
          <Pressable
            onPress={onSubmit}
            style={({ pressed }: any) => [
              filterPanelStyles.searchButton,
              webCursor,
              {
                backgroundColor: BRAND,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.99 : 1 }],
              },
            ]}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.7, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <Ionicons name="search" size={15} color="#fff" />
            <Text style={filterPanelStyles.searchButtonText}>
              {hasDraft ? 'Apply filters' : 'Search students'}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {activeChips.length > 0 ? (
        <View style={filterPanelStyles.chipCloud}>
          {activeChips.map((chip) => (
            <Pressable
              key={chip.key}
              onPress={() => onRemoveFilter(chip.key)}
              style={[filterPanelStyles.activeChip, webCursor, { backgroundColor: isDark ? 'rgba(107,47,160,0.2)' : '#F3E8FF' }]}
              accessibilityLabel={`Remove filter ${chip.label}`}
            >
              <Text style={[filterPanelStyles.activeChipText, { color: isDark ? '#E9D5FF' : BRAND_DARK }]}>{chip.label}</Text>
              <Ionicons name="close" size={12} color={BRAND} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const filterPanelStyles = StyleSheet.create({
  wrap: { gap: 6 },
  classHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  classHeadRight: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  classChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, flexShrink: 1 },
  clearText: { fontSize: 12, fontWeight: '800' },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 999,
  },
  moreText: { fontSize: 12, fontWeight: '800' },
  moreBadge: {
    backgroundColor: BRAND,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  moreBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  chipCloud: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  refineBox: { gap: 10, marginTop: 2 },
  label: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  inputRow: { flexDirection: 'row', gap: 10 },
  inputCell: { flex: 1, gap: 6, minWidth: 0 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    height: 40,
  },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  searchButtonText: { fontSize: 13, fontWeight: '800', color: '#fff', zIndex: 2 },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activeChipText: { fontSize: 11, fontWeight: '700' },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function AccountsFees() {
  return <FeeCollectionAccessGate><AccountsFeesContent /></FeeCollectionAccessGate>;
}

function AccountsFeesContent() {
  const { user } = useAuth();
  const { isEnabled: isFeatureEnabled, loading: featuresLoading } = useFeatures();
  const recoveryEnabled = isFeatureEnabled('nav.fees');
  const visibleViewModes = useMemo(() => VIEW_MODES.filter(mode => mode !== 'Fee Recovery' || recoveryEnabled), [recoveryEnabled]);
  const { isDark } = useTheme();
  const { shellActive, sidebarCollapsed } = useAccountsWebChrome();
  const styles = useMemo(() => getStyles(isDark), [isDark]);
  const router = useRouter();

  const params = useLocalSearchParams<{ classId?: string; view?: string }>();
  const initialClass = typeof params.classId === 'string' && params.classId ? params.classId : null;
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const { width } = useWindowDimensions();
  const sidebarWidth = sidebarCollapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED;
  const contentWidth = shellActive ? width - sidebarWidth : width;
  const wide = contentWidth >= 950;
  const wideResults = contentWidth >= 720;
  const searchRef = useRef<TextInput>(null);
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(initialClass);
  const [admissionNoInput, setAdmissionNoInput] = useState('');
  const [submittedAdmissionNo, setSubmittedAdmissionNo] = useState('');
  const [fatherNameInput, setFatherNameInput] = useState('');
  const [submittedFatherName, setSubmittedFatherName] = useState('');
  const [mobileInput, setMobileInput] = useState('');
  const [submittedMobile, setSubmittedMobile] = useState('');
  const [villageInput, setVillageInput] = useState('');
  const [submittedVillage, setSubmittedVillage] = useState('');
  const [requestedView, setActiveView] = useState<ViewMode>(params.view === 'recovery' ? 'Fee Recovery' : 'Students');
  const activeView = requestedView === 'Fee Recovery' && !featuresLoading && !recoveryEnabled ? 'Students' : requestedView;
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [structuresLoading, setStructuresLoading] = useState(true);
  const [students, setStudents] = useState<FeeListStudent[]>([]);
  const [structures, setStructures] = useState<ClassFeeStructure[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');
  const [searchFocused, setSearchFocused] = useState(false);
  const [summaryStats, setSummaryStats] = useState<SummaryStats>({
    collectedTotal: 0,
    pendingDues: 0,
    pendingStudents: 0,
  });
  const [meta, setMeta] = useState<FeeSummaryMeta>({
    total: 0,
    page: 1,
    limit: PAGE_LIMIT,
    total_pages: 1,
    counts: EMPTY_COUNTS,
  });
  const requestIdRef = useRef(0);

  const { data: statsPayload, refetch: refetchStats } = useApiQuery<any>(
    '/fees/dashboard-stats',
    'accounts-fees-stats',
    CACHE_TTL_MS,
    user?.id,
    { query: { for_accounts: '1' } }
  );

  const { data: structuresPayload, loading: structuresQueryLoading, refetch: refetchStructures } = useApiQuery<any[]>(
    '/fees/structure',
    'accounts-fees-structures',
    CACHE_TTL_MS,
    user?.id
  );

  const mapFeeSummary = useCallback((d: any): FeeListStudent => {
    const fatherName = d.father_name || '';
    const fatherMobile = d.father_mobile || '';
    const studentGender = d.student_gender || '';
    return {
      id: d.student_id,
      name: d.student_name,
      admissionNo: d.admission_no || '',
      class: d.class_name || '',
      fatherName,
      fatherMobile,
      studentGender,
      parentLine: buildParentLine(studentGender, fatherName),
      photoUrl: d.photo_url || '',
      status: d.status,
      total: d.total_amount,
      paid: d.paid_amount,
      due: d.due_amount,
      rawId: `${d.student_id}_${d.class_name || ''}`,
    };
  }, []);

  const mapStructure = useCallback((item: any): ClassFeeStructure => ({
    id: String(item.id),
    class_name: item.class_name || '—',
    section_name: item.section_name || undefined,
    fee_type: item.fee_type || 'Fee',
    academic_year: item.academic_year || '—',
    amount: Number(item.amount) || 0,
    due_date: item.due_date,
    frequency: item.frequency,
  }), []);

  useEffect(() => {
    if (!statsPayload) return;
    const stats = statsPayload.stats || statsPayload;
    setSummaryStats({
      collectedTotal: Number(stats.collected_total || 0),
      pendingDues: Number(stats.pending_dues || 0),
      pendingStudents: Number(stats.defaulter_count || 0),
    });
  }, [statsPayload]);

  useEffect(() => {
    if (!structuresPayload) return;
    const payload = structuresPayload as any;
    const rows = Array.isArray(payload)
      ? payload
      : payload?.structures ?? payload?.data ?? [];
    setStructures((Array.isArray(rows) ? rows : []).map(mapStructure));
    setStructuresLoading(false);
  }, [mapStructure, structuresPayload]);

  useEffect(() => {
    if (structuresQueryLoading && !structuresPayload) setStructuresLoading(true);
  }, [structuresQueryLoading, structuresPayload]);

  const loadData = useCallback(async ({
    nextPage = 1,
    append = false,
    isRefreshing = false,
  }: {
    nextPage?: number;
    append?: boolean;
    isRefreshing?: boolean;
  } = {}) => {
    if (!user) return;

    const requestId = ++requestIdRef.current;
    if (append) setLoadingMore(true);
    else if (isRefreshing) setRefreshing(true);
    else setLoading(true);

    try {
      const response = await FeeService.getStudentFeeSummaries({
        page: nextPage,
        limit: PAGE_LIMIT,
        search: submittedSearch || undefined,
        class_id: selectedClassId || undefined,
        admission_no: submittedAdmissionNo || undefined,
        father_name: submittedFatherName || undefined,
        mobile: submittedMobile || undefined,
        village: submittedVillage || undefined,
        status: activeFilter === 'All' ? undefined : activeFilter,
      });

      if (requestId !== requestIdRef.current) return;

      const mapped = response.data.map(mapFeeSummary);
      setStudents((prev) => {
        if (!append) return mapped;
        const seen = new Set(prev.map((student) => student.rawId));
        return [...prev, ...mapped.filter((student) => !seen.has(student.rawId))];
      });
      setMeta({
        total: response.meta?.total ?? mapped.length,
        page: response.meta?.page ?? nextPage,
        limit: response.meta?.limit ?? PAGE_LIMIT,
        total_pages: response.meta?.total_pages ?? 1,
        counts: { ...EMPTY_COUNTS, ...(response.meta?.counts || {}) },
      });
    } catch {
      if (requestId === requestIdRef.current && !append) {
        setStudents([]);
        setMeta({
          total: 0,
          page: 1,
          limit: PAGE_LIMIT,
          total_pages: 1,
          counts: EMPTY_COUNTS,
        });
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [
    activeFilter,
    submittedAdmissionNo,
    submittedFatherName,
    submittedMobile,
    submittedSearch,
    submittedVillage,
    mapFeeSummary,
    selectedClassId,
    user,
  ]);

  useEffect(() => {
    ClassService.getClasses()
      .then(setClasses)
      .catch(() => setClasses([]));
  }, []);

  // Free-text filters commit only on Enter / the Search button — typing alone
  // never fires a request. React batches the setters, so one submit triggers
  // at most one fetch via the load effect below.
  const commitStudentSearch = useCallback(() => {
    const query = searchQuery.trim();
    setSubmittedSearch(query.length >= 2 ? query : '');
    setSubmittedAdmissionNo(admissionNoInput.trim());
    const father = fatherNameInput.trim();
    setSubmittedFatherName(father.length >= 2 ? father : '');
    const digits = mobileInput.trim().replace(/\D/g, '');
    setSubmittedMobile(digits.length >= 3 ? digits : '');
    const village = villageInput.trim();
    setSubmittedVillage(village.length >= 2 ? village : '');
    setFiltersExpanded(false);
  }, [admissionNoInput, fatherNameInput, mobileInput, searchQuery, villageInput]);

  // Class Structures view filters locally on searchQuery, so submit only
  // matters for the Students view.
  const handleSearchSubmit = useCallback(() => {
    if (activeView === 'Students') commitStudentSearch();
  }, [activeView, commitStudentSearch]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
    setSubmittedSearch('');
  }, []);

  const studentFiltersActive = hasActiveStudentFilters({
    submittedSearch,
    selectedClassId,
    submittedAdmissionNo,
    submittedFatherName,
    submittedMobile,
    submittedVillage,
    activeFilter,
  });

  const studentQueryReady = hasStudentQueryCriteria({
    submittedSearch,
    selectedClassId,
    submittedAdmissionNo,
    submittedFatherName,
    submittedMobile,
    submittedVillage,
  });

  const hasDraftFilters =
    searchQuery.trim() !== submittedSearch
    || admissionNoInput.trim() !== submittedAdmissionNo
    || fatherNameInput.trim() !== submittedFatherName
    || mobileInput.trim().replace(/\D/g, '') !== submittedMobile
    || villageInput.trim() !== submittedVillage;

  const activeFilterChips = useMemo(() => {
    const chips: { key: FilterKey; label: string }[] = [];
    if (submittedSearch) chips.push({ key: 'search', label: `"${submittedSearch}"` });
    if (submittedAdmissionNo) chips.push({ key: 'admission', label: `#${submittedAdmissionNo}` });
    if (submittedFatherName) chips.push({ key: 'father', label: submittedFatherName });
    if (submittedMobile) chips.push({ key: 'mobile', label: submittedMobile });
    if (submittedVillage) chips.push({ key: 'village', label: submittedVillage });
    return chips;
  }, [
    submittedAdmissionNo,
    submittedFatherName,
    submittedMobile,
    submittedSearch,
    submittedVillage,
  ]);

  const removeFilter = useCallback((key: FilterKey) => {
    switch (key) {
      case 'admission':
        setAdmissionNoInput('');
        setSubmittedAdmissionNo('');
        break;
      case 'father':
        setFatherNameInput('');
        setSubmittedFatherName('');
        break;
      case 'mobile':
        setMobileInput('');
        setSubmittedMobile('');
        break;
      case 'village':
        setVillageInput('');
        setSubmittedVillage('');
        break;
      case 'search':
        setSearchQuery('');
        setSubmittedSearch('');
        break;
    }
  }, []);

  useEffect(() => {
    if (!IS_WEB) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const clearStudentFilters = useCallback(() => {
    setSelectedClassId(null);
    setAdmissionNoInput('');
    setSubmittedAdmissionNo('');
    setFatherNameInput('');
    setSubmittedFatherName('');
    setMobileInput('');
    setSubmittedMobile('');
    setVillageInput('');
    setSubmittedVillage('');
    setSearchQuery('');
    setSubmittedSearch('');
    setActiveFilter('All');
    setFiltersExpanded(false);
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    if (activeView !== 'Students') return;

    if (!studentQueryReady) {
      requestIdRef.current += 1;
      setStudents([]);
      setMeta({
        total: 0,
        page: 1,
        limit: PAGE_LIMIT,
        total_pages: 1,
        counts: EMPTY_COUNTS,
      });
      setLoading(false);
      setLoadingMore(false);
      return;
    }

    loadData({ nextPage: 1 });
  }, [
    activeFilter,
    activeView,
    submittedAdmissionNo,
    submittedFatherName,
    submittedMobile,
    submittedSearch,
    submittedVillage,
    loadData,
    selectedClassId,
    studentQueryReady,
    user,
  ]);

  const filterCounts = meta.counts;

  const filteredStructures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return structures;
    return structures.filter((item) => {
      const haystack = [
        item.class_name,
        item.section_name,
        item.fee_type,
        item.academic_year,
        item.frequency,
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, structures]);

  const handleViewLedger = useCallback((student: any) => {
    router.push({
      pathname: '/accounts/fees/details' as any,
      params: {
        studentId: student.id,
        name: student.name,
        fatherName: student.fatherName,
        fatherMobile: student.fatherMobile,
      },
    });
  }, [router]);

  const handleFilterChange = useCallback((filter: FilterType) => {
    setActiveFilter(filter);
  }, []);

  const handleRefresh = useCallback(() => {
    void refetchStats();
    void refetchStructures();
    if (activeView === 'Students') {
      if (studentQueryReady) {
        loadData({ nextPage: 1, isRefreshing: true });
      } else {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 400);
      }
    } else {
      setRefreshing(true);
      setTimeout(() => setRefreshing(false), 400);
    }
  }, [activeView, loadData, refetchStats, refetchStructures, studentQueryReady]);

  const hasMore = meta.page < meta.total_pages;

  const handleEndReached = useCallback(() => {
    if (!studentQueryReady || loading || loadingMore || refreshing || !hasMore) return;
    loadData({ nextPage: meta.page + 1, append: true });
  }, [hasMore, loadData, loading, loadingMore, meta.page, refreshing, studentQueryReady]);

  const renderStudentItem = useCallback(({ item, index }: { item: any; index: number }) => (
    <StudentCard
      item={item}
      index={index}
      isDark={isDark}
      wide={wideResults}
      onPress={() => handleViewLedger(item)}
    />
  ), [isDark, handleViewLedger, wideResults]);

  const renderStructureItem = useCallback(({ item, index }: { item: ClassFeeStructure; index: number }) => (
    <ClassStructureCard item={item} index={index} isDark={isDark} />
  ), [isDark]);

  const openDueSlips = useCallback(() => {
    router.push('/accounts/fees/fee-due-slips' as any);
  }, [router]);

  const focusSearch = useCallback(() => {
    searchRef.current?.focus();
  }, []);

  const viewSwitcher = (
    <View style={[styles.viewModeRow, wide && styles.viewModeRowWide]}>
      {visibleViewModes.map((mode) => (
        <ViewModePill
          key={mode}
          label={mode}
          active={activeView === mode}
          isDark={isDark}
          onPress={() => setActiveView(mode)}
        />
      ))}
    </View>
  );

  const resultCount = activeView === 'Students' && !loading && studentQueryReady
    ? `${meta.total} student${meta.total !== 1 ? 's' : ''}`
    : activeView === 'Class Structures' && !structuresLoading
      ? `${filteredStructures.length} structure${filteredStructures.length !== 1 ? 's' : ''}`
      : null;

  const resultsCount = resultCount ? (
    <Text accessibilityLiveRegion="polite" style={styles.resultsCount}>{resultCount}</Text>
  ) : null;

  const ListFooter = useMemo(() => (
    loadingMore ? (
      <View style={styles.footerLoader}>
        <ActivityIndicator color={BRAND} />
      </View>
    ) : null
  ), [loadingMore, styles.footerLoader]);

  const EmptyState = useMemo(() => {
    if (activeView === 'Class Structures') {
      const hasQuery = searchQuery.trim().length > 0;
      return (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="layers-outline" size={28} color={feeAccent(isDark)} />
          </View>
          <Text style={styles.emptyTitle}>
            {hasQuery ? 'No class fee structures found' : 'No class fee structures yet'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {hasQuery
              ? 'Try a different class, fee type, or academic year'
              : 'Ask an admin to configure class fees under Admin → Fee Setup'}
          </Text>
        </View>
      );
    }

    if (studentQueryReady) {
      return (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="search-outline" size={28} color={feeAccent(isDark)} />
          </View>
          <Text style={styles.emptyTitle}>No students match these filters</Text>
          <Text style={styles.emptySubtitle}>Try another class, a different name, or fewer filters.</Text>
          <Pressable {...accountsCardHover} onPress={clearStudentFilters} style={[styles.emptyReset, webCursor]}>
            <Text style={styles.emptyResetText}>Reset filters</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={[styles.emptyWrap, wide && styles.emptyWide]}>
        <View style={[styles.emptyIllustration, wide && styles.emptyIllustrationWide]} pointerEvents="none">
          <View style={styles.emptyOrbit} />
          <View style={[styles.emptyIconWrap, styles.emptyIconRaised]}>
            <Ionicons name="receipt-outline" size={28} color={feeAccent(isDark)} />
          </View>
          <View style={styles.emptySpark} />
        </View>
        <View style={[styles.emptyCopy, wide && styles.emptyCopyWide]}>
          <Text style={[styles.emptyTitle, wide && styles.emptyTextWide]}>Start with a class or a name</Text>
          <Text style={[styles.emptySubtitle, wide && styles.emptyTextWide]}>
            Select a class to browse its students, or search by name, admission number, or parent phone.
          </Text>
          <View style={[styles.emptyTips, wide && styles.emptyTipsWide]}>
            <Pressable {...accountsCardHover} accessibilityRole="button" onPress={focusSearch} style={[styles.emptyTip, styles.emptyTipPrimary, webCursor]}>
              <Ionicons name="search-outline" size={15} color="#FFFFFF" />
              <Text style={styles.emptyTipPrimaryText}>Find a student</Text>
            </Pressable>
            <Pressable {...accountsCardHover} accessibilityRole="button" onPress={() => setFiltersExpanded(true)} style={[styles.emptyTip, webCursor]}>
              <Ionicons name="call-outline" size={15} color={feeAccent(isDark)} />
              <Text style={styles.emptyTipText}>Filter by phone</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }, [activeView, clearStudentFilters, focusSearch, isDark, searchQuery, studentQueryReady, styles, wide]);

  const isListLoading = activeView === 'Students'
    ? loading && studentQueryReady && students.length === 0
    : structuresLoading;

  const searchBar = activeView !== 'Fee Recovery' ? (
    <View style={[styles.searchWrapFrame, wide && styles.searchWrapWide, searchFocused && styles.searchWrapFrameFocused]}>
      <View style={[styles.searchRecessedWell, searchFocused && styles.searchRecessedWellFocused]}>
        <Ionicons
          name="search"
          size={18}
          color={searchFocused ? feeAccent(isDark) : feeMuted(isDark)}
        />
        <TourTarget id="accounts.fees.search" native event="accounts.fees.search"><AppTextInput
          ref={searchRef}
          style={[ds.inputInChrome, styles.searchInput]}
          accessibilityLabel={activeView === 'Students' ? 'Student search' : 'Class fee structure search'}
          placeholder={activeView === 'Students'
            ? (wide ? 'Search by name, admission number, or parent phone' : 'Name, admission no, or phone')
            : 'Search class, fee type or year'}
          placeholderTextColor={feeMuted(isDark)}
          value={searchQuery}
          onChangeText={setSearchQuery}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          returnKeyType="search"
          onSubmitEditing={handleSearchSubmit}
          blurOnSubmit={false}
        /></TourTarget>
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={handleClearSearch} hitSlop={8} style={webCursor}>
            <Ionicons name="close-circle" size={18} color={feeMuted(isDark)} />
          </TouchableOpacity>
        )}
        {IS_WEB && wide && !searchFocused && searchQuery.length === 0 ? (
          <View style={styles.kbdHint} pointerEvents="none">
            <Text style={styles.kbdHintText}>{Platform.OS === 'web' ? '⌘K' : ''}</Text>
          </View>
        ) : null}
        {activeView === 'Students' ? (
          <TouchableOpacity
            {...accountsCardHover}
            onPress={handleSearchSubmit}
            style={styles.searchAction}
            activeOpacity={0.85}
            accessibilityLabel="Search students"
          >
            {wide && <Ionicons name="arrow-forward" size={15} color={HEADER_GOLD} />}
            <Text style={styles.searchActionText}>Search</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  ) : null;

  const workspaceControls = (
    <View style={styles.workspaceControls}>
      <TourTarget id="screen.accounts-fees.overview">
        <WorkspaceHeader stats={summaryStats} wide={wide} onDueSlips={openDueSlips} />
      </TourTarget>
      <View style={styles.deskChrome}>
        <View style={[styles.toolbar, wide && styles.toolbarWide]}>
          {viewSwitcher}
          {searchBar}
        </View>
        {activeView === 'Students' ? (
          <View style={styles.filterContent}>
            <StudentFiltersPanel
              expanded={filtersExpanded}
              onToggle={() => setFiltersExpanded((prev) => !prev)}
              isDark={isDark}
              classes={classes}
              selectedClassId={selectedClassId}
              onSelectClass={setSelectedClassId}
              admissionNo={admissionNoInput}
              onAdmissionNoChange={setAdmissionNoInput}
              fatherName={fatherNameInput}
              onFatherNameChange={setFatherNameInput}
              mobile={mobileInput}
              onMobileChange={setMobileInput}
              village={villageInput}
              onVillageChange={setVillageInput}
              onClear={clearStudentFilters}
              onSubmit={commitStudentSearch}
              hasActiveFilters={studentFiltersActive}
              hasDraft={hasDraftFilters}
              activeChips={activeFilterChips}
              onRemoveFilter={removeFilter}
            />
            <View style={styles.resultsBar}>
              <View style={styles.statusTrack}>
                {FILTERS.map((f) => (
                  <FilterPill
                    key={f}
                    label={f}
                    active={activeFilter === f}
                    count={filterCounts[f]}
                    isDark={isDark}
                    onPress={() => handleFilterChange(f)}
                  />
                ))}
              </View>
              {resultsCount}
            </View>
          </View>
        ) : resultsCount ? (
          <View style={[styles.resultsBar, styles.structureResults]}>{resultsCount}</View>
        ) : null}
      </View>
    </View>
  );

  const emptyContent = isListLoading ? (
    <View style={styles.loadingWrap}>
      <LogoLoader size={44} color={BRAND} />
      <Text style={styles.loadingText}>
        {activeView === 'Students' ? 'Loading students…' : 'Loading class fee structures…'}
      </Text>
    </View>
  ) : EmptyState;

  const refreshControl = (
    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={BRAND} colors={[BRAND]} />
  );

  return (
    <TourTarget id="screen.accounts-fees.workspace" native><View style={styles.container}>
      <StatusBar barStyle="light-content" />
      {!shellActive && <AdminHeader title="Fee Management" showBackButton />}

      {activeView === 'Fee Recovery' ? (
        <>
          <View style={styles.recoveryControls}>{workspaceControls}</View>
          <FeeRecoveryView
            classId={params.view === 'recovery' ? selectedClassId || undefined : undefined}
            className={classes.find(c => c.id === selectedClassId)?.name}
            clearClass={() => setSelectedClassId(null)}
            onSelectStudent={(studentId) => {
              router.push({
                pathname: '/accounts/fees/details',
                params: { studentId },
              });
            }}
          />
        </>
      ) : activeView === 'Students' ? (
        <FlatList
          key="students"
          data={students}
          keyExtractor={(item) => `${item.id}_${item.rawId}`}
          renderItem={renderStudentItem}
          renderScrollComponent={renderFeesScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={workspaceControls}
          ListFooterComponent={ListFooter}
          ListEmptyComponent={emptyContent}
          refreshControl={refreshControl}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.45}
          removeClippedSubviews
          initialNumToRender={12}
          maxToRenderPerBatch={10}
        />
      ) : (
        <FlatList
          key="structures"
          data={filteredStructures}
          keyExtractor={(item) => item.id}
          renderItem={renderStructureItem}
          renderScrollComponent={renderFeesScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={workspaceControls}
          ListEmptyComponent={emptyContent}
          refreshControl={refreshControl}
          removeClippedSubviews
          initialNumToRender={12}
          maxToRenderPerBatch={10}
        />
      )}
    </View></TourTarget>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const getStyles = (isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: isDark ? accountsPalette.nightCanvas : accountsPalette.canvas,
  },

  searchWrapFrame: {
    backgroundColor: feeSurface(isDark),
    minWidth: 0,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: feeBorder(isDark),
  },
  searchWrapWide: { flex: 1.3 },
  searchWrapFrameFocused: {
    borderColor: feeAccent(isDark),
  },
  searchRecessedWell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingLeft: 13,
    paddingRight: 7,
    minHeight: 38,
  },
  searchRecessedWellFocused: {
    backgroundColor: isDark ? accountsPalette.nightPanel : '#FCFAFD',
    borderRadius: 9,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '500',
    color: isDark ? '#F9FAFB' : '#111827',
  },
  searchAction: {
    flexDirection: 'row-reverse',
    gap: 8,
    backgroundColor: BRAND_DARK,
    paddingHorizontal: 14,
    minHeight: 30,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchActionText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  kbdHint: {
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(76,90,120,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbdHintText: {
    fontSize: 11,
    fontWeight: '700',
    color: isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8',
  },

  workspaceControls: { gap: 7, marginBottom: 9 },
  recoveryControls: { paddingHorizontal: 14, paddingTop: 8 },
  deskChrome: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: feeBorder(isDark),
    backgroundColor: feeSurface(isDark),
  },
  toolbar: { gap: 6, padding: 6 },
  toolbarWide: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  viewModeRow: { flexDirection: 'row', gap: 4 },
  viewModeRowWide: { flex: 1 },
  filterContent: {
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: feeBorder(isDark),
  },
  statusTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 2,
    backgroundColor: isDark ? accountsPalette.nightCanvas : accountsPalette.canvas,
    borderRadius: 9,
    gap: 2,
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: 3,
  },
  structureResults: {
    borderTopWidth: 1,
    borderTopColor: feeBorder(isDark),
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  resultsCount: {
    fontSize: 12,
    fontWeight: '700',
    color: feeMuted(isDark),
  },

  listContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 36,
    flexGrow: 1,
  },
  footerLoader: {
    paddingVertical: 18,
    alignItems: 'center',
  },

  loadingWrap: {
    paddingVertical: 28,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
    color: isDark ? 'rgba(255,255,255,0.3)' : '#9CA3AF',
  },

  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: feeSurface(isDark),
    borderWidth: 1,
    borderColor: feeBorder(isDark),
    gap: 12,
  },
  emptyWide: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
    paddingVertical: 40,
  },
  emptyCopy: { alignItems: 'center', gap: 8 },
  emptyCopyWide: { alignItems: 'flex-start', flexShrink: 1 },
  emptyIllustration: { width: 84, height: 78, alignItems: 'center', justifyContent: 'center' },
  emptyIllustrationWide: { width: 156, height: 148 },
  emptyOrbit: {
    position: 'absolute',
    width: '100%', height: '100%',
    borderRadius: 999,
    backgroundColor: isDark ? accountsPalette.nightCanvas : accountsPalette.canvas,
    borderWidth: 1,
    borderColor: feeBorder(isDark),
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: isDark ? accountsPalette.nightSelected : BRAND_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconRaised: { transform: [{ rotate: '-10deg' }] },
  emptySpark: {
    position: 'absolute', top: '16%', right: '14%',
    width: 10, height: 10, borderRadius: 5, backgroundColor: accountsPalette.accent,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: isDark ? '#FFFFFF' : accountsPalette.ink,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: feeMuted(isDark),
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 390,
  },
  emptyTextWide: { textAlign: 'left' },
  emptyTips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
  emptyTipsWide: { justifyContent: 'flex-start' },
  emptyTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    minHeight: 42,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: feeBorder(isDark),
    backgroundColor: feeSurface(isDark),
  },
  emptyTipPrimary: { borderColor: BRAND_DARK, backgroundColor: BRAND_DARK },
  emptyTipText: { color: feeAccent(isDark), fontSize: 12, fontWeight: '700' },
  emptyTipPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  emptyReset: {
    marginTop: 4,
    paddingHorizontal: 14,
    minHeight: 42,
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: isDark ? accountsPalette.nightSelected : BRAND_SOFT,
  },
  emptyResetText: {
    color: feeAccent(isDark),
    fontSize: 13,
    fontWeight: '800',
  },
});
