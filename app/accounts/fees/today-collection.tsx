import { TourTarget } from '@/src/features/app-tour';
import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  StatusBar,
  Platform,
  RefreshControl,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AppTextInput from '@/src/components/AppTextInput';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeIn,
  FadeInDown,
} from 'react-native-reanimated';
import AdminHeader from '../../../src/components/AdminHeader';
import LogoLoader from '../../../src/components/LogoLoader';
import PaymentDeletionActions from '../../../src/components/accounts/PaymentDeletionActions';
import CollectionReportColumnSelector from '../../../src/components/accounts/CollectionReportColumnSelector';
import CashDenominationCalculator from '../../../src/components/accounts/CashDenominationCalculator';
import { useAuth } from '../../../src/hooks/useAuth';
import {
  useCollectionReportColumns,
  useCollectionReportDenominations,
} from '../../../src/hooks/useCollectionReportColumns';
import { useTheme } from '../../../src/hooks/useTheme';
import { useAccountsWebChrome } from '../../../src/contexts/AccountsWebChromeContext';
import { FeeService } from '../../../src/services/feeService';
import { FeeTransaction } from '../../../src/types/models';
import { SCHOOL_NAME } from '../../../src/constants/school';
import { accountsPalette } from '../../../src/styles/clayTokens';
import { DASHBOARD_SIDEBAR_COLLAPSED, DASHBOARD_SIDEBAR_EXPANDED } from '../../../src/components/DashboardWebSidebar';
import { accountsCardHover } from '../../../src/components/accounts/AccountsHoverStyles';
import { alertCompat } from '../../../src/utils/crossPlatformAlert';
import {
  PAYMENT_MODES,
  buildCashDenominationBreakdownFromPieces,
  calculateCashDenominations,
  computeCollectionTotals,
  exportCollectionCsv,
  formatAmount,
  formatClassSection,
  formatPaymentMethod,
  formatTime,
  piecesFromCashDenominationBreakdown,
  printCollectionReport,
  type CashDenominationPieces,
  type PaymentMode,
} from '../../../src/utils/collectionReport';

type PaymentFilter = 'all' | PaymentMode;

interface CollectionFilters {
  paymentMode: PaymentFilter;
  feeType: string;
  search: string;
}

const EMPTY_FILTERS: CollectionFilters = {
  paymentMode: 'all',
  feeType: 'all',
  search: '',
};

const ACCENT = accountsPalette.primary;
const ACCENT_SOFT = accountsPalette.selected;
const ACCENT_DEEP = accountsPalette.plum;
const MONEY = '#087856';
const webCursor = Platform.OS === 'web' ? { cursor: 'pointer' } as const : undefined;
const collectionSurface = (isDark: boolean) => isDark ? accountsPalette.nightPanel : '#FFFFFF';
const collectionBorder = (isDark: boolean) => isDark ? accountsPalette.nightBorder : accountsPalette.border;
const collectionMuted = (isDark: boolean) => isDark ? accountsPalette.nightMuted : accountsPalette.muted;
const collectionAccent = (isDark: boolean) => isDark ? '#DFC2F3' : ACCENT_DEEP;

function applyCollectionFilters(rows: FeeTransaction[], filters: CollectionFilters): FeeTransaction[] {
  let list = rows;
  if (filters.paymentMode !== 'all') {
    list = list.filter((tx) => String(tx.payment_method ?? '').toLowerCase() === filters.paymentMode);
  }
  if (filters.feeType !== 'all') {
    list = list.filter((tx) => (tx.fee_type ?? '') === filters.feeType);
  }
  const q = filters.search.trim().toLowerCase();
  if (q) {
    list = list.filter((tx) => {
      const name = (tx.student_name ?? '').toLowerCase();
      const adm = (tx.admission_no ?? '').toLowerCase();
      const ref = (tx.transaction_ref ?? '').toLowerCase();
      const father = (tx.father_name ?? '').toLowerCase();
      const receipt = String(tx.receipt_no ?? '').toLowerCase();
      const feeType = (tx.fee_type ?? '').toLowerCase();
      return (
        name.includes(q) ||
        adm.includes(q) ||
        ref.includes(q) ||
        father.includes(q) ||
        receipt.includes(q) ||
        feeType.includes(q)
      );
    });
  }
  return list;
}

