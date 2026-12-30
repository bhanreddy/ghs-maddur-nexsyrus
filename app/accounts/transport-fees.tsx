import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppTextInput from '@/src/components/AppTextInput';
import { styles as ds } from '@/src/theme/styles';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  Modal,
  Platform,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import AdminHeader from '../../src/components/AdminHeader';
import { useAccountsWebChrome } from '../../src/contexts/AccountsWebChromeContext';
import { useTheme } from '../../src/hooks/useTheme';
import LogoLoader from '../../src/components/LogoLoader';
import {
  TransportFeeService,
  TransportRouteWithFees,
  TransportStopFee,
  TransportStudentFee,
  TransportBillingCycle,
} from '../../src/services/transportFeeService';
import { ClassService } from '../../src/services/classService';
import { AcademicYearService } from '../../src/services/academicYearService';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { APIError } from '../../src/services/apiClient';
import { generateUUID } from './fees/collect';
import { FeeCollectionWarning, useFeeCollectionWarning } from '../../src/components/accounts/FeeCollectionWarning';
import { accountsPalette } from '../../src/styles/clayTokens';
import { DASHBOARD_SIDEBAR_COLLAPSED, DASHBOARD_SIDEBAR_EXPANDED } from '../../src/components/DashboardWebSidebar';
import { accountsCardHover } from '../../src/components/accounts/AccountsHoverStyles';
import { dashboardData } from '../../src/components/admin-dashboard/DashboardInteractions';

/* ------------------------------------------------------------------ *
 * Constants & palette
 * ------------------------------------------------------------------ */
const fmtINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const BILLING_CYCLES: TransportBillingCycle[] = ['term', 'monthly', 'quarterly', 'annual'];
const PAYMENT_MODES = [
  { id: 'cash' as const, label: 'Cash', icon: 'cash-outline' as const },
  { id: 'upi' as const, label: 'UPI', icon: 'phone-portrait-outline' as const },
  { id: 'cheque' as const, label: 'Cheque', icon: 'document-text-outline' as const },
];

const webCursor = Platform.OS === 'web' ? { cursor: 'pointer' } as const : undefined;
const getColors = (dark: boolean) => ({
  accent: accountsPalette.primary,
  accentDark: dark ? '#E1C6F4' : accountsPalette.plum,
  accentSoft: dark ? accountsPalette.nightSelected : accountsPalette.selected,
  ink: dark ? '#FBF6FE' : '#1C1423',
  body: dark ? '#F2EAF7' : '#302638',
  sub: dark ? accountsPalette.nightMuted : accountsPalette.muted,
  faint: dark ? accountsPalette.nightMuted : accountsPalette.muted,
  line: dark ? accountsPalette.nightBorder : accountsPalette.border,
  hairline: dark ? accountsPalette.nightBorder : '#ECE5F0',
  surface: dark ? accountsPalette.nightPanel : '#FFFFFF',
  canvas: dark ? accountsPalette.nightCanvas : accountsPalette.canvas,
  ok: dark ? '#8DE8C0' : '#087856',
  okSoft: dark ? '#203B34' : '#EAF8F0',
  warn: dark ? '#FFD58C' : '#884909',
  warnDeep: dark ? '#FFE6BB' : '#713A0B',
  warnSoft: dark ? '#37291E' : '#FFF7E8',
  warnSoft2: dark ? '#48331E' : '#F9EDCE',
  warnLine: dark ? '#664725' : '#F2D79D',
  danger: dark ? '#FEB6C1' : '#AD253E',
  dangerSoft: dark ? '#422733' : '#FCEEF1',
});
type TransportColors = ReturnType<typeof getColors>;
type TransportStyles = ReturnType<typeof getStyles>;

type Tab = 'routes' | 'students';

/* ------------------------------------------------------------------ *
 * Presentational pieces
 * ------------------------------------------------------------------ */
function StatCard({
  label,
  value,
  icon,
  color,
  bg,
  st,
}: {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  st: TransportStyles;
}) {
  return (
    <View style={[st.statCard, { backgroundColor: bg }]}>
      <View style={[st.statIconWrap, { backgroundColor: color + '1A' }]}>
        <Ionicons name={icon} size={15} color={color} />
      </View>
      <View style={st.statCopy}>
        <Text style={[st.statValue, { color }]} numberOfLines={Platform.OS === 'web' ? undefined : 1} adjustsFontSizeToFit>{value}</Text>
        <Text style={st.statLabel} numberOfLines={1}>{label}</Text>
      </View>
    </View>
  );
}

/** Compact year pill — lives inside a horizontal ScrollView so it can never
 *  stretch vertically (the root cause of the giant boxes in the old build). */
