import { TourScrollView, TourTarget } from '@/src/features/app-tour';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import AppTextInput from '@/src/components/AppTextInput';
import AdminHeader from '../../src/components/AdminHeader';
import { DASHBOARD_SIDEBAR_COLLAPSED, DASHBOARD_SIDEBAR_EXPANDED } from '../../src/components/DashboardWebSidebar';
import { InvoiceCard } from '../../src/components/accounts/invoices/InvoiceCard';
import { InvoiceDetailModal } from '../../src/components/accounts/invoices/InvoiceDetailModal';
import {
  ControlSweepVariant,
  InvoiceHoverStyles,
  invSubData,
  invoiceSweep,
} from '../../src/components/accounts/invoices/InvoiceHoverStyles';
import { InvoicesSkeleton } from '../../src/components/accounts/invoices/InvoicesSkeleton';
import { INVOICE_STATUS_META } from '../../src/components/accounts/invoices/InvoiceStatusTokens';
import { SCHOOL_NAME } from '../../src/constants/school';
import { SCHOOL_CONFIG } from '../../src/constants/schoolConfig';
import { useAccountsWebChrome } from '../../src/contexts/AccountsWebChromeContext';
import { useInvoices } from '../../src/hooks/useInvoices';
import { useTheme } from '../../src/hooks/useTheme';
import { accountsPalette } from '../../src/styles/clayTokens';
import { styles as ds } from '@/src/theme/styles';
import { Invoice, InvoiceSortOption, InvoiceStatusFilter } from '../../src/types/invoices';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import * as Haptics from '../../src/utils/haptics';
import {
  computeInvoiceSummary,
  exportInvoicesCsv,
  extractDistinctFeeTypes,
  filterAndSortInvoices,
  formatInvoiceCurrency,
  getInvoiceStudentName,
  getLocalTodayIso,
} from '../../src/utils/invoicePresentation';
import { generateInvoicePDF } from '../../src/utils/pdfGenerator';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;
const renderInvoiceScroll = (props: ScrollViewProps) => <TourScrollView {...props} />;

const STATUS_TABS: { key: InvoiceStatusFilter; label: string; sweep: ControlSweepVariant }[] = [
  { key: 'all', label: 'All', sweep: 'chip-all' },
  { key: 'pending', label: 'Pending', sweep: 'chip-pending' },
  { key: 'partial', label: 'Partial', sweep: 'chip-partial' },
  { key: 'overdue', label: 'Overdue', sweep: 'chip-overdue' },
  { key: 'paid', label: 'Paid', sweep: 'chip-paid' },
  { key: 'waived', label: 'Waived', sweep: 'chip-waived' },
];

const SORT_OPTIONS: { key: InvoiceSortOption; label: string; shortLabel: string }[] = [
  { key: 'newest', label: 'Newest first', shortLabel: 'Newest' },
  { key: 'highest_due', label: 'Highest balance due', shortLabel: 'Highest due' },
  { key: 'due_date', label: 'Earliest due date', shortLabel: 'Due date' },
  { key: 'student_asc', label: 'Student name (A–Z)', shortLabel: 'Name A–Z' },
];

const FEE_CHIP_SWEEPS: readonly ControlSweepVariant[] = ['chip-fee-0', 'chip-fee-1', 'chip-fee-2'];