function buildFilterNote(filters: CollectionFilters): string | undefined {
  const parts: string[] = [];
  if (filters.paymentMode !== 'all') parts.push(`Payment: ${formatPaymentMethod(filters.paymentMode)}`);
  if (filters.feeType !== 'all') parts.push(`Fee: ${filters.feeType}`);
  if (filters.search.trim()) parts.push(`Search: ${filters.search.trim()}`);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function hasActiveCollectionFilters(filters: CollectionFilters): boolean {
  return filters.paymentMode !== 'all' || filters.feeType !== 'all' || filters.search.trim().length > 0;
}

const toDateInput = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

function todayRange() {
  const today = toDateInput(new Date());
  return { today, fromDate: today, toDate: `${today}T23:59:59` };
}

function formatTodayLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00`);
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortDate(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00`);
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function CollectionButton({
  children, onPress, disabled, primary = false, accessibilityLabel, expanded, isDark,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  accessibilityLabel?: string;
  expanded?: boolean;
  isDark: boolean;
}) {
  return (
    <Pressable
      {...(!disabled ? accountsCardHover : {})}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, expanded }}
      style={({ pressed }) => [
        buttonStyles.base,
        webCursor,
        {
          borderColor: primary ? ACCENT_DEEP : collectionBorder(isDark),
          backgroundColor: primary ? ACCENT_DEEP : collectionSurface(isDark),
          opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

const buttonStyles = StyleSheet.create({
  base: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 10, minWidth: 42, minHeight: 42, gap: 6, borderRadius: 10, borderWidth: 1,
  },
  label: { fontSize: 12, fontWeight: '700' },
});

const TransactionCard = React.memo(function TransactionCard({
  item, index, isDark, wide, onChanged,
}: {
  item: FeeTransaction;
  index: number;
  isDark: boolean;
  wide: boolean;
  onChanged: () => void | Promise<void>;
}) {
  const text = isDark ? '#FFFFFF' : '#191120';
  const muted = collectionMuted(isDark);
  const accent = collectionAccent(isDark);
  const amount = (
    <View style={cardStyles.amountBlock}>
      <Text style={[cardStyles.amount, { color: isDark ? '#A7F3D0' : MONEY }]}>
        {formatAmount(Number(item.amount || 0))}
      </Text>
      <Text style={[cardStyles.time, { color: muted }]}>{formatTime(item.paid_at)}</Text>
    </View>
  );

  return (
    <Animated.View entering={Platform.OS === 'android' ? undefined : FadeInDown.delay(Math.min(index, 5) * 30).duration(250)}>
      <View style={[cardStyles.card, { backgroundColor: collectionSurface(isDark), borderColor: collectionBorder(isDark) }]}>
        <View style={[cardStyles.main, wide && cardStyles.mainWide]}>
          <View style={[cardStyles.identity, wide && cardStyles.identityWide]}>
            <View style={[cardStyles.avatar, { backgroundColor: isDark ? accountsPalette.nightSelected : ACCENT_SOFT }]}>
              <Text style={[cardStyles.avatarText, { color: accent }]}>{(item.student_name ?? '?').charAt(0).toUpperCase()}</Text>
            </View>
            <View style={cardStyles.name}>
              <Text style={[cardStyles.student, { color: text }]} numberOfLines={1}>{item.student_name ?? '—'}</Text>
              {item.father_name ? <Text style={[cardStyles.father, { color: muted }]} numberOfLines={1}>{item.father_name}</Text> : null}
            </View>
            {!wide && amount}
          </View>
          <View style={[cardStyles.payment, wide && cardStyles.paymentWide]}>
            <View style={cardStyles.metaRow}>
              <MetaChip label={item.fee_type ?? 'Fee'} isDark={isDark} />
              <MetaChip label={formatPaymentMethod(item.payment_method)} isDark={isDark} emphasis />
              <MetaChip label={formatClassSection(item.class_name, item.section_name)} isDark={isDark} />
            </View>
            <View style={cardStyles.detailRow}>
              <DetailCell label="Adm no." value={item.admission_no ?? '—'} color={muted} />
              {item.receipt_no != null && <DetailCell label="Receipt" value={String(item.receipt_no)} color={muted} />}
              <DetailCell label="Ref" value={item.transaction_ref ?? '—'} color={muted} />
            </View>
          </View>
          {wide && amount}
        </View>
        <PaymentDeletionActions transaction={item} isDark={isDark} onChanged={onChanged} />
      </View>
    </Animated.View>
  );
});

function MetaChip({ label, isDark, emphasis = false }: { label: string; isDark: boolean; emphasis?: boolean }) {
  const backgroundColor = emphasis
    ? (isDark ? accountsPalette.nightSelected : ACCENT_SOFT)
    : (isDark ? accountsPalette.nightCanvas : accountsPalette.canvas);
  return (
    <View style={[cardStyles.chip, { backgroundColor }]}>
      <Text style={[cardStyles.chipText, { color: emphasis ? collectionAccent(isDark) : collectionMuted(isDark) }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function DetailCell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={cardStyles.detailCell}>
      <Text style={[cardStyles.detailLabel, { color }]}>{label}</Text>
      <Text style={[cardStyles.detailValue, { color }]}>{value}</Text>
    </View>
  );
}

function SummaryStrip({
  totals, isDark, wide, name, date, filtered,
}: {
  totals: ReturnType<typeof computeCollectionTotals>;
  isDark: boolean;
  wide: boolean;
  name: string;
  date: string;
  filtered: boolean;
}) {
  const modeChips = PAYMENT_MODES.flatMap((mode) => {
    const bucket = totals.byMode[mode];
    return bucket?.count ? (
      <View key={mode} style={[sumStyles.modeChip, { borderColor: collectionBorder(isDark), backgroundColor: collectionSurface(isDark) }]}>
        <Text style={[sumStyles.modeLabel, { color: collectionMuted(isDark) }]}>{formatPaymentMethod(mode)}</Text>
        <Text style={[sumStyles.modeValue, { color: collectionAccent(isDark) }]}>{formatAmount(bucket.total)}</Text>
        <Text style={[sumStyles.modeLabel, { color: collectionMuted(isDark) }]}>· {bucket.count}</Text>
      </View>
    ) : [];
  });

  return (
    <View style={sumStyles.wrap}>
      <LinearGradient
        colors={[accountsPalette.ink, ACCENT_DEEP, ACCENT]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={[sumStyles.banner, wide && sumStyles.bannerWide]}
      >
        <View style={sumStyles.identity}>
          <Text style={sumStyles.scope}>Collected by {name}</Text>
          <View style={sumStyles.date}>
            <Ionicons name="calendar-outline" size={13} color={accountsPalette.gold} />
            <Text style={sumStyles.dateLabel}>{formatShortDate(date)}</Text>
          </View>
        </View>
        <View style={sumStyles.stats}>
          <View style={sumStyles.statCell}>
            <Text style={sumStyles.statLabel}>Transactions</Text>
            <Text style={sumStyles.statValue}>{totals.count}</Text>
          </View>
          <View style={sumStyles.statCell}>
            <Text style={sumStyles.statLabel}>{filtered ? 'Filtered total' : 'Grand total'}</Text>
            <Text style={[sumStyles.statValue, sumStyles.money]}>{formatAmount(totals.grandTotal)}</Text>
          </View>
        </View>
      </LinearGradient>
      {modeChips.length > 0 && <View style={sumStyles.modeRow}>{modeChips}</View>}
    </View>
  );
}

function FilterChip({
  label, active, onPress, isDark, count,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  isDark: boolean;
  count: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        filterStyles.chip,
        webCursor,
        {
          backgroundColor: active ? ACCENT_DEEP : collectionSurface(isDark),
          borderColor: active ? ACCENT_DEEP : collectionBorder(isDark),
        },
      ]}
    >
      <Text style={[filterStyles.chipText, { color: active ? '#FFFFFF' : collectionMuted(isDark) }]}>
        {label}{count > 0 ? `  ${count}` : ''}
      </Text>
    </Pressable>
  );
}

function CollectionFiltersPanel({
  expanded,
  onToggle,
  isDark,
  filters,
  onChange,
  onClear,
  feeTypes,
  allRows,
}: {
  expanded: boolean;
  onToggle: () => void;
  isDark: boolean;
  filters: CollectionFilters;
  onChange: (patch: Partial<CollectionFilters>) => void;
  onClear: () => void;
  feeTypes: string[];
  allRows: FeeTransaction[];
}) {
  const chipText = collectionMuted(isDark);
  const refinementCount = Number(filters.paymentMode !== 'all') + Number(filters.feeType !== 'all');
  const active = hasActiveCollectionFilters(filters);
  const [searchFocused, setSearchFocused] = useState(false);

  const modeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allRows.length };
    for (const mode of PAYMENT_MODES) {
      counts[mode] = allRows.filter((tx) => String(tx.payment_method ?? '').toLowerCase() === mode).length;
    }
    return counts;
  }, [allRows]);

  const feeTypeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allRows.length };
    for (const ft of feeTypes) {
      counts[ft] = allRows.filter((tx) => tx.fee_type === ft).length;
    }
    return counts;
  }, [allRows, feeTypes]);

  return (
    <View style={filterStyles.wrap}>
      <View style={filterStyles.toolbar}>
        <View style={[filterStyles.searchInner, {
          backgroundColor: collectionSurface(isDark),
          borderColor: searchFocused ? collectionAccent(isDark) : collectionBorder(isDark),
        }]}>
          <Ionicons name="search-outline" size={17} color={chipText} />
          <AppTextInput
            style={[filterStyles.searchInput, {
              color: isDark ? '#FFFFFF' : '#17111D',
              backgroundColor: 'transparent',
              borderWidth: 0,
              ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
            } as any]}
            placeholder="Name, admission no. or receipt"
            placeholderTextColor={chipText}
            accessibilityLabel="Search collection transactions"
            value={filters.search}
            onChangeText={(search) => onChange({ search })}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
          {filters.search.trim().length > 0 && (
            <Pressable onPress={() => onChange({ search: '' })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search" style={webCursor}>
              <Ionicons name="close-circle" size={18} color={chipText} />
            </Pressable>
          )}
        </View>
        <CollectionButton onPress={onToggle} isDark={isDark} expanded={expanded}>
          <Ionicons name="options-outline" size={16} color={collectionAccent(isDark)} />
          <Text style={[buttonStyles.label, { color: collectionAccent(isDark) }]}>Filters{refinementCount > 0 ? ` (${refinementCount})` : ''}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={13} color={collectionAccent(isDark)} />
        </CollectionButton>
      </View>
      {active && (
        <View style={filterStyles.activeRow}>
          <Text style={[filterStyles.activeSummary, { color: chipText }]}>{buildFilterNote(filters)}</Text>
          <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear all filters" style={webCursor}>
            <Text style={[filterStyles.clearText, { color: collectionAccent(isDark) }]}>Clear all</Text>
          </Pressable>
        </View>
      )}
      {expanded ? (
        <Animated.View
          entering={FadeIn.duration(220)}
          style={[
            filterStyles.panel,
            { backgroundColor: collectionSurface(isDark), borderColor: collectionBorder(isDark) },
          ]}
        >
          <Text style={[filterStyles.label, { color: chipText }]}>Payment mode</Text>
          <View style={filterStyles.chipRow}>
            <FilterChip
              label="All modes"
              active={filters.paymentMode === 'all'}
              onPress={() => onChange({ paymentMode: 'all' })}
              isDark={isDark}
              count={modeCounts.all}
            />
            {PAYMENT_MODES.map((mode) => {
              const count = modeCounts[mode] ?? 0;
              if (count === 0 && filters.paymentMode !== mode) return null;
              return (
                <FilterChip
                  key={mode}
                  label={formatPaymentMethod(mode)}
                  active={filters.paymentMode === mode}
                  onPress={() => onChange({ paymentMode: mode })}
                  isDark={isDark}
                  count={count}
                />
              );
            })}
          </View>

          <Text style={[filterStyles.label, { color: chipText, marginTop: 4 }]}>Fee type</Text>
          <View style={filterStyles.chipRow}>
            <FilterChip
              label="All fees"
              active={filters.feeType === 'all'}
              onPress={() => onChange({ feeType: 'all' })}
              isDark={isDark}
              count={feeTypeCounts.all}
            />
            {feeTypes.map((ft) => (
              <FilterChip
                key={ft}
                label={ft}
                active={filters.feeType === ft}
                onPress={() => onChange({ feeType: ft })}
                isDark={isDark}
                count={feeTypeCounts[ft] ?? 0}
              />
            ))}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

export default function TodayCollectionScreen() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const { shellActive, sidebarCollapsed } = useAccountsWebChrome();
  const { width: viewportWidth } = useWindowDimensions();
  const sidebarWidth = sidebarCollapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED;
  const contentWidth = shellActive ? viewportWidth - sidebarWidth : viewportWidth;
  const wide = contentWidth >= 940;
  const wideRows = contentWidth >= 700;
  const shortActionLabels = contentWidth < 480;
  const styles = useMemo(() => getStyles(isDark), [isDark]);

  const [allRows, setAllRows] = useState<FeeTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [reportSettingsOpen, setReportSettingsOpen] = useState(false);
  const [filters, setFilters] = useState<CollectionFilters>(EMPTY_FILTERS);
  const [schoolFeeTypes, setSchoolFeeTypes] = useState<string[]>([]);

  const { today } = useMemo(() => todayRange(), []);
  const [reportDate, setReportDate] = useState(today);
  const accountantId = user?.userId || user?.id || null;
  const accountantName =
    user?.displayName || user?.display_name || user?.name || 'Accountant';
  const {
    columns: reportColumns,
    hydrated: reportColumnsHydrated,
    saveError: reportColumnsSaveError,
    toggleColumn: toggleReportColumn,
  } = useCollectionReportColumns(String(accountantId || 'accounts'));
  const {
    includeDenominations,
    hydrated: denominationsHydrated,
    saveError: denominationsSaveError,
    toggleDenominations,
  } = useCollectionReportDenominations(String(accountantId || 'accounts'));
  const [denominationPieces, setDenominationPieces] = useState<CashDenominationPieces>(() =>
    piecesFromCashDenominationBreakdown(calculateCashDenominations(0)),
  );
  const [denominationSeedKey, setDenominationSeedKey] = useState<string | null>(null);

  const reportMeta = useMemo(
    () => ({
      schoolName: SCHOOL_NAME,
      accountantName,
      dateLabel: formatTodayLabel(reportDate),
      dateIso: reportDate,
      filterNote: buildFilterNote(filters),
    }),
    [accountantName, reportDate, filters],
  );

  const feeTypes = useMemo(() => {
    const set = new Set<string>(schoolFeeTypes);
    for (const row of allRows) {
      if (row.fee_type) set.add(row.fee_type);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allRows, schoolFeeTypes]);

  React.useEffect(() => {
    FeeService.getFeeTypes()
      .then((types) => {
        const names = types
          .map((t) => t.name?.trim())
          .filter((name): name is string => Boolean(name));
        setSchoolFeeTypes(Array.from(new Set(names)));
      })
      .catch(() => setSchoolFeeTypes([]));
  }, []);

  const filteredRows = useMemo(
    () => applyCollectionFilters(allRows, filters),
    [allRows, filters],
  );

  const totals = useMemo(() => computeCollectionTotals(filteredRows), [filteredRows]);
  const cashTotal = totals.byMode.cash?.total || 0;
  const filtersActive = hasActiveCollectionFilters(filters);

  // Re-seed the calculator when the cash total changes so print always starts from a sensible suggestion.
  React.useEffect(() => {
    const seedKey = `${reportDate}:${cashTotal}`;
    if (denominationSeedKey === seedKey) return;
    setDenominationPieces(piecesFromCashDenominationBreakdown(calculateCashDenominations(cashTotal)));
    setDenominationSeedKey(seedKey);
  }, [cashTotal, denominationSeedKey, reportDate]);

  const loadData = useCallback(async (): Promise<FeeTransaction[]> => {
    if (!accountantId) {
      setAllRows([]);
      return [];
    }
    const result = await FeeService.getTodayCollection();
    if (result.date) {
      setReportDate(result.date);
    }
    const collectorKey = String(accountantId ?? '');
    const resultCollectorKey = String(result.collector_id ?? '');
    const scoped = result.transactions.filter((tx) => {
      if (tx.deletion_status === 'DELETED') return false;
      const receivedBy = String(tx.received_by_id ?? '');
      return (
        !collectorKey ||
        receivedBy === collectorKey ||
        (resultCollectorKey && receivedBy === resultCollectorKey)
      );
    });
    setAllRows(scoped);
    return scoped;
  }, [accountantId]);

  React.useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        await loadData();
      } catch {
        if (active) setAllRows([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } catch {
      alertCompat('Error', 'Could not refresh today\'s collection.');
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const fresh = await loadData();
      const exportRows = applyCollectionFilters(fresh, filters);
      await exportCollectionCsv(exportRows, reportMeta, reportColumns);
    } catch {
      alertCompat('Error', 'Failed to export collection report.');
    } finally {
      setExporting(false);
    }
  }, [filters, loadData, reportColumns, reportMeta]);

  const handlePrint = useCallback(async () => {
    const runPrint = async () => {
      setPrinting(true);
      try {
        const fresh = await loadData();
        const exportRows = applyCollectionFilters(fresh, filters);
        await printCollectionReport(exportRows, reportMeta, reportColumns, {
          includeDenominations,
          denominationPieces: includeDenominations ? denominationPieces : undefined,
        });
      } catch {
        alertCompat('Error', 'Failed to print collection report.');
      } finally {
        setPrinting(false);
      }
    };

    if (includeDenominations) {
      const counted = buildCashDenominationBreakdownFromPieces(denominationPieces).allocatedTotal;
      const difference = Number((counted - cashTotal).toFixed(2));
      if (difference !== 0) {
        alertCompat(
          'Cash count does not match',
          `Counted denominations are ${formatAmount(counted)} but cash collections are ${formatAmount(cashTotal)} (${difference > 0 ? 'excess' : 'short'} ${formatAmount(Math.abs(difference))}). Print anyway?`,
          [
            { text: 'Edit counts', style: 'cancel', onPress: () => setReportSettingsOpen(true) },
            { text: 'Print anyway', onPress: () => { void runPrint(); } },
          ],
        );
        return;
      }
    }

    await runPrint();
  }, [
    cashTotal,
    denominationPieces,
    filters,
    includeDenominations,
    loadData,
    reportColumns,
    reportMeta,
  ]);

  const clearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: FeeTransaction; index: number }) => (
      <TransactionCard item={item} index={index} isDark={isDark} wide={wideRows} onChanged={handleRefresh} />
    ),
    [handleRefresh, isDark, wideRows],
  );

  const actionColor = collectionAccent(isDark);
  const settingsError = reportColumnsSaveError || denominationsSaveError;
  const ListHeader = (
    <View style={styles.listHeader}>
      <SummaryStrip
        totals={totals}
        isDark={isDark}
        wide={wideRows}
        name={accountantName}
        date={reportDate}
        filtered={filtersActive}
      />

      <View style={[styles.workspaceToolbar, wide && styles.workspaceToolbarWide]}>
        <View style={styles.filtersSlot}>
          <CollectionFiltersPanel
            expanded={filtersExpanded}
            onToggle={() => setFiltersExpanded((prev) => !prev)}
            isDark={isDark}
            filters={filters}
            onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            onClear={clearFilters}
            feeTypes={feeTypes}
            allRows={allRows}
          />
        </View>
        <View style={styles.actionRow}>
          <CollectionButton isDark={isDark} onPress={handleRefresh} disabled={refreshing || loading} accessibilityLabel="Refresh today's collection">
            {refreshing ? (
              <ActivityIndicator size="small" color={actionColor} />
            ) : (
              <Ionicons name="refresh-outline" size={17} color={actionColor} />
            )}
          </CollectionButton>
          <CollectionButton isDark={isDark} onPress={() => setReportSettingsOpen((open) => !open)} expanded={reportSettingsOpen} accessibilityLabel={shortActionLabels ? 'Report setup' : 'Report settings'}>
            <Ionicons name="settings-outline" size={15} color={actionColor} />
            <Text style={[buttonStyles.label, { color: actionColor }]}>{shortActionLabels ? 'Report setup' : 'Report settings'}</Text>
          </CollectionButton>
          <CollectionButton isDark={isDark} onPress={handleExport} disabled={exporting || loading || !reportColumnsHydrated} accessibilityLabel="Export current collection as CSV">
            {exporting ? <ActivityIndicator size="small" color={actionColor} /> : <Ionicons name="download-outline" size={15} color={actionColor} />}
            <Text style={[buttonStyles.label, { color: actionColor }]}>{exporting ? 'Exporting…' : shortActionLabels ? 'CSV' : 'Export CSV'}</Text>
          </CollectionButton>
          <CollectionButton
            isDark={isDark}
            primary
            onPress={handlePrint}
            disabled={printing || loading || !reportColumnsHydrated || !denominationsHydrated}
            accessibilityLabel="Print current collection report"
          >
            {printing ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="print-outline" size={15} color={accountsPalette.gold} />}
            <Text style={[buttonStyles.label, { color: '#FFFFFF' }]}>{printing ? 'Preparing…' : shortActionLabels ? 'Print' : 'Print report'}</Text>
          </CollectionButton>
        </View>
      </View>

      {reportSettingsOpen ? (
        <View>
          <CollectionReportColumnSelector
            columns={reportColumns}
            hydrated={reportColumnsHydrated}
            isDark={isDark}
            onToggle={toggleReportColumn}
            saveError={settingsError}
            accentColor={ACCENT}
            description="Numbers show export order. Turn a column off and back on to move it to the end. Changes save automatically."
            includeDenominations={includeDenominations}
            denominationsHydrated={denominationsHydrated}
            onToggleDenominations={toggleDenominations}
          />
          {includeDenominations && (
            <CashDenominationCalculator
              cashTotal={cashTotal}
              pieces={denominationPieces}
              onChange={setDenominationPieces}
              isDark={isDark}
              accentColor={ACCENT}
            />
          )}
        </View>
      ) : settingsError ? <Text accessibilityRole="alert" style={styles.settingsError}>{settingsError}</Text> : null}

      <View style={styles.sectionHead}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Transactions</Text>
        <Text accessibilityLiveRegion="polite" style={styles.sectionMeta}>
          {filtersActive
            ? `${totals.count} of ${allRows.length} · Reports use these results`
            : `${totals.count} ${totals.count === 1 ? 'payment' : 'payments'}`}
        </Text>
      </View>
    </View>
  );

  const EmptyState = (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIcon}>
        <Ionicons name={filtersActive ? 'search-outline' : 'receipt-outline'} size={24} color={actionColor} />
      </View>
      <View style={styles.emptyCopy}>
        <Text accessibilityRole="header" style={styles.emptyTitle}>
          {filtersActive ? 'No matching payments' : 'No payments recorded today'}
        </Text>
        <Text style={styles.emptySub}>
          {filtersActive ? 'Try another search or clear the filters.' : 'Payments you collect today will appear here.'}
        </Text>
        {filtersActive && (
          <View style={styles.emptyAction}>
            <CollectionButton isDark={isDark} onPress={clearFilters}>
              <Text style={[buttonStyles.label, { color: actionColor }]}>Clear filters</Text>
            </CollectionButton>
          </View>
        )}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {!shellActive && (
          <AdminHeader title="Today's Collection" showBackButton />
        )}
        <LogoLoader />
      </View>
    );
  }

  return (
    <TourTarget id="screen.accounts-fees-today-collection.overview" native><View style={styles.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {!shellActive && <AdminHeader title="Today's Collection" showBackButton />}

      <TourTarget id="screen.accounts-fees-today-collection.workspace" native><FlatList
        data={filteredRows}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={EmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
            colors={[ACCENT]}
          />
        }
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
      /></TourTarget>
    </View></TourTarget>
  );
}

