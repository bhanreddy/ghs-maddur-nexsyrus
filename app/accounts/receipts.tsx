import { TourTarget, TourScrollView } from '@/src/features/app-tour';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import AppTextInput from '@/src/components/AppTextInput';
import { styles as ds } from '@/src/theme/styles';

import {
  View, Text, StyleSheet, FlatList, StatusBar, Pressable, ActivityIndicator,
  Platform, useWindowDimensions, type ScrollViewProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { Ionicons } from '@expo/vector-icons';
import AdminHeader from '../../src/components/AdminHeader';
import { FeeCollector, FeeService } from '../../src/services/feeService';
import { generateReceiptPDF } from '../../src/utils/pdfGenerator';
import { exportCollectionCsv } from '../../src/utils/collectionReport';
import { SCHOOL_NAME } from '../../src/constants/school';
import { useTheme } from '../../src/hooks/useTheme';
import { useAuth } from '../../src/hooks/useAuth';
import { useAccountsWebChrome } from '../../src/contexts/AccountsWebChromeContext';
import LogoLoader from '../../src/components/LogoLoader';
import PaymentDeletionActions from '../../src/components/accounts/PaymentDeletionActions';
import { accountsPalette } from '../../src/styles/clayTokens';
import { DASHBOARD_SIDEBAR_COLLAPSED, DASHBOARD_SIDEBAR_EXPANDED } from '../../src/components/DashboardWebSidebar';
import { accountsCardHover } from '../../src/components/accounts/AccountsHoverStyles';
import { dashboardData } from '../../src/components/admin-dashboard/DashboardInteractions';

const CATEGORIES = ['All', 'Fees', 'Uniform', 'Transport', 'Other'] as const;
const webCursor = Platform.OS === 'web' ? { cursor: 'pointer' } as const : undefined;
const renderReceiptScroll = (props: ScrollViewProps) => <TourScrollView {...props} />;

const toDateInput = (date: Date) => date.toISOString().slice(0, 10);

/**
 * True only for a complete, real calendar date in strict YYYY-MM-DD form.
 * Guards the API from partially-typed values like "2026-06-1" that the
 * backend rejects with a 500 ("Invalid time value").
 */
const isValidDateInput = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = new Date(`${value}T00:00:00`).getTime();
  return !Number.isNaN(time);
};

const monthStart = () => {
  const now = new Date();
  return toDateInput(new Date(now.getFullYear(), now.getMonth(), 1));
};

const todayInput = () => toDateInput(new Date());

const formatRangeDay = (date: string) => isValidDateInput(date)
  ? new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : date;

const isAdminRole = (role?: string | null) => role === 'admin' || role === 'principal';

/**
 * Match receipt numbers by full value, contiguous substring (prefix/suffix/middle),
 * or digit-only serial (e.g. "235" / "0235" against "RCT-20260731-0235").
 */
function matchesReceiptNo(receiptNo: unknown, query: string): boolean {
  const raw = String(receiptNo ?? '').trim().toLowerCase();
  if (!raw || !query) return false;
  if (raw.includes(query)) return true;

  const compact = raw.replace(/[^a-z0-9]/g, '');
  const compactQuery = query.replace(/[^a-z0-9]/g, '');
  if (compactQuery && compact.includes(compactQuery)) return true;

  const serial = (raw.match(/(\d+)\s*$/) || [])[1] || '';
  if (!serial) return false;

  const digitsOnly = query.replace(/\D/g, '');
  if (!digitsOnly) return false;
  // Exact serial, or serial with/without leading zeros (prefix & suffix of the serial).
  const serialNorm = serial.replace(/^0+/, '') || '0';
  const queryNorm = digitsOnly.replace(/^0+/, '') || '0';
  return (
    serial.includes(digitsOnly) ||
    digitsOnly.includes(serial) ||
    serialNorm === queryNorm ||
    serialNorm.endsWith(queryNorm) ||
    queryNorm.endsWith(serialNorm)
  );
}

function matchesReceiptSearch(row: {
  student?: string | null;
  admission_no?: string | null;
  id?: string | null;
  receipt_no?: string | null;
  transaction_ref?: string | null;
}, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const name = (row.student || '').toLowerCase();
  const adm = String(row.admission_no ?? '').toLowerCase();
  const ref = String(row.transaction_ref ?? '').toLowerCase();
  const id = String(row.id ?? '').toLowerCase();
  return (
    name.includes(q) ||
    adm.includes(q) ||
    ref.includes(q) ||
    id.includes(q) ||
    matchesReceiptNo(row.receipt_no, q)
  );
}