export default function AccountsInvoices() {
  const { isDark } = useTheme();
  const router = useRouter();
  const { shellActive, sidebarCollapsed } = useAccountsWebChrome();
  const { width } = useWindowDimensions();

  const sidebarWidth = sidebarCollapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED;
  const contentWidth = shellActive ? width - sidebarWidth : width;
  const wide = contentWidth >= 760;

  const styles = useMemo(() => getStyles(isDark), [isDark]);
  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const {
    invoices,
    statusFilter,
    setStatusFilter,
    initialLoading,
    refreshing,
    loadingMore,
    error,
    hasMore,
    totalCount,
    refresh,
    loadMore,
  } = useInvoices();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFeeType, setSelectedFeeType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<InvoiceSortOption>('newest');
  const [sortExpanded, setSortExpanded] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const searchFocus = useSharedValue(0);
  const searchBorderAnim = useAnimatedStyle(() => ({
    borderColor:
      searchFocus.value === 1
        ? isDark
          ? '#DFC2F3'
          : accountsPalette.primary
        : isDark
          ? accountsPalette.nightBorder
          : accountsPalette.border,
  }));

  const distinctFeeTypes = useMemo(() => extractDistinctFeeTypes(invoices), [invoices]);

  const effectiveFeeType = useMemo(() => {
    if (selectedFeeType === 'all') return 'all';
    return distinctFeeTypes.includes(selectedFeeType) ? selectedFeeType : 'all';
  }, [distinctFeeTypes, selectedFeeType]);

  const filteredInvoices = useMemo(
    () =>
      filterAndSortInvoices(invoices, {
        query: searchQuery,
        feeType: effectiveFeeType,
        sortBy,
        todayIso,
      }),
    [invoices, searchQuery, effectiveFeeType, sortBy, todayIso],
  );

  const summary = useMemo(
    () => computeInvoiceSummary(filteredInvoices, todayIso),
    [filteredInvoices, todayIso],
  );

  const hasLocalFilters = Boolean(searchQuery.trim() || effectiveFeeType !== 'all');
  const hasAnyFilter = hasLocalFilters || statusFilter !== 'all';

  const currentSortLabel = useMemo(
    () => SORT_OPTIONS.find((opt) => opt.key === sortBy)?.shortLabel || 'Newest',
    [sortBy],
  );

  const handleClearFilters = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSearchQuery('');
    setSelectedFeeType('all');
    if (statusFilter !== 'all') {
      setStatusFilter('all');
    }
  }, [setStatusFilter, statusFilter]);

  const handleStatusPress = useCallback(
    (nextStatus: InvoiceStatusFilter) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setStatusFilter(nextStatus);
    },
    [setStatusFilter],
  );

  const handlePreview = useCallback((invoice: Invoice) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPreviewInvoice(invoice);
  }, []);

  const handleDownload = useCallback(async (invoice: Invoice) => {
    setDownloadingId(invoice.id);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await generateInvoicePDF(invoice);
      if (!IS_WEB) {
        Toast.show({
          type: 'success',
          text1: 'Invoice PDF ready',
          text2: `${getInvoiceStudentName(invoice)}`,
        });
      }
    } catch {
      alertCompat('Download failed', 'Could not generate the invoice PDF. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  }, []);

  const handleOpenLedger = useCallback(
    (invoice: Invoice) => {
      if (!invoice.student_id) return;
      const studentName = getInvoiceStudentName(invoice);
      setPreviewInvoice(null);
      router.push({
        pathname: '/accounts/fees/details' as any,
        params: {
          studentId: invoice.student_id,
          name: studentName,
        },
      });
    },
    [router],
  );

  const handleExportCsv = useCallback(async () => {
    if (filteredInvoices.length === 0) return;
    setExportingCsv(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const filterNotes: string[] = [];
      if (statusFilter !== 'all') filterNotes.push(`Status: ${statusFilter}`);
      if (effectiveFeeType !== 'all') filterNotes.push(`Fee: ${effectiveFeeType}`);
      if (searchQuery.trim()) filterNotes.push(`Search: ${searchQuery.trim()}`);

      await exportInvoicesCsv(filteredInvoices, {
        schoolName: SCHOOL_NAME || 'SchoolIMS',
        filterNote: filterNotes.length > 0 ? filterNotes.join(' · ') : undefined,
      });

      Toast.show({
        type: 'success',
        text1: 'Invoices exported',
        text2: `${filteredInvoices.length} invoice${filteredInvoices.length === 1 ? '' : 's'} saved to CSV.`,
      });
    } catch {
      alertCompat('Export failed', 'Could not export invoices to CSV.');
    } finally {
      setExportingCsv(false);
    }
  }, [effectiveFeeType, filteredInvoices, searchQuery, statusFilter]);

  const renderItem = useCallback(
    ({ item, index }: { item: Invoice; index: number }) => (
      <InvoiceCard
        invoice={item}
        index={index}
        isDark={isDark}
        wide={wide}
        todayIso={todayIso}
        downloading={downloadingId === item.id}
        onPreview={handlePreview}
        onDownload={handleDownload}
      />
    ),
    [downloadingId, handleDownload, handlePreview, isDark, todayIso, wide],
  );

  const countLabel = useMemo(() => {
    if (initialLoading) return 'Loading billing records…';
    const loadedCount = invoices.length;
    const shownCount = filteredInvoices.length;
    if (hasLocalFilters) {
      return `${shownCount} matching (${loadedCount} loaded)`;
    }
    if (totalCount !== null && totalCount > loadedCount) {
      return `Showing ${loadedCount} of ${totalCount} invoices`;
    }
    return `${shownCount} ${shownCount === 1 ? 'invoice' : 'invoices'}`;
  }, [filteredInvoices.length, hasLocalFilters, initialLoading, invoices.length, totalCount]);

  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;

  const listHeader = (
    <View style={styles.headerStack}>
      {/* Hero Workspace Banner using official School Ribbon gradient & gold trim */}
      <LinearGradient
        colors={SCHOOL_CONFIG.theme.ribbonGradient}
        locations={SCHOOL_CONFIG.theme.ribbonGradientLocations}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.heroBanner, wide && styles.heroBannerWide]}
      >
        <View style={styles.heroIntro}>
          <View style={styles.heroOrb}>
            <Ionicons name="document-text-outline" size={20} color={accountsPalette.gold} />
          </View>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.heroTitle}>
              Fee Invoices
            </Text>
            <Text style={styles.heroSub} numberOfLines={1}>
              {countLabel}
            </Text>
          </View>
        </View>

        <View style={[styles.kpiStrip, !wide && styles.kpiStripCompact]}>
          <View {...invoiceSweep('kpi-plum')} style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>Net billed</Text>
            <View {...invSubData}>
              <Text style={styles.kpiValue} numberOfLines={1}>
                {formatInvoiceCurrency(summary.totalBilled)}
              </Text>
            </View>
          </View>
          <View {...invoiceSweep('kpi-purple')} style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>Collected</Text>
            <View {...invSubData}>
              <Text style={[styles.kpiValue, { color: '#6EE7B7' }]} numberOfLines={1}>
                {formatInvoiceCurrency(summary.totalCollected)}
              </Text>
            </View>
          </View>
          <View {...invoiceSweep('kpi-gold')} style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>Balance due</Text>
            <View {...invSubData}>
              <Text style={[styles.kpiValue, { color: accountsPalette.gold }]} numberOfLines={1}>
                {formatInvoiceCurrency(summary.totalBalance)}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.heroActions, !wide && styles.heroActionsCompact]}>
          <Pressable
            {...(!refreshing && !initialLoading ? invoiceSweep('btn-violet') : {})}
            onPress={refresh}
            disabled={refreshing || initialLoading}
            accessibilityRole="button"
            accessibilityLabel="Refresh invoices"
            style={({ pressed }) => [
              styles.heroGhostBtn,
              webCursor,
              (refreshing || initialLoading || pressed) && styles.pressed,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
            )}
            <Text style={styles.heroGhostText}>Refresh</Text>
          </Pressable>

          <Pressable
            {...(filteredInvoices.length > 0 && !exportingCsv ? invoiceSweep('btn-ink') : {})}
            onPress={handleExportCsv}
            disabled={filteredInvoices.length === 0 || exportingCsv || initialLoading}
            accessibilityRole="button"
            accessibilityLabel="Export invoices as CSV"
            accessibilityState={{ busy: exportingCsv, disabled: filteredInvoices.length === 0 }}
            style={({ pressed }) => [
              styles.heroCtaBtn,
              webCursor,
              (filteredInvoices.length === 0 || exportingCsv || initialLoading || pressed) &&
                styles.pressed,
            ]}
          >
            {exportingCsv ? (
              <ActivityIndicator size="small" color={accountsPalette.ink} />
            ) : (
              <Ionicons name="download-outline" size={16} color={accountsPalette.ink} />
            )}
            <Text style={styles.heroCtaText}>
              {exportingCsv ? 'Exporting…' : 'Export CSV'}
            </Text>
          </Pressable>
        </View>
      </LinearGradient>

      {/* Search, Sort & Filter Toolbar */}
      <View style={styles.toolbar}>
        <View style={styles.searchRow}>
          <Animated.View style={[styles.searchBox, searchBorderAnim]}>
            <Ionicons name="search-outline" size={18} color={muted} />
            <AppTextInput
              style={[ds.inputInChrome, styles.searchInput]}
              accessibilityLabel="Search invoices"
              placeholder={
                wide
                  ? 'Search student name, admission no., INV-..., or fee type'
                  : 'Student name, admission no., or INV-...'
              }
              placeholderTextColor={muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => {
                searchFocus.value = withTiming(1, { duration: 150 });
              }}
              onBlur={() => {
                searchFocus.value = withTiming(0, { duration: 150 });
              }}
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={8}
                style={webCursor}
              >
                <Ionicons name="close-circle" size={18} color={muted} />
              </Pressable>
            ) : null}
          </Animated.View>

          <Pressable
            {...invoiceSweep('btn-purple')}
            onPress={() => setSortExpanded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={`Sort invoices: ${currentSortLabel}`}
            accessibilityState={{ expanded: sortExpanded }}
            style={({ pressed }) => [
              styles.sortBtn,
              sortExpanded && styles.sortBtnActive,
              webCursor,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="swap-vertical-outline" size={15} color={accent} />
            <Text style={styles.sortBtnText}>{currentSortLabel}</Text>
            <Ionicons
              name={sortExpanded ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={accent}
            />
          </Pressable>
        </View>

        {sortExpanded ? (
          <View style={styles.sortPanel}>
            <Text style={styles.toolbarMicroLabel}>Sort by</Text>
            <View style={styles.chipWrap}>
              {SORT_OPTIONS.map((option, idx) => {
                const active = sortBy === option.key;
                const sweepKind = FEE_CHIP_SWEEPS[idx % FEE_CHIP_SWEEPS.length];
                return (
                  <Pressable
                    key={option.key}
                    {...(!active ? invoiceSweep(sweepKind) : {})}
                    onPress={() => {
                      setSortBy(option.key);
                      setSortExpanded(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.chip, active && styles.chipSelected, webCursor]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Status Filter Chips — each status chip fills with its own distinct colour */}
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalChipRow}
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              const statusDot =
                tab.key === 'all' ? null : INVOICE_STATUS_META[tab.key].accent;
              const showBucketCount =
                statusFilter === 'all' && tab.key !== 'all' && summary.statusCounts[tab.key] > 0;
              return (
                <Pressable
                  key={tab.key}
                  {...(!active ? invoiceSweep(tab.sweep) : {})}
                  onPress={() => handleStatusPress(tab.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, active && styles.chipSelected, webCursor]}
                >
                  {statusDot ? (
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: active ? accountsPalette.gold : statusDot },
                      ]}
                    />
                  ) : null}
                  <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                    {tab.label}
                  </Text>
                  {showBucketCount ? (
                    <View style={styles.chipCountPill}>
                      <Text style={styles.chipCountText}>{summary.statusCounts[tab.key]}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Fee Type Chips & Result Summary */}
        {(distinctFeeTypes.length > 1 || hasAnyFilter) && !initialLoading ? (
          <View style={styles.secondaryFilterRow}>
            {distinctFeeTypes.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.feeChipsScroll}
                contentContainerStyle={styles.horizontalChipRow}
              >
                <Pressable
                  {...(effectiveFeeType !== 'all' ? invoiceSweep('chip-all') : {})}
                  onPress={() => setSelectedFeeType('all')}
                  accessibilityRole="button"
                  accessibilityState={{ selected: effectiveFeeType === 'all' }}
                  style={[
                    styles.miniChip,
                    effectiveFeeType === 'all' && styles.miniChipSelected,
                    webCursor,
                  ]}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      effectiveFeeType === 'all' && styles.miniChipTextSelected,
                    ]}
                  >
                    All fee types
                  </Text>
                </Pressable>
                {distinctFeeTypes.map((feeName, idx) => {
                  const active = effectiveFeeType === feeName;
                  const sweepKind = FEE_CHIP_SWEEPS[idx % FEE_CHIP_SWEEPS.length];
                  return (
                    <Pressable
                      key={feeName}
                      {...(!active ? invoiceSweep(sweepKind) : {})}
                      onPress={() => setSelectedFeeType(active ? 'all' : feeName)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.miniChip, active && styles.miniChipSelected, webCursor]}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          active && styles.miniChipTextSelected,
                        ]}
                      >
                        {feeName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={{ flex: 1 }} />
            )}

            <View style={styles.resultsMeta}>
              <Text style={styles.resultsCount}>
                {filteredInvoices.length} shown
              </Text>
              {hasAnyFilter ? (
                <Pressable
                  {...invoiceSweep('btn-gold')}
                  onPress={handleClearFilters}
                  accessibilityRole="button"
                  accessibilityLabel="Reset all filters"
                  style={[styles.clearChip, webCursor]}
                >
                  <Text style={styles.clearLink}>Reset</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>

      {/* Inline non-blocking error banner when data already exists */}
      {error && invoices.length > 0 ? (
        <View style={styles.inlineErrorBanner}>
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={isDark ? '#FCA5A5' : '#B91C1C'}
          />
          <Text style={styles.inlineErrorText}>{error}</Text>
          <Pressable
            {...invoiceSweep('btn-ink')}
            onPress={refresh}
            accessibilityRole="button"
            style={[styles.inlineRetryBtn, webCursor]}
          >
            <Text style={styles.inlineRetryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const listEmpty = useMemo(() => {
    if (initialLoading) {
      return <InvoicesSkeleton isDark={isDark} wide={wide} />;
    }

    if (error && invoices.length === 0) {
      return (
        <View style={styles.stateCard}>
          <View style={[styles.stateIconOrb, styles.stateIconError]}>
            <Ionicons
              name="cloud-offline-outline"
              size={28}
              color={isDark ? '#FCA5A5' : '#DC2626'}
            />
          </View>
          <Text style={styles.stateTitle}>Unable to load invoices</Text>
          <Text style={styles.stateBody}>{error}</Text>
          <Pressable
            {...invoiceSweep('btn-gold')}
            onPress={refresh}
            accessibilityRole="button"
            style={({ pressed }) => [styles.stateActionBtn, webCursor, pressed && styles.pressed]}
          >
            <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
            <Text style={styles.stateActionText}>Try again</Text>
          </Pressable>
        </View>
      );
    }

    if (hasAnyFilter) {
      return (
        <View style={styles.stateCard}>
          <View style={styles.stateIconOrb}>
            <Ionicons name="search-outline" size={26} color={accent} />
          </View>
          <Text style={styles.stateTitle}>No matching invoices</Text>
          <Text style={styles.stateBody}>
            {hasMore && hasLocalFilters
              ? 'No invoices in the loaded batch match your search. Load older records or reset filters.'
              : 'Try another student name, admission number, invoice code, or reset your active filters.'}
          </Text>
          <View style={styles.stateActionRow}>
            <Pressable
              {...invoiceSweep('btn-gold')}
              onPress={handleClearFilters}
              accessibilityRole="button"
              style={({ pressed }) => [styles.stateActionBtn, webCursor, pressed && styles.pressed]}
            >
              <Text style={styles.stateActionText}>Reset filters</Text>
            </Pressable>
            {hasMore && hasLocalFilters ? (
              <Pressable
                {...(!loadingMore ? invoiceSweep('btn-purple') : {})}
                onPress={loadMore}
                disabled={loadingMore}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.stateSecondaryBtn,
                  webCursor,
                  (loadingMore || pressed) && styles.pressed,
                ]}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={accent} />
                ) : (
                  <Text style={styles.stateSecondaryText}>Load older invoices</Text>
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    }

    return (
      <View style={styles.stateCard}>
        <View style={styles.stateIconOrb}>
          <Ionicons name="document-text-outline" size={28} color={accent} />
        </View>
        <Text style={styles.stateTitle}>No invoices yet</Text>
        <Text style={styles.stateBody}>
          Student fee invoices will appear here automatically once fee structures are assigned.
        </Text>
        <Pressable
          {...invoiceSweep('btn-gold')}
          onPress={refresh}
          accessibilityRole="button"
          style={({ pressed }) => [styles.stateActionBtn, webCursor, pressed && styles.pressed]}
        >
          <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
          <Text style={styles.stateActionText}>Refresh</Text>
        </Pressable>
      </View>
    );
  }, [
    accent,
    error,
    handleClearFilters,
    hasAnyFilter,
    hasLocalFilters,
    hasMore,
    initialLoading,
    invoices.length,
    isDark,
    loadMore,
    loadingMore,
    refresh,
    styles,
    wide,
  ]);

  const listFooter = useMemo(() => {
    if (initialLoading || filteredInvoices.length === 0) return null;

    return (
      <View style={styles.footerWrap}>
        <Text style={styles.footerCountText}>
          Showing {filteredInvoices.length}
          {!hasLocalFilters && totalCount !== null ? ` of ${totalCount}` : ''} invoice
          {filteredInvoices.length === 1 ? '' : 's'}
        </Text>
        {hasMore ? (
          <Pressable
            {...(!loadingMore ? invoiceSweep('btn-purple') : {})}
            onPress={loadMore}
            disabled={loadingMore}
            accessibilityRole="button"
            accessibilityLabel="Load more invoices"
            style={({ pressed }) => [
              styles.loadMoreBtn,
              webCursor,
              (loadingMore || pressed) && styles.pressed,
            ]}
          >
            {loadingMore ? (
              <ActivityIndicator size="small" color={accent} />
            ) : (
              <Ionicons name="chevron-down-circle-outline" size={16} color={accent} />
            )}
            <Text style={styles.loadMoreText}>
              {loadingMore ? 'Loading more…' : 'Load more invoices'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }, [
    accent,
    filteredInvoices.length,
    hasLocalFilters,
    hasMore,
    initialLoading,
    loadMore,
    loadingMore,
    styles,
    totalCount,
  ]);

  return (
    <TourTarget id="screen.accounts-invoices.overview" native>
      <View style={styles.container}>
        <InvoiceHoverStyles />
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        {!shellActive && <AdminHeader title="Invoices" showBackButton={true} />}

        <TourTarget id="screen.accounts-invoices.workspace" native>
          <FlatList
            data={initialLoading ? [] : filteredInvoices}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            renderScrollComponent={renderInvoiceScroll}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={listEmpty}
            ListFooterComponent={listFooter}
            onEndReached={hasMore && !initialLoading ? loadMore : undefined}
            onEndReachedThreshold={0.45}
            refreshing={refreshing}
            onRefresh={refresh}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
          />
        </TourTarget>

        <InvoiceDetailModal
          invoice={previewInvoice}
          isDark={isDark}
          todayIso={todayIso}
          downloading={Boolean(previewInvoice && downloadingId === previewInvoice.id)}
          onClose={() => setPreviewInvoice(null)}
          onDownload={handleDownload}
          onOpenLedger={handleOpenLedger}
        />
      </View>
    </TourTarget>
  );
}

const getStyles = (isDark: boolean) => {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const selected = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: canvas,
    },
    listContent: {
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 36,
      width: '100%',
      maxWidth: 1440,
      alignSelf: 'center',
    },
    headerStack: {
      gap: 10,
      marginBottom: 12,
    },
    heroBanner: {
      borderRadius: 18,
      borderTopWidth: 2,
      borderTopColor: accountsPalette.accent,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 12,
    },
    heroBannerWide: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 14,
    },
    heroIntro: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      minWidth: 0,
      flexShrink: 1,
    },
    heroOrb: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    heroCopy: {
      flexShrink: 1,
      minWidth: 0,
      gap: 2,
    },
    heroTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: '#FFFFFF',
      letterSpacing: -0.3,
    },
    heroSub: {
      fontSize: 12,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.84)',
    },
    kpiStrip: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
      flex: 1,
      minWidth: 260,
      maxWidth: 520,
    },
    kpiStripCompact: {
      maxWidth: '100%',
    },
    kpiCell: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      backgroundColor: 'rgba(255,255,255,0.12)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.2)',
      gap: 2,
    },
    kpiLabel: {
      fontSize: 10,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.4,
      color: 'rgba(255,255,255,0.82)',
    },
    kpiValue: {
      fontSize: 15,
      fontWeight: '800',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.3,
    },
    heroActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 0,
    },
    heroActionsCompact: {
      justifyContent: 'flex-end',
    },
    heroGhostBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 12,
      borderRadius: 11,
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.24)',
    },
    heroGhostText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    heroCtaBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 13,
      borderRadius: 11,
      backgroundColor: accountsPalette.gold,
      borderWidth: 1,
      borderColor: accountsPalette.accent,
    },
    heroCtaText: {
      fontSize: 12,
      fontWeight: '800',
      color: accountsPalette.ink,
    },
    toolbar: {
      backgroundColor: surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: border,
      padding: 10,
      gap: 9,
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    searchBox: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 11,
      borderRadius: 12,
      backgroundColor: canvas,
      borderWidth: 1.5,
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      fontSize: 14,
      fontWeight: '500',
      color: textStrong,
      paddingHorizontal: 0,
    },
    sortBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      flexShrink: 0,
    },
    sortBtnActive: {
      backgroundColor: selected,
      borderColor: accent,
    },
    sortBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: accent,
    },
    sortPanel: {
      padding: 10,
      borderRadius: 12,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      gap: 6,
    },
    toolbarMicroLabel: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      color: muted,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    filterSection: {
      minWidth: 0,
    },
    horizontalChipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 34,
      paddingHorizontal: 11,
      borderRadius: 10,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
    },
    chipSelected: {
      backgroundColor: accountsPalette.plum,
      borderColor: accountsPalette.plum,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '700',
      color: muted,
    },
    chipTextSelected: {
      color: '#FFFFFF',
    },
    chipCountPill: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 999,
      backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(107,47,160,0.08)',
    },
    chipCountText: {
      fontSize: 10,
      fontWeight: '800',
      color: accent,
      fontVariant: ['tabular-nums'],
    },
    secondaryFilterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingTop: 4,
      borderTopWidth: 1,
      borderTopColor: border,
    },
    feeChipsScroll: {
      flex: 1,
      minWidth: 0,
    },
    miniChip: {
      minHeight: 28,
      justifyContent: 'center',
      paddingHorizontal: 9,
      borderRadius: 8,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
    },
    miniChipSelected: {
      backgroundColor: selected,
      borderColor: accent,
    },
    miniChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: muted,
    },
    miniChipTextSelected: {
      color: accent,
    },
    resultsMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 0,
    },
    resultsCount: {
      fontSize: 12,
      fontWeight: '700',
      color: muted,
      fontVariant: ['tabular-nums'],
    },
    clearChip: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      backgroundColor: canvas,
    },
    clearLink: {
      fontSize: 12,
      fontWeight: '800',
      color: accent,
    },
    inlineErrorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 12,
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.16)' : '#FEF2F2',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECACA',
    },
    inlineErrorText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: isDark ? '#FECACA' : '#991B1B',
    },
    inlineRetryBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : '#FFFFFF',
    },
    inlineRetryText: {
      fontSize: 12,
      fontWeight: '800',
      color: isDark ? '#FFFFFF' : '#991B1B',
    },
    stateCard: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 36,
      paddingHorizontal: 24,
      borderRadius: 18,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      gap: 10,
      marginTop: 4,
    },
    stateIconOrb: {
      width: 60,
      height: 60,
      borderRadius: 18,
      backgroundColor: selected,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    stateIconError: {
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.18)' : '#FEE2E2',
    },
    stateTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: textStrong,
      textAlign: 'center',
    },
    stateBody: {
      fontSize: 13,
      fontWeight: '500',
      color: muted,
      textAlign: 'center',
      lineHeight: 19,
      maxWidth: 420,
    },
    stateActionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 10,
      marginTop: 6,
    },
    stateActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 44,
      paddingHorizontal: 18,
      borderRadius: 12,
      backgroundColor: accountsPalette.plum,
      borderWidth: 1,
      borderColor: accountsPalette.plum,
    },
    stateActionText: {
      fontSize: 13,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    stateSecondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 12,
      backgroundColor: selected,
      borderWidth: 1,
      borderColor: border,
    },
    stateSecondaryText: {
      fontSize: 13,
      fontWeight: '800',
      color: accent,
    },
    footerWrap: {
      alignItems: 'center',
      gap: 10,
      paddingTop: 12,
      paddingBottom: 8,
    },
    footerCountText: {
      fontSize: 12,
      fontWeight: '600',
      color: muted,
    },
    loadMoreBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 44,
      paddingHorizontal: 18,
      borderRadius: 12,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
    },
    loadMoreText: {
      fontSize: 13,
      fontWeight: '700',
      color: accent,
    },
    pressed: {
      opacity: 0.72,
    },
  });
};