const cardStyles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 13, padding: 11, marginBottom: 7 },
  main: { gap: 9 },
  mainWide: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  identity: { flexDirection: 'row', alignItems: 'center', minWidth: 0, gap: 9 },
  identityWide: { flex: 1 },
  avatar: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 14, fontWeight: '800' },
  name: { flex: 1, minWidth: 0 },
  student: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  father: { fontSize: 12, marginTop: 2 },
  amountBlock: { alignItems: 'flex-end', flexShrink: 1 },
  amount: { fontSize: 16, fontWeight: '800', textAlign: 'right', fontVariant: ['tabular-nums'] },
  time: { fontSize: 11, marginTop: 2 },
  payment: { gap: 6, minWidth: 0 },
  paymentWide: { flex: 1.4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  chip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, maxWidth: '100%' },
  chipText: { fontSize: 11, fontWeight: '700' },
  detailRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  detailCell: { flexDirection: 'row', flexWrap: 'wrap', minWidth: 0, gap: 4 },
  detailLabel: { fontSize: 11 },
  detailValue: { flexShrink: 1, fontSize: 11, fontWeight: '700' },
});

const sumStyles = StyleSheet.create({
  wrap: { gap: 6 },
  banner: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 8, borderTopWidth: 2, borderTopColor: accountsPalette.accent },
  bannerWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  identity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9, flexShrink: 1 },
  scope: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  date: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateLabel: { color: '#F2E6FA', fontSize: 12, fontWeight: '600' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statCell: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, minWidth: 0,
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.13)',
  },
  statLabel: { color: '#F2E6FA', fontSize: 11, fontWeight: '600' },
  statValue: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  money: { color: accountsPalette.gold },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  modeChip: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, borderWidth: 1 },
  modeLabel: { fontSize: 11, fontWeight: '600' },
  modeValue: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
});