function YearChip({
  label,
  active,
  onPress,
  st,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  st: TransportStyles;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} style={[st.yearChip, active && st.yearChipActive, webCursor]}>
      <Text style={[st.yearChipText, active && st.yearChipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Segment({
  active,
  icon,
  label,
  onPress,
  st,
  C,
}: {
  active: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  st: TransportStyles;
  C: TransportColors;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        st.segBtn,
        webCursor,
        active && st.segBtnActive,
        pressed && !active && st.segBtnPressed,
      ]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={15} color={active ? '#FFFFFF' : C.faint} />
      <Text style={[st.segText, active && st.segTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function StopRow({ stop, onEdit, compact, st, C }: {
  stop: TransportStopFee; onEdit: () => void; compact: boolean; st: TransportStyles; C: TransportColors;
}) {
  return (
    <View style={st.stopRow}>
      <View style={st.stopOrderBadge}>
        <Text style={st.stopOrderText}>{stop.stop_order}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.stopName} numberOfLines={1}>
          {stop.stop_name}
        </Text>
        <View style={st.stopMetaRow}>
          <Ionicons name="people-outline" size={11} color={C.faint} />
          <Text style={st.stopMeta}>
            {stop.student_count} student{stop.student_count === 1 ? '' : 's'}
          </Text>
          {!stop.fee_not_set && stop.fee?.billing_cycle && (
            <>
              <Text style={st.stopMetaDot}>·</Text>
              <Text style={st.stopMeta}>{stop.fee.billing_cycle}</Text>
            </>
          )}
        </View>
      </View>
      <View style={[st.stopRight, compact && st.stopRightCompact]}>
        {stop.fee_not_set ? (
          <View style={st.notSetBadge}>
            <Ionicons name="alert-circle" size={11} color={C.warn} />
            <Text style={st.notSetText}>Not set</Text>
          </View>
        ) : (
          <Text style={st.stopFee}>{fmtINR(stop.fee!.fee_amount)}</Text>
        )}
        <Pressable
          {...accountsCardHover}
          accessibilityRole="button"
          accessibilityLabel={`${stop.fee_not_set ? 'Set fee' : 'Edit fee'} for ${stop.stop_name}`}
          style={[st.editBtn, stop.fee_not_set && st.editBtnWarn, webCursor]}
          onPress={onEdit}
        >
          <Ionicons
            name={stop.fee_not_set ? 'add-circle-outline' : 'create-outline'}
            size={14}
            color={stop.fee_not_set ? C.warn : C.accentDark}
          />
          <Text style={[st.editBtnText, stop.fee_not_set && st.editBtnTextWarn]}>
            {stop.fee_not_set ? 'Set fee' : 'Edit'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Screen
 * ------------------------------------------------------------------ */
export default function TransportFeesScreen() {
  const { isDark } = useTheme();
  const C = useMemo(() => getColors(isDark), [isDark]);
  const st = useMemo(() => getStyles(C), [C]);
  const { shellActive, sidebarCollapsed } = useAccountsWebChrome();
  const { width, height } = useWindowDimensions();
  const sidebarWidth = sidebarCollapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED;
  const contentWidth = shellActive ? width - sidebarWidth : width;
  const isWide = contentWidth >= 720;
  const compact = contentWidth < 520;
  const sheetScroll = { maxHeight: Math.max(160, height - 100) };

  const [tab, setTab] = useState<Tab>('routes');
  const [loading, setLoading] = useState(true); // first paint / route loads
  const [refreshing, setRefreshing] = useState(false);
  const [studentsLoading, setStudentsLoading] = useState(false);

  const [academicYear, setAcademicYear] = useState('');
  const [yearOptions, setYearOptions] = useState<string[]>([]);
  const [routes, setRoutes] = useState<TransportRouteWithFees[]>([]);
  const [students, setStudents] = useState<TransportStudentFee[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [expandedRoutes, setExpandedRoutes] = useState<Set<string>>(new Set());

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');

  const [feeModal, setFeeModal] = useState<{
    routeId: string;
    stop: TransportStopFee;
    existingFeeId?: string;
    amount: string;
    cycle: TransportBillingCycle;
  } | null>(null);
  const [collectModal, setCollectModal] = useState<TransportStudentFee | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMode, setCollectMode] = useState<'cash' | 'upi' | 'cheque'>('cash');
  const [collectRemarks, setCollectRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const paymentCheck = useFeeCollectionWarning(collectModal?.student_id, Number(collectAmount));
  const paymentBusy = submitting || paymentCheck.checking;
  const lastExpandedYear = useRef('');

  /* ---- shared error handling ---- */
  const handleErr = (err: unknown, fallback: string) => {
    const msg =
      err instanceof APIError
        ? err.status === 404
          ? 'Transport fee API not found. Restart the backend (node server.js) and retry.'
          : err.message
        : fallback;
    alertCompat('Error', msg);
  };

  /* ---- 1) meta: years + classes, once on mount ---- */
  useEffect(() => {
    (async () => {
      try {
        const [allYears, classList] = await Promise.all([
          AcademicYearService.getAllYears(),
          ClassService.getClasses(),
        ]);
        const years = (allYears || []).map((y) => y.code).sort();
        setYearOptions(years);
        setClasses(classList || []);
        setAcademicYear((prev) => prev || years[years.length - 1] || '');
        if (!years.length) setLoading(false);
      } catch (err) {
        handleErr(err, 'Failed to load setup data');
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- 2) routes: only when the academic year changes ---- */
  const loadRoutes = useCallback(
    async (silent = false) => {
      if (!academicYear) return;
      if (!silent) setLoading(true);
      try {
        const res = await TransportFeeService.getRoutesWithFees(academicYear);
        const loaded = res.routes || [];
        setRoutes(loaded);
        if (lastExpandedYear.current !== academicYear && loaded.length > 0) {
          setExpandedRoutes(new Set(loaded.map((r) => r.id)));
          lastExpandedYear.current = academicYear;
        }
      } catch (err) {
        handleErr(err, 'Failed to load routes');
      } finally {
        setLoading(false);
      }
    },
    [academicYear],
  );

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  /* ---- 3) students: debounced search, independent of routes ---- */
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadStudents = useCallback(async () => {
    if (!academicYear) return;
    setStudentsLoading(true);
    try {
      const res = await TransportFeeService.getStudentFees({
        academic_year: academicYear,
        search: debouncedSearch || undefined,
        class_filter: classFilter || undefined,
      });
      setStudents(res.students || []);
    } catch (err) {
      handleErr(err, 'Failed to load students');
    } finally {
      setStudentsLoading(false);
    }
  }, [academicYear, debouncedSearch, classFilter]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  /* ---- pull to refresh ---- */
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadRoutes(true), loadStudents()]);
    setRefreshing(false);
  }, [loadRoutes, loadStudents]);

  /* ---- derived ---- */
  const stats = useMemo(() => {
    const totalStops = routes.reduce((n, r) => n + r.stops.length, 0);
    const unsetStops = routes.reduce((n, r) => n + r.stops.filter((s) => s.fee_not_set).length, 0);
    const configuredStops = totalStops - unsetStops;
    const totalDue = students.reduce(
      (n, s) => n + (s.fee_not_set ? 0 : Number(s.balance_due || 0)),
      0,
    );
    const collectable = students.filter((s) => s.can_collect).length;
    return {
      routes: routes.length,
      totalStops,
      configuredStops,
      unsetStops,
      students: students.length,
      totalDue,
      collectable,
    };
  }, [routes, students]);

  const allExpanded = routes.length > 0 && expandedRoutes.size >= routes.length;

  const toggleRoute = (id: string) =>
    setExpandedRoutes((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleAll = () =>
    setExpandedRoutes(allExpanded ? new Set() : new Set(routes.map((r) => r.id)));

  /* ---- fee modal ---- */
  const openFeeModal = (routeId: string, stop: TransportStopFee) =>
    setFeeModal({
      routeId,
      stop,
      existingFeeId: stop.fee?.id,
      amount: stop.fee ? String(stop.fee.fee_amount) : '',
      cycle: stop.fee?.billing_cycle || 'term',
    });

  const saveFee = async () => {
    if (!feeModal || !academicYear) return;
    const amount = Number(feeModal.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      alertCompat('Invalid amount', 'Enter a valid fee amount.');
      return;
    }
    setSubmitting(true);
    try {
      if (feeModal.existingFeeId) {
        await TransportFeeService.updateFee(feeModal.existingFeeId, {
          fee_amount: amount,
          billing_cycle: feeModal.cycle,
        });
      } else {
        await TransportFeeService.setFee({
          route_id: feeModal.routeId,
          stop_id: feeModal.stop.stop_id,
          academic_year: academicYear,
          fee_amount: amount,
          billing_cycle: feeModal.cycle,
        });
      }
      setFeeModal(null);
      await Promise.all([loadRoutes(true), loadStudents()]);
      alertCompat('Saved', 'Stop fee updated.');
    } catch (err) {
      handleErr(err, 'Failed to save fee');
    } finally {
      setSubmitting(false);
    }
  };

  /* ---- collect modal ---- */
  const openCollect = (student: TransportStudentFee) => {
    setCollectModal(student);
    setCollectAmount(String(student.balance_due ?? ''));
    setCollectMode('cash');
    setCollectRemarks('');
  };

  const handleCollect = async () => {
    if (!collectModal) return;
    const amount = Number(collectAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      alertCompat('Invalid amount', 'Enter a positive amount.');
      return;
    }
    const maxDue = Number(collectModal.balance_due || 0);
    if (amount > maxDue) {
      alertCompat('Amount too high', `Maximum collectable is ${fmtINR(maxDue)}.`);
      return;
    }
    setSubmitting(true);
    try {
      const result = await TransportFeeService.collect({
        student_id: collectModal.student_id,
        academic_year: academicYear,
        amount,
        payment_method: collectMode,
        transaction_ref: generateUUID(),
        remarks: collectRemarks.trim() || undefined,
      });
      setCollectModal(null);
      await loadStudents();
      alertCompat('Payment recorded', `Receipt ${result.receipt.receipt_no} — ${fmtINR(amount)}`);
    } catch (err) {
      paymentCheck.refresh();
      handleErr(err, 'Collection failed');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStickyHeader = () => (
    <View style={st.toolbar}>
      <LinearGradient
        colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[st.toolbarHead, !isWide && st.toolbarHeadCompact]}
      >
        <View style={st.yearBar}>
          <Ionicons name="calendar-outline" size={15} color={accountsPalette.gold} />
          <Text style={st.yearBarLabel}>Academic year</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.yearScroll}>
            {yearOptions.map((y) => (
              <YearChip key={y} st={st} label={y} active={academicYear === y} onPress={() => setAcademicYear(y)} />
            ))}
          </ScrollView>
        </View>
        <View style={[st.segmented, !isWide && st.segmentedCompact]} accessibilityRole="tablist">
          <Segment st={st} C={C} active={tab === 'routes'} icon="bus-outline" label="Routes & Stops" onPress={() => setTab('routes')} />
          <Segment st={st} C={C} active={tab === 'students'} icon="people-outline"
            label={`Students${stats.collectable > 0 ? ` (${stats.collectable} payable)` : ''}`}
            onPress={() => setTab('students')}
          />
        </View>
      </LinearGradient>
    </View>
  );

  const renderScrollableStats = () => (
    <View style={st.scrollableStatsBox}>
      <View style={st.statsRow}>
        <StatCard st={st} label="Routes" value={stats.routes} icon="bus-outline" color={C.accentDark} bg={C.surface} />
        <StatCard st={st} label="Stops configured" value={`${stats.configuredStops}/${stats.totalStops}`} icon="location-outline" color={C.ok} bg={C.okSoft} />
        <StatCard st={st} label={debouncedSearch || classFilter ? 'Students shown' : 'Students'} value={stats.students} icon="people-outline" color={C.accentDark} bg={C.surface} />
        <StatCard st={st} label={debouncedSearch || classFilter ? 'Due for results' : 'Total due'} value={fmtINR(stats.totalDue)} icon="wallet-outline" color={C.danger} bg={C.dangerSoft} />
      </View>
      {stats.unsetStops > 0 && tab === 'routes' && (
        <View style={st.warnBanner}>
          <Ionicons name="alert-circle-outline" size={17} color={C.warn} />
          <Text style={st.warnText}>
            <Text style={st.warnStrong}>{stats.unsetStops} stop{stats.unsetStops === 1 ? '' : 's'} missing a fee.</Text>{' '}
            Use Set fee beside each stop to make its students eligible for billing.
          </Text>
        </View>
      )}
    </View>
  );

  const refreshControl = (
    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.accent} colors={[C.accent]} />
  );

  /* ------------------------------------------------------------------ */
  return (
    <TourTarget id="screen.accounts-transport-fees.overview" native><View style={st.root}>
      {!shellActive && <AdminHeader title="Transport Fees" showBackButton />}

      <TourTarget id="screen.accounts-transport-fees.workspace" native><View style={st.contentWrap}>
        {renderStickyHeader()}

        {loading ? (
          <LogoLoader />
        ) : tab === 'routes' ? (
          routes.length === 0 ? (
            <View style={st.empty}>
              <LinearGradient colors={[C.accentSoft, C.canvas]} style={st.emptyIconBg}>
                <Ionicons name="bus-outline" size={26} color={C.accentDark} />
              </LinearGradient>
              <Text style={st.emptyTitle}>{academicYear ? 'No routes configured' : 'No academic years available'}</Text>
              <Text style={st.emptyText}>
                {academicYear ? 'Create routes and stops in Admin → Transport before setting fees.' : 'Set up an academic year to view routes and stop fees.'}
              </Text>
            </View>
          ) : (
            <FlatList
              style={st.list}
              data={routes}
              keyExtractor={(r) => r.id}
              refreshControl={refreshControl}
              contentContainerStyle={st.listPad}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <View>
                  {renderScrollableStats()}
                  <View style={st.listHeader}>
                    <View>
                      <Text style={st.listHeaderTitle}>Route fee setup</Text>

                    </View>
                    <Pressable {...accountsCardHover} accessibilityRole="button" style={[st.expandAllBtn, webCursor]} onPress={toggleAll}>
                      <Ionicons
                        name={allExpanded ? 'contract-outline' : 'expand-outline'}
                        size={13}
                        color={C.accentDark}
                      />
                      <Text style={st.expandAllText}>{allExpanded ? 'Collapse all' : 'Expand all'}</Text>
                    </Pressable>
                  </View>
                </View>
              }
              renderItem={({ item, index }) => {
                const expanded = expandedRoutes.has(item.id);
                const unset = item.stops.filter((s) => s.fee_not_set).length;
                const configured = item.stops.length - unset;
                const coverage = item.stops.length ? Math.round((configured / item.stops.length) * 100) : 0;
                return (
                  <Animated.View style={st.listItem} entering={FadeInDown.delay(Math.min(index, 8) * 35).duration(320)}>
                    <View style={st.routeCard}>
                      <Pressable
                        {...dashboardData({ accountsSweep: isDark ? 'dark-panel' : 'light-panel' })}
                        accessibilityRole="button"
                        accessibilityLabel={item.name}
                        accessibilityState={{ expanded }}
                        style={[st.routeHeader, webCursor]}
                        onPress={() => toggleRoute(item.id)}
                      >
                        <View style={st.routeIconWrap}>
                          <Ionicons name="bus-outline" size={18} color={C.accentDark} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={st.routeName} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={st.routeMeta} numberOfLines={1}>
                            {item.bus_no ? `Bus ${item.bus_no}` : 'No bus assigned'}
                            {' · '}
                            {item.stops.length} stop{item.stops.length === 1 ? '' : 's'}
                          </Text>
                          <View style={st.routeProgressRow}>
                            <View style={st.routeProgressTrack}>
                              <View
                                style={[
                                  st.routeProgressFill,
                                  {
                                    width: `${coverage}%`,
                                    backgroundColor: unset > 0 ? C.warn : C.ok,
                                  },
                                ]}
                              />
                            </View>
                            <Text style={[st.routeCoverage, unset > 0 && st.routeCoverageWarn]}>
                              {configured}/{item.stops.length} configured
                            </Text>
                          </View>
                        </View>
                        <View style={st.routeBadges}>
                          {unset > 0 && (
                            <View style={st.badgeWarn}>
                              <Text style={st.badgeWarnText}>{unset} missing</Text>
                            </View>
                          )}
                        </View>
                        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={C.faint} />
                      </Pressable>
                      {expanded && (
                        <View style={st.stopsBox}>
                          {item.stops.length === 0 ? (
                            <Text style={st.noStops}>No stops on this route yet.</Text>
                          ) : (
                            item.stops.map((stop) => (
                              <StopRow
                                key={stop.stop_id}
                                stop={stop}
                                compact={compact}
                                st={st}
                                C={C}
                                onEdit={() => openFeeModal(item.id, stop)}
                              />
                            ))
                          )}
                        </View>
                      )}
                    </View>
                  </Animated.View>
                );
              }}
            />
          )
        ) : (
          <FlatList
              style={st.list}
              data={students}
              keyExtractor={(s) => s.student_id}
              refreshControl={refreshControl}
              contentContainerStyle={st.listPad}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <View>
                  {renderScrollableStats()}
                  <View style={st.studentFilters}>
                    <View style={st.searchWrap}>
                      <Ionicons name="search-outline" size={18} color={C.faint} />
                      <AppTextInput
                        style={[ds.inputInChrome, st.searchInput]}
                        placeholder="Search name or admission no…"
                        placeholderTextColor={C.faint}
                        accessibilityLabel="Search transport students"
                        value={search}
                        onChangeText={setSearch}
                      />
                      {studentsLoading ? (
                        <ActivityIndicator size="small" color={C.accent} />
                      ) : (
                        search.length > 0 && (
                          <Pressable onPress={() => setSearch('')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Clear search">
                            <Ionicons name="close-circle" size={18} color={C.faint} />
                          </Pressable>
                        )
                      )}
                    </View>
                    <TourScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filterRow}>
                      <Pressable
                        style={[st.filterChip, !classFilter && st.filterActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: !classFilter }}
                        onPress={() => setClassFilter('')}
                      >
                        <Text style={[st.filterText, !classFilter && st.filterTextActive]}>All classes</Text>
                      </Pressable>
                      {classes.map((c) => (
                        <Pressable
                          key={c.id}
                          style={[st.filterChip, classFilter === c.id && st.filterActive]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: classFilter === c.id }}
                          onPress={() => setClassFilter(classFilter === c.id ? '' : c.id)}
                        >
                          <Text style={[st.filterText, classFilter === c.id && st.filterTextActive]}>{c.name}</Text>
                        </Pressable>
                      ))}
                    </TourScrollView>
                  </View>
                </View>
              }
              ListEmptyComponent={
                <View style={st.empty}>
                  <LinearGradient colors={[C.accentSoft, C.canvas]} style={st.emptyIconBg}>
                    <Ionicons name="people-outline" size={26} color={C.accentDark} />
                  </LinearGradient>
                  <Text style={st.emptyTitle}>
                    {studentsLoading ? 'Loading students…' : debouncedSearch || classFilter ? 'No matching students' : 'No transport students'}
                  </Text>
                  {!studentsLoading && <Text style={st.emptyText}>
                    {debouncedSearch || classFilter
                      ? 'Try clearing the search or class filter.'
                      : academicYear ? `Assign students to routes in Admin → Transport for ${academicYear}.` : 'Set up an academic year to view transport students.'}
                  </Text>}
                  {!studentsLoading && (debouncedSearch || classFilter) && (
                    <Pressable {...accountsCardHover} accessibilityRole="button" style={[st.expandAllBtn, st.clearFilters, webCursor]} onPress={() => { setSearch(''); setClassFilter(''); }}>
                      <Text style={st.expandAllText}>Clear filters</Text>
                    </Pressable>
                  )}
                </View>
              }
              renderItem={({ item, index }) => (
                <Animated.View style={st.listItem} entering={FadeInDown.delay(Math.min(index, 8) * 35).duration(320)}>
                  <View style={st.studentCard}>
                    <View
                      style={[st.studentAccent, { backgroundColor: item.fee_not_set ? C.warn : item.can_collect ? C.accent : C.ok }]}
                    />
                    <View style={st.studentBody}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={st.studentName} numberOfLines={1}>
                          {item.student_name}
                        </Text>
                        <Text style={st.studentMeta} numberOfLines={1}>
                          {item.admission_no}
                          {item.class_name ? ` · ${item.class_name}` : ''}
                          {item.section_name ? ` ${item.section_name}` : ''}
                        </Text>
                        <View style={st.routePill}>
                          <Ionicons name="bus-outline" size={11} color={C.accentDark} />
                          <Text style={st.routePillText} numberOfLines={1}>
                            {item.route_name} → {item.stop_name || 'No stop'}
                          </Text>
                        </View>
                      </View>
                      <View style={st.studentRight}>
                        {item.fee_not_set ? (
                          <View style={st.notSetBadge}>
                            <Text style={st.notSetText}>Fee not set</Text>
                          </View>
                        ) : (
                          <>
                            <Text style={[st.studentDue, !Number(item.balance_due) && st.studentPaid]}>{fmtINR(item.balance_due ?? 0)} due</Text>
                            <Text style={st.studentDueLabel}>
                              {item.paid_amount > 0 ? `Paid ${fmtINR(item.paid_amount)}` : 'No payment recorded'}
                            </Text>
                          </>
                        )}
                        {item.can_collect && (
                          <Pressable {...accountsCardHover} accessibilityRole="button" accessibilityLabel={`Collect from ${item.student_name}`} style={[st.collectBtn, webCursor]} onPress={() => openCollect(item)}>
                            <Ionicons name="cash-outline" size={13} color="#fff" />
                            <Text style={st.collectBtnText}>Collect</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </View>
                </Animated.View>
              )}
            />
        )}
      </View></TourTarget>

      {/* Fee modal */}
      <Modal visible={!!feeModal} transparent animationType={isWide ? 'fade' : 'slide'} onRequestClose={() => setFeeModal(null)}>
        <Pressable style={[st.overlay, isWide && st.overlayWide]} onPress={() => setFeeModal(null)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.sheetKv}>
            <Pressable accessibilityViewIsModal style={[st.sheet, isWide && st.sheetWide]} onPress={() => {}}>
              <TourScrollView style={sheetScroll} keyboardShouldPersistTaps="handled">
                {!isWide && <View style={st.sheetHandle} />}
                <View style={st.sheetHeader}>
                  <LinearGradient colors={[accountsPalette.plum, accountsPalette.primary]} style={st.sheetIconBg}>
                    <Ionicons name="location" size={20} color={accountsPalette.gold} />
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.sheetTitle} numberOfLines={1}>
                      {feeModal?.existingFeeId ? 'Edit stop fee' : 'Set stop fee'}
                    </Text>
                    <Text style={st.sheetSub} numberOfLines={1}>
                      {feeModal?.stop.stop_name} · {academicYear}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={() => setFeeModal(null)} style={[st.closeBtn, webCursor]}>
                    <Ionicons name="close" size={19} color={C.accentDark} />
                  </Pressable>
                </View>
                <Text style={st.fieldLabel}>Fee amount (₹)</Text>
                <AppTextInput
                  style={st.fieldInput}
                  accessibilityLabel="Fee amount"
                  keyboardType="numeric"
                  placeholder="e.g. 900"
                  placeholderTextColor={C.faint}
                  value={feeModal?.amount ?? ''}
                  onChangeText={(v) => feeModal && setFeeModal({ ...feeModal, amount: v })}
                />
                <Text style={st.fieldLabel}>Billing cycle</Text>
                <View style={st.cycleRow}>
                  {BILLING_CYCLES.map((c) => (
                    <Pressable
                      key={c}
                      style={[st.filterChip, feeModal?.cycle === c && st.filterActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: feeModal?.cycle === c }}
                      onPress={() => feeModal && setFeeModal({ ...feeModal, cycle: c })}
                    >
                      <Text style={[st.filterText, feeModal?.cycle === c && st.filterTextActive]}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable {...(!submitting ? accountsCardHover : {})} accessibilityRole="button" style={[st.primaryBtn, webCursor]} onPress={saveFee} disabled={submitting}>
                  {submitting ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryBtnText}>Save fee</Text>}
                </Pressable>
              </TourScrollView>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* Collect modal */}
      <Modal visible={!!collectModal} transparent animationType={isWide ? 'fade' : 'slide'} onRequestClose={() => setCollectModal(null)}>
        <Pressable style={[st.overlay, isWide && st.overlayWide]} onPress={() => setCollectModal(null)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.sheetKv}>
            <Pressable accessibilityViewIsModal style={[st.sheet, isWide && st.sheetWide]} onPress={() => {}}>
              <TourScrollView style={sheetScroll} keyboardShouldPersistTaps="handled">
                {!isWide && <View style={st.sheetHandle} />}
                <View style={st.sheetHeader}>
                  <LinearGradient colors={[accountsPalette.plum, accountsPalette.primary]} style={st.sheetIconBg}>
                    <Ionicons name="cash" size={20} color={accountsPalette.gold} />
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.sheetTitle} numberOfLines={1}>
                      Collect transport fee
                    </Text>
                    <Text style={st.sheetSub} numberOfLines={1}>
                      {collectModal?.student_name} · {collectModal?.stop_name}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={() => setCollectModal(null)} style={[st.closeBtn, webCursor]}>
                    <Ionicons name="close" size={19} color={C.accentDark} />
                  </Pressable>
                </View>
                <Text style={st.fieldLabel}>
                  Amount (max {fmtINR(Number(collectModal?.balance_due || 0))})
                </Text>
                <AppTextInput
                  style={st.fieldInput}
                  accessibilityLabel="Fee amount"
                  keyboardType="numeric"
                  value={collectAmount}
                  onChangeText={setCollectAmount}
                />
                <FeeCollectionWarning warning={paymentCheck.warning} />
                <Text style={st.fieldLabel}>Payment mode</Text>
                <View style={st.cycleRow}>
                  {PAYMENT_MODES.map((m) => (
                    <Pressable
                      key={m.id}
                      style={[st.payChip, collectMode === m.id && st.payChipActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: collectMode === m.id }}
                      onPress={() => setCollectMode(m.id)}
                    >
                      <Ionicons name={m.icon} size={14} color={collectMode === m.id ? C.ok : C.sub} />
                      <Text style={[st.filterText, collectMode === m.id && st.payTextActive]}>{m.label}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={st.fieldLabel}>Remarks</Text>
                <AppTextInput
                  style={st.remarksInput}
                  multiline
                  value={collectRemarks}
                  onChangeText={setCollectRemarks}
                  placeholder="e.g. Partial for April, receipt note…"
                  placeholderTextColor={C.faint}
                />
                <Pressable
                  {...(!paymentBusy ? accountsCardHover : {})}
                  accessibilityRole="button"
                  style={[st.primaryBtn, webCursor]}
                  onPress={handleCollect}
                  disabled={paymentBusy}
                >
                  {paymentBusy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={st.primaryBtnText}>Collect & generate receipt</Text>
                  )}
                </Pressable>
              </TourScrollView>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </View></TourTarget>
  );
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */
const getStyles = (C: TransportColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: C.canvas },
  contentWrap: { flex: 1 },
  toolbar: { width: '100%', maxWidth: 1320, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 9 },
  toolbarHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    padding: 8, borderRadius: 13, borderTopWidth: 2, borderTopColor: accountsPalette.accent,
  },
  toolbarHeadCompact: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  yearBar: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  yearBarLabel: { fontSize: 12, fontWeight: '700', color: '#FFF3F9' },
  yearScroll: { gap: 4, alignItems: 'center' },
  yearChip: { minHeight: 34, paddingHorizontal: 8, borderRadius: 8, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  yearChipActive: { backgroundColor: accountsPalette.gold },
  yearChipText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  yearChipTextActive: { color: accountsPalette.ink },
  segmented: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 9, backgroundColor: C.canvas },
  segmentedCompact: { width: '100%' },
  segBtn: {
    flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, minHeight: 36, paddingHorizontal: 9, borderRadius: 7,
  },
  segBtnActive: { backgroundColor: accountsPalette.plum },
  segBtnPressed: { backgroundColor: C.accentSoft },
  segText: { fontSize: 12, fontWeight: '700', color: C.sub },
  segTextActive: { color: '#FFFFFF' },
  scrollableStatsBox: { gap: 7, marginBottom: 7 },
  statsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  statCard: {
    flexGrow: 1, flexBasis: '22%', minWidth: 124, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 6, gap: 7, borderRadius: 10, borderWidth: 1, borderColor: C.line,
  },
  statCopy: { flex: 1, minWidth: 0 },
  statIconWrap: { width: 27, height: 27, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 16, lineHeight: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11, color: C.sub, fontWeight: '600' },
  warnBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 7,
    borderRadius: 9, borderWidth: 1, borderColor: C.warnLine, backgroundColor: C.warnSoft,
  },
  warnText: { flex: 1, fontSize: 12, color: C.warnDeep, lineHeight: 17 },
  warnStrong: { fontWeight: '800' },

  /* list chrome */
  list: { width: '100%', maxWidth: 1320, flex: 1, alignSelf: 'center' },
  listPad: { width: '100%', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 24 },
  listItem: { width: '100%' },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 8 },
  listHeaderTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  expandAllBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    minHeight: 34, paddingHorizontal: 8, borderRadius: 8, backgroundColor: C.accentSoft,
  },
  expandAllText: { fontSize: 11, fontWeight: '800', color: C.accentDark },
  clearFilters: { marginTop: 9 },
  routeCard: { backgroundColor: C.surface, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  routeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9 },
  routeIconWrap: {
    width: 33,
    height: 33,
    borderRadius: 8,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeName: { fontSize: 16, fontWeight: '800', color: C.ink },
  routeMeta: { fontSize: 12, color: C.sub, marginTop: 2 },
  routeProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  routeProgressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: C.hairline,
    overflow: 'hidden',
  },
  routeProgressFill: { height: '100%', borderRadius: 999 },
  routeCoverage: { fontSize: 10, fontWeight: '800', color: C.ok },
  routeCoverageWarn: { color: C.warn },
  routeBadges: { flexDirection: 'row', gap: 6, flexShrink: 0 },
  badgeWarn: { backgroundColor: C.warnSoft2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeWarnText: { fontSize: 10, fontWeight: '800', color: C.warn },
  stopsBox: { borderTopWidth: 1, borderTopColor: C.hairline, backgroundColor: C.canvas },
  noStops: { padding: 16, fontSize: 13, color: C.faint, fontStyle: 'italic' },

  /* stop row */
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: C.hairline,
  },
  stopOrderBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopOrderText: { fontSize: 11, fontWeight: '800', color: C.accentDark },
  stopName: { fontSize: 14, fontWeight: '700', color: C.body },
  stopMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  stopMeta: { fontSize: 11, color: C.faint },
  stopMetaDot: { fontSize: 11, color: '#CBD5E1' },
  stopRight: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stopRightCompact: { flexDirection: 'column', alignItems: 'flex-end', gap: 3 },
  stopFee: { fontSize: 15, fontWeight: '800', color: C.ok },
  notSetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.warnSoft2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  notSetText: { fontSize: 10, fontWeight: '800', color: C.warn },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.accentSoft,
    paddingHorizontal: 10,
    minHeight: 35,
    borderRadius: 8,
  },
  editBtnWarn: { backgroundColor: C.warnSoft, borderWidth: 1, borderColor: C.warnLine },
  editBtnText: { fontSize: 11, fontWeight: '800', color: C.accentDark },
  editBtnTextWarn: { color: C.warn },

  /* search + filters */
  studentFilters: { padding: 7, marginBottom: 7, borderRadius: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
    paddingHorizontal: 9,
    minHeight: 42,
    borderRadius: 8,
    backgroundColor: C.canvas,
    borderWidth: 1,
    borderColor: C.line,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, color: C.ink },
  filterRow: { gap: 5, paddingRight: 6 },
  filterChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    minHeight: 34,
    justifyContent: 'center',
  },
  filterActive: { backgroundColor: C.accentSoft, borderColor: C.accent },
  filterText: { fontSize: 12, fontWeight: '600', color: C.sub },
  filterTextActive: { color: C.accentDark, fontWeight: '800' },

  /* student card */
  studentCard: {
    backgroundColor: C.surface,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.line,
    overflow: 'hidden',
  },
  studentAccent: { height: 3 },
  studentBody: { flexDirection: 'row', alignItems: 'center', padding: 9, gap: 8 },
  studentName: { fontSize: 15, fontWeight: '800', color: C.ink },
  studentMeta: { fontSize: 12, color: C.sub, marginTop: 2 },
  routePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    backgroundColor: C.accentSoft,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '100%',
  },
  routePillText: { fontSize: 11, color: C.accentDark, fontWeight: '600', flexShrink: 1 },
  studentRight: { alignItems: 'flex-end', gap: 6 },
  studentDue: { fontSize: 14, fontWeight: '800', color: C.danger, fontVariant: ['tabular-nums'] },
  studentPaid: { color: C.ok },
  studentDueLabel: { fontSize: 10, color: C.faint, fontWeight: '700' },
  collectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: accountsPalette.plum,
    minHeight: 34,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 8,
  },
  collectBtnText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  /* empty */
  empty: { alignItems: 'center', padding: 20, margin: 14, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface },
  emptyIconBg: {
    width: 52,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: C.ink },
  emptyText: { fontSize: 14, color: C.sub, textAlign: 'center', marginTop: 6, maxWidth: 320, lineHeight: 20 },

  /* modal */
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  overlayWide: { justifyContent: 'center', padding: 16 },
  sheetKv: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  sheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  sheetWide: { borderRadius: 16 },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: C.accentSoft },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: C.line, alignSelf: 'center', marginBottom: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  sheetIconBg: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: C.ink },
  sheetSub: { fontSize: 13, color: C.sub, marginTop: 2 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: C.sub, marginTop: 14, marginBottom: 6 },
  fieldInput: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    backgroundColor: C.canvas,
    color: C.ink,
  },
  remarksInput: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    backgroundColor: C.canvas,
    color: C.ink,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  cycleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  payChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    minHeight: 34,
  },
  payChipActive: { backgroundColor: C.okSoft, borderColor: C.ok },
  payTextActive: { color: C.ok, fontWeight: '800' },
  primaryBtn: { marginTop: 16, backgroundColor: accountsPalette.plum, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