/** Map API fee_type label to Receipts filter chip (fee_types are school-defined names). */
function feeTypeToFilterCategory(feeType: string | undefined): 'Fees' | 'Uniform' | 'Transport' | 'Other' {
  const n = (feeType || '').toLowerCase().trim();
  if (!n) return 'Other';
  if (/\buniform\b|dress|apparel/.test(n)) return 'Uniform';
  if (/transport|conveyance|\bbus\b|\bvan\b/.test(n)) return 'Transport';
  if (
    /tuition|academic|examination|exam\b|admission|lab fee|library|development|activity|hostel|sports|magazine|stationery|calendar|computer|smart/.test(
      n
    )
  )
    return 'Fees';
  if (/\bfee\b/.test(n)) return 'Fees';
  return 'Other';
}

export default function ReceiptsScreen() {
  const { isDark } = useTheme();
  const styles = useMemo(() => getStyles(isDark), [isDark]);
  const { shellActive, sidebarCollapsed } = useAccountsWebChrome();
  const { width } = useWindowDimensions();
  const sidebarWidth = sidebarCollapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED;
  const contentWidth = shellActive ? width - sidebarWidth : width;
  const wide = contentWidth >= 700;
  const { user, role } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [receipts, setReceipts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const listRequest = useRef(0);
  const [collectors, setCollectors] = useState<FeeCollector[]>([]);
  const [fromDate, setFromDate] = useState(monthStart());
  const [toDate, setToDate] = useState(todayInput());
  const [selectedCollectorId, setSelectedCollectorId] = useState<string | null>(null);
  const [collectionTotal, setCollectionTotal] = useState<number | null>(null);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [exporting, setExporting] = useState(false);
  const canPickCollector = isAdminRole(role);
  const currentUserId = user?.userId || user?.id || null;

  useEffect(() => {
    FeeService.getCollectors()
      .then(setCollectors)
      .catch(() => setCollectors([]));
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    if (!canPickCollector) {
      setSelectedCollectorId(currentUserId);
    }
  }, [canPickCollector, currentUserId]);

  const loadData = useCallback(async () => {
    const request = ++listRequest.current;
    // Skip while a date field is mid-edit / invalid so we never send the
    // backend a malformed date (which returns a 500 "Invalid time value").
    if (!isValidDateInput(fromDate) || !isValidDateInput(toDate)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    try {
      const receivedBy = selectedCollectorId || (canPickCollector ? undefined : currentUserId || undefined);
      const [txData, summaryData] = await Promise.all([
        FeeService.getTransactions({
          from_date: fromDate,
          to_date: `${toDate}T23:59:59`,
          received_by: receivedBy,
          limit: 200,
        }),
        FeeService.getCollectionSummary({
          from_date: fromDate,
          to_date: `${toDate}T23:59:59`,
          received_by: receivedBy,
        }),
      ]);

      if (request !== listRequest.current) return;

      const rows = Array.isArray(txData) ? txData : (txData as any)?.data ?? [];
      const formatted = rows.filter((tx: any) => tx.deletion_status !== 'DELETED').map((tx: any) => ({
        id: tx.id,
        student: tx.student_name,
        admission_no: tx.admission_no,
        receipt_no: tx.receipt_no || null,
        amount: `₹${Number(tx.amount || 0).toLocaleString('en-IN')}`,
        date: new Date(tx.paid_at).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short'
        }),
        type: tx.payment_method,
        classLabel: [tx.class_name, tx.section_name].filter(Boolean).join(' — ') || '—',
        feeType: tx.fee_type,
        collector: tx.received_by || '—',
        raw: tx
      }));
      setReceipts(formatted);
      setCollectionTotal(Number(summaryData?.total_collected ?? 0));
    } catch {
      if (request === listRequest.current) setLoadFailed(true);
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [canPickCollector, currentUserId, fromDate, selectedCollectorId, toDate]);

  useEffect(() => {
    if (!user) {
      ++listRequest.current;
      setLoading(false);
      return;
    }
    loadData();
  }, [loadData, user]);

  const filteredReceipts = useMemo(() => {
    let list = receipts;
    if (selectedFilter !== 'All') {
      list = list.filter((r) => feeTypeToFilterCategory(r.raw?.fee_type) === selectedFilter);
    }
    const q = searchQuery.trim();
    if (q) {
      list = list.filter((r) =>
        matchesReceiptSearch(
          {
            student: r.student,
            admission_no: r.admission_no,
            id: r.id,
            receipt_no: r.receipt_no ?? r.raw?.receipt_no,
            transaction_ref: r.raw?.transaction_ref,
          },
          q
        )
      );
    }
    return list;
  }, [receipts, selectedFilter, searchQuery]);

  const handleExportCsv = useCallback(async () => {
    if (!isValidDateInput(fromDate) || !isValidDateInput(toDate)) {
      alertCompat('Invalid dates', 'Please enter valid FROM and TO dates (YYYY-MM-DD).');
      return;
    }
    const sameDay = fromDate === toDate;
    const selectedCollectorName = selectedCollectorId
      ? collectors.find((c) => c.id === selectedCollectorId)?.name
      : null;
    const accountantName =
      selectedCollectorName ||
      (canPickCollector
        ? 'All accountants'
        : user?.displayName || user?.display_name || user?.name || 'Accountant');

    const filterParts: string[] = [];
    if (selectedFilter !== 'All') filterParts.push(`Category: ${selectedFilter}`);
    if (searchQuery.trim()) filterParts.push(`Search: ${searchQuery.trim()}`);

    setExporting(true);
    try {
      // Re-fetch the full set for the range (paginated) so the export isn't
      // capped at the on-screen limit, then re-apply the same client filters.
      const receivedBy = selectedCollectorId || (canPickCollector ? undefined : currentUserId || undefined);
      const allRows = await FeeService.getAllTransactions({
        from_date: fromDate,
        to_date: `${toDate}T23:59:59`,
        received_by: receivedBy,
      });

      const q = searchQuery.trim();
      const rows = allRows.filter((tx) => {
        if (tx.deletion_status === 'DELETED') return false;
        if (selectedFilter !== 'All' && feeTypeToFilterCategory(tx.fee_type) !== selectedFilter) {
          return false;
        }
        if (
          q &&
          !matchesReceiptSearch(
            {
              student: tx.student_name,
              admission_no: tx.admission_no,
              id: tx.id,
              receipt_no: tx.receipt_no,
              transaction_ref: tx.transaction_ref,
            },
            q
          )
        ) {
          return false;
        }
        return true;
      });

      if (rows.length === 0) {
        alertCompat('Nothing to export', 'There are no transactions in the selected range.');
        return;
      }

      await exportCollectionCsv(rows, {
        schoolName: SCHOOL_NAME,
        accountantName,
        dateLabel: sameDay ? fromDate : `${fromDate} → ${toDate}`,
        dateIso: sameDay ? fromDate : `${fromDate}_to_${toDate}`,
        filterNote: filterParts.length > 0 ? filterParts.join(' · ') : undefined,
      });
    } catch (error) {
      alertCompat('Error', 'Could not export receipts as CSV.');
    } finally {
      setExporting(false);
    }
  }, [
    fromDate,
    toDate,
    selectedCollectorId,
    collectors,
    canPickCollector,
    currentUserId,
    user,
    selectedFilter,
    searchQuery,
  ]);

  const handlePrint = async (transaction: any) => {
    try {
      // Ensure academic_year is passed even if nested or named slightly differently
      const receiptData = {
        ...transaction,
        academic_year: transaction.academic_year || (transaction as any).academicYear
      };
      await generateReceiptPDF(receiptData);
    } catch (error) {
      alertCompat('Error', 'Failed to generate receipt PDF');
    }
  };

  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const ready = isValidDateInput(fromDate) && isValidDateInput(toDate);
  const hasSearchFilters = Boolean(searchQuery.trim() || selectedFilter !== 'All');
  const scope = collectors.find((collector) => collector.id === selectedCollectorId)?.name
    || (canPickCollector
      ? (selectedCollectorId ? 'Selected accountant' : 'All accountants')
      : user?.displayName || user?.display_name || user?.name || 'My collections');
  const range = fromDate === toDate
    ? formatRangeDay(fromDate)
    : `${formatRangeDay(fromDate)} – ${formatRangeDay(toDate)}`;

  const clearSearchFilters = () => {
    setSearchQuery('');
    setSelectedFilter('All');
  };

  const renderReceiptItem = ({ item }: { item: any }) => (
    <View
      {...dashboardData({ accountsSweep: isDark ? 'dark-panel' : 'light-panel' })}
      style={styles.receiptCard}
    >
      <View style={[styles.receiptMain, wide && styles.receiptMainWide]}>
        <View style={[styles.receiptIdentity, !wide && styles.receiptIdentityCompact]}>
          <View style={styles.iconBox}>
            <Ionicons name="receipt-outline" size={18} color={accent} />
          </View>
          <View style={styles.nameBlock}>
            <Text style={styles.studentName}>{item.student || '—'}</Text>
            <Text style={styles.metaText}>{[item.admission_no ? `#${item.admission_no}` : null, item.classLabel].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        <View style={styles.receiptMeta}>
          <View style={styles.receiptTags}>
            {item.receipt_no ? <Text style={styles.receiptNumber}>{item.receipt_no}</Text> : null}
            {item.type ? <Text style={styles.typeBadge}>{item.type}</Text> : null}
          </View>
          <Text style={styles.metaText}>{item.date} · {item.collector}</Text>
        </View>
        <View style={[styles.receiptActions, wide && styles.receiptActionsWide]}>
          <Text style={styles.amount}>{item.amount}</Text>
          <Pressable
            {...accountsCardHover}
            onPress={() => handlePrint(item.raw)}
            style={({ pressed }) => [styles.button, styles.printButton, webCursor, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Print receipt ${item.receipt_no || item.student || ''}`.trim()}
          >
            <Ionicons name="print-outline" size={15} color={accent} />
            <Text style={styles.buttonText}>Print</Text>
          </Pressable>
        </View>
      </View>
      {(role === 'accounts' || role === 'accountant') && item.raw?.received_by_id === currentUserId && (
        <PaymentDeletionActions transaction={item.raw} isDark={isDark} onChanged={loadData} />
      )}
    </View>
  );

  const header = (
    <View style={styles.workspaceHeader}>
      <LinearGradient
        colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.rangeBanner}
      >
        <View style={styles.rangeCopy}>
          <Ionicons name="calendar-outline" size={18} color={accountsPalette.gold} />
          <View style={styles.rangeText}>
            <Text style={styles.rangeTitle}>{ready ? range : 'Choose a date range'}</Text>
            <Text style={styles.rangeScope}>{scope}</Text>
          </View>
        </View>
        <View style={[styles.rangeActions, !wide && styles.rangeActionsCompact]}>
          {collectionTotal !== null && ready && !loadFailed && !loading && (
            <View style={styles.rangeTotal}>
              <Text style={styles.rangeScope}>Collected in range</Text>
              <Text style={styles.totalValue}>₹{collectionTotal.toLocaleString('en-IN')}</Text>
            </View>
          )}
          <Pressable
            {...accountsCardHover}
            onPress={() => setFiltersExpanded((prev) => !prev)}
            style={({ pressed }) => [styles.button, styles.dateButton, webCursor, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityState={{ expanded: filtersExpanded }}
          >
            <Text style={styles.dateButtonText}>{canPickCollector && wide ? 'Date & collector' : 'Edit range'}</Text>
            <Ionicons name={filtersExpanded ? 'chevron-up' : 'chevron-down'} size={14} color={accountsPalette.ink} />
          </Pressable>
        </View>
      </LinearGradient>

      {filtersExpanded && (
        <View style={styles.rangePanel}>
          <View style={styles.dateRow}>
            <View style={styles.dateCell}>
              <Text style={styles.label}>From date</Text>
              <AppTextInput
                style={[ds.inputInChrome, styles.dateInput]}
                accessibilityLabel="From date"
                value={fromDate}
                onChangeText={setFromDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={muted}
              />
            </View>
            <View style={styles.dateCell}>
              <Text style={styles.label}>To date</Text>
              <AppTextInput
                style={[ds.inputInChrome, styles.dateInput]}
                accessibilityLabel="To date"
                value={toDate}
                onChangeText={setToDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={muted}
              />
            </View>
          </View>
          <Text style={styles.metaText}>Use YYYY-MM-DD. Results update when both dates are complete.</Text>
          {canPickCollector && (
            <View style={styles.collectorOptions}>
              <Text style={styles.label}>Collector</Text>
              <View style={styles.chipRow}>
                {[{ id: null, name: 'All accountants' }, ...collectors].map((collector) => {
                  const selected = selectedCollectorId === collector.id;
                  return (
                    <Pressable
                      key={collector.id ?? 'all'}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setSelectedCollectorId(selected ? null : collector.id)}
                      style={[styles.chip, selected && styles.chipSelected, webCursor]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{collector.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      )}

      <View style={styles.toolbar}>
        <TourTarget id="screen.accounts-receipts.workspace" native>
          <View style={styles.searchRow}>
            <View style={[styles.search, searchFocused && styles.searchFocused]}>
              <Ionicons name="search-outline" size={18} color={muted} />
              <TourTarget id="accounts.receipts.search" native event="accounts.receipts.search">
                <AppTextInput
                  style={[ds.inputInChrome, styles.searchInput]}
                  accessibilityLabel="Search receipts"
                  placeholder={wide ? 'Receipt no., student name, or admission no.' : 'Receipt, name or admission no.'}
                  placeholderTextColor={muted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  returnKeyType="search"
                />
              </TourTarget>
              {searchQuery.length > 0 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearchQuery('')} hitSlop={7} style={webCursor}>
                  <Ionicons name="close-circle" size={17} color={muted} />
                </Pressable>
              )}
            </View>
            <Pressable
              {...(!exporting && !loading && ready ? accountsCardHover : {})}
              accessibilityRole="button"
              accessibilityLabel="Export receipts as CSV"
              accessibilityState={{ busy: exporting }}
              onPress={handleExportCsv}
              disabled={exporting || loading || !ready}
              style={({ pressed }) => [styles.button, styles.primaryButton, webCursor, (exporting || loading || !ready || pressed) && styles.pressed]}
            >
              {exporting ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="download-outline" size={16} color={accountsPalette.gold} />}
              <Text style={styles.primaryText}>{exporting ? 'Exporting…' : wide ? 'Export CSV' : 'CSV'}</Text>
            </Pressable>
          </View>
        </TourTarget>
        <View style={styles.filterBar}>
          <TourTarget id="accounts.receipts.filters" native>
            <View style={styles.chipRow}>
              {CATEGORIES.map((category) => {
                const selected = selectedFilter === category;
                return (
                  <Pressable
                    key={category}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedFilter(category)}
                    style={[styles.chip, selected && styles.chipSelected, webCursor]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{category}</Text>
                  </Pressable>
                );
              })}
            </View>
          </TourTarget>
          {!loading && !loadFailed && ready && (
            <Text accessibilityLiveRegion="polite" style={styles.count}>
              {filteredReceipts.length} {filteredReceipts.length === 1 ? 'receipt' : 'receipts'} shown
            </Text>
          )}
        </View>
      </View>
    </View>
  );

  const emptyText = !ready
    ? { title: 'Enter a complete date range', detail: 'Use YYYY-MM-DD for both dates.', action: 'Edit range', onPress: () => setFiltersExpanded(true) }
    : loadFailed
      ? { title: 'Could not load receipts', detail: 'Try loading receipts for this date range again.', action: 'Try again', onPress: loadData }
      : receipts.length > 0 && hasSearchFilters
        ? { title: 'No matching receipts', detail: 'Try another receipt number, name, or category.', action: 'Clear filters', onPress: clearSearchFilters }
        : { title: 'No receipts in this range', detail: 'Choose another date range to look for receipts.', action: 'Edit range', onPress: () => setFiltersExpanded(true) };

  const empty = loading && ready ? (
    <View style={styles.loading}>
      <LogoLoader size={48} color={accent} />
      <Text style={styles.metaText}>Loading receipts…</Text>
    </View>
  ) : (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={hasSearchFilters ? 'search-outline' : 'receipt-outline'} size={25} color={accent} />
      </View>
      <View style={styles.emptyCopy}>
        <Text accessibilityRole="header" style={styles.emptyTitle}>{emptyText.title}</Text>
        <Text style={styles.metaText}>{emptyText.detail}</Text>
        <Pressable
          {...accountsCardHover}
          accessibilityRole="button"
          onPress={emptyText.onPress}
          style={({ pressed }) => [styles.button, styles.emptyButton, webCursor, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>{emptyText.action}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <TourTarget id="screen.accounts-receipts.overview" native>
      <View style={styles.container}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        {!shellActive && <AdminHeader title="Receipts" showBackButton />}
        <FlatList
          data={loading || loadFailed || !ready ? [] : filteredReceipts}
          renderItem={renderReceiptItem}
          keyExtractor={(item) => item.id}
          renderScrollComponent={renderReceiptScroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          removeClippedSubviews={Platform.OS === 'android'}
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
  const text = isDark ? '#F8F4FB' : '#191120';
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const selected = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  return StyleSheet.create({
    container: { flex: 1, backgroundColor: canvas },
    content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 30, width: '100%', maxWidth: 1440, alignSelf: 'center' },
    workspaceHeader: { gap: 8, marginBottom: 9 },
    rangeBanner: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 12, paddingVertical: 8, columnGap: 16, rowGap: 7,
      borderRadius: 14, borderTopWidth: 2, borderTopColor: accountsPalette.accent,
    },
    rangeCopy: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    rangeText: { flexShrink: 1, minWidth: 0 },
    rangeTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', lineHeight: 20 },
    rangeScope: { color: '#F1E6F7', fontSize: 11, fontWeight: '600', lineHeight: 15 },
    rangeActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
    rangeActionsCompact: { width: '100%', justifyContent: 'space-between' },
    rangeTotal: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.13)' },
    totalValue: { color: accountsPalette.gold, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
    rangePanel: { gap: 7, padding: 10, borderRadius: 12, borderWidth: 1, backgroundColor: surface, borderColor: border },
    dateRow: { flexDirection: 'row', gap: 8 },
    dateCell: { flex: 1, minWidth: 0, gap: 4 },
    dateInput: {
      minHeight: 40, paddingHorizontal: 8, borderWidth: 1, borderRadius: 8, borderColor: border,
      backgroundColor: canvas, color: text, fontSize: 13, fontVariant: ['tabular-nums'],
    },
    label: { color: accent, fontSize: 12, fontWeight: '700' },
    collectorOptions: { gap: 5 },
    toolbar: { padding: 7, gap: 6, borderRadius: 12, borderWidth: 1, backgroundColor: surface, borderColor: border },
    searchRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    search: {
      flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42,
      paddingHorizontal: 9, borderRadius: 9, backgroundColor: canvas, borderWidth: 1, borderColor: border,
    },
    searchFocused: { borderColor: accent },
    searchInput: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '500', color: text, paddingHorizontal: 0 },
    filterBar: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
      rowGap: 5, columnGap: 10,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, flexShrink: 1 },
    chip: { minHeight: 31, justifyContent: 'center', borderRadius: 7, borderWidth: 1, borderColor: border, paddingHorizontal: 8, backgroundColor: surface },
    chipSelected: { borderColor: accountsPalette.plum, backgroundColor: accountsPalette.plum },
    chipText: { color: muted, fontSize: 12, fontWeight: '700' },
    chipTextSelected: { color: '#FFFFFF' },
    count: { fontSize: 12, fontWeight: '700', color: muted },
    button: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 42, gap: 6,
      paddingHorizontal: 10, borderRadius: 9, flexShrink: 0,
    },
    dateButton: { backgroundColor: accountsPalette.gold },
    dateButtonText: { color: accountsPalette.ink, fontSize: 12, fontWeight: '800' },
    primaryButton: { backgroundColor: accountsPalette.plum },
    primaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    buttonText: { color: accent, fontSize: 12, fontWeight: '800' },
    pressed: { opacity: 0.72 },
    receiptCard: { padding: 9, marginBottom: 7, borderWidth: 1, borderRadius: 12, backgroundColor: surface, borderColor: border },
    receiptMain: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
    receiptMainWide: { flexWrap: 'nowrap', gap: 14 },
    receiptIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    receiptIdentityCompact: { flexBasis: '100%' },
    iconBox: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: selected },
    nameBlock: { flex: 1, minWidth: 0, gap: 2 },
    studentName: { color: text, fontSize: 15, fontWeight: '800' },
    metaText: { color: muted, fontSize: 12, lineHeight: 17 },
    receiptMeta: { flex: 1, minWidth: 0, gap: 2 },
    receiptTags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
    receiptNumber: { color: accent, fontSize: 12, fontWeight: '800', flexShrink: 1 },
    typeBadge: { color: muted, backgroundColor: canvas, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
    receiptActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
    receiptActionsWide: { minWidth: 164, justifyContent: 'flex-end' },
    amount: { color: isDark ? '#A7F3D0' : '#087856', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'], flexShrink: 1 },
    printButton: { backgroundColor: selected },
    loading: { paddingVertical: 22, alignItems: 'center', gap: 6 },
    empty: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 18,
      borderRadius: 13, borderWidth: 1, backgroundColor: surface, borderColor: border,
    },
    emptyIcon: { width: 47, height: 47, borderRadius: 12, backgroundColor: selected, alignItems: 'center', justifyContent: 'center' },
    emptyCopy: { flexShrink: 1, gap: 4 },
    emptyTitle: { color: text, fontSize: 16, fontWeight: '800' },
    emptyButton: { alignSelf: 'flex-start', marginTop: 3, backgroundColor: selected },
  });
};