const filterStyles = StyleSheet.create({
  wrap: { gap: 5 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchInner: {
    flex: 1, minWidth: 0, minHeight: 42, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 9, gap: 7, borderRadius: 10, borderWidth: 1,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '500', height: 40, paddingVertical: 0, paddingHorizontal: 0 },
  activeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 2 },
  activeSummary: { flex: 1, fontSize: 11, fontWeight: '600' },
  clearText: { fontSize: 11, fontWeight: '800' },
  panel: { borderWidth: 1, borderRadius: 11, padding: 9, gap: 5 },
  label: { fontSize: 11, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 6, minHeight: 32, justifyContent: 'center' },
  chipText: { fontSize: 12, fontWeight: '700' },
});

const getStyles = (isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: isDark ? accountsPalette.nightCanvas : accountsPalette.canvas },
    listContent: { paddingHorizontal: 14, paddingBottom: 32, paddingTop: 10, width: '100%', alignSelf: 'center' },
    listHeader: { gap: 9, marginBottom: 7 },
    workspaceToolbar: { gap: 6 },
    workspaceToolbarWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    filtersSlot: { flex: 1, minWidth: 0 },
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
    sectionHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, rowGap: 4 },
    sectionTitle: { fontSize: 17, fontWeight: '800', color: isDark ? '#FFFFFF' : accountsPalette.ink },
    sectionMeta: { fontSize: 12, fontWeight: '600', color: collectionMuted(isDark) },
    settingsError: { fontSize: 12, color: isDark ? '#FECDD3' : '#A52537' },
    emptyWrap: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
      borderWidth: 1, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 25,
      backgroundColor: collectionSurface(isDark), borderColor: collectionBorder(isDark),
    },
    emptyIcon: {
      width: 48, height: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
      backgroundColor: isDark ? accountsPalette.nightSelected : ACCENT_SOFT,
    },
    emptyCopy: { flexShrink: 1, gap: 3 },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: isDark ? '#FFFFFF' : accountsPalette.ink },
    emptySub: { fontSize: 13, lineHeight: 18, color: collectionMuted(isDark) },
    emptyAction: { alignSelf: 'flex-start', marginTop: 5 },
  });
