import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AppTextInput from '@/src/components/AppTextInput';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Toast from 'react-native-toast-message';
import AdminHeader from '../../components/AdminHeader';
import { useAccountsWebChrome } from '../../contexts/AccountsWebChromeContext';
import LogoLoader from '../../components/LogoLoader';
import { useTheme } from '../../hooks/useTheme';
import { usePermissions } from '../../hooks/usePermissions';
import { FineService } from '../../services/fineService';
import { StudentService } from '../../services/studentService';
import { APIError } from '../../services/apiClient';
import { alertCompat } from '../../utils/crossPlatformAlert';
import * as Haptics from '../../utils/haptics';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import { accountsPalette } from '../../styles/clayTokens';
import { styles as ds } from '@/src/theme/styles';
import type { Fine, FineCategory, FinePolicy, FineStats, FineStatus } from '../../types/fines';
import { FINE_STATUS_LABELS } from '../../types/fines';
import type { Student } from '../../types/models';
import {
  FINE_CARD_SWEEP_CYCLE,
  FineControlSweepVariant,
  FineKpiSweepVariant,
  FinePanelSweepVariant,
  FinesHoverStyles,
  fineBarData,
  fineBodyData,
  fineChipData,
  fineSubData,
  fineSweep,
} from './FinesHoverStyles';
import {
  formatFineCurrency,
  formatFineDate,
  formatFineSource,
  getFineStudentInitials,
  sanitizeFineReason,
} from './finePresentation';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;

const TABS: readonly {
  id: 'Dashboard' | 'Transactions' | 'Approvals' | 'Policies' | 'Waivers' | 'Disputes' | 'Reports';
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  sweep: FineControlSweepVariant;
}[] = [
  { id: 'Dashboard', label: 'Dashboard', icon: 'speedometer-outline', sweep: 'tab-dashboard' },
  { id: 'Transactions', label: 'Transactions', icon: 'receipt-outline', sweep: 'tab-transactions' },
  { id: 'Approvals', label: 'Approvals', icon: 'checkmark-done-circle-outline', sweep: 'tab-approvals' },
  { id: 'Policies', label: 'Policies', icon: 'shield-checkmark-outline', sweep: 'tab-policies' },
  { id: 'Waivers', label: 'Waivers', icon: 'hand-left-outline', sweep: 'tab-waivers' },
  { id: 'Disputes', label: 'Disputes', icon: 'alert-circle-outline', sweep: 'tab-disputes' },
  { id: 'Reports', label: 'Reports', icon: 'bar-chart-outline', sweep: 'tab-reports' },
];

type Tab = (typeof TABS)[number]['id'];

const STATUS_CONFIG: Record<
  string,
  { bg: string; text: string; border: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  PENDING_APPROVAL: { bg: '#FFF4D6', text: '#8C4A00', border: '#FCD34D', icon: 'time-outline' },
  POSTED: { bg: '#FEE2E2', text: '#991B1B', border: '#FECACA', icon: 'alert-circle-outline' },
  PARTIALLY_PAID: { bg: '#F0E6F7', text: '#4A1A75', border: '#D8B4FE', icon: 'pie-chart-outline' },
  PAID: { bg: '#DCFCE7', text: '#065F46', border: '#A7F3D0', icon: 'checkmark-circle-outline' },
  WAIVED: { bg: '#F3E8FF', text: '#6B2FA0', border: '#DDD6FE', icon: 'gift-outline' },
  PARTIALLY_WAIVED: { bg: '#EDE9FE', text: '#5B21B6', border: '#C4B5FD', icon: 'gift-outline' },
  CANCELLED: { bg: '#F1EFF7', text: '#475569', border: '#E4DDE9', icon: 'close-circle-outline' },
  REJECTED: { bg: '#F1EFF7', text: '#64748B', border: '#E4DDE9', icon: 'ban-outline' },
  DISPUTED: { bg: '#FCE7F3', text: '#9D174D', border: '#FBCFE8', icon: 'help-circle-outline' },
};

const STATUS_FILTER_CHIPS: readonly {
  key: string;
  label: string;
  sweep: FineControlSweepVariant;
}[] = [
  { key: '', label: 'All Statuses', sweep: 'chip-all' },
  { key: 'PENDING_APPROVAL', label: 'Pending Approval', sweep: 'chip-pending' },
  { key: 'POSTED', label: 'Posted', sweep: 'chip-posted' },
  { key: 'PARTIALLY_PAID', label: 'Partially Paid', sweep: 'chip-partial' },
  { key: 'PAID', label: 'Paid', sweep: 'chip-paid' },
  { key: 'WAIVED', label: 'Waived', sweep: 'chip-waived' },
  { key: 'DISPUTED', label: 'Disputed', sweep: 'chip-disputed' },
  { key: 'CANCELLED', label: 'Cancelled', sweep: 'chip-cancelled' },
];

const PANEL_SWEEP_CYCLE: readonly FinePanelSweepVariant[] = [
  'panel-purple',
  'panel-plum',
  'panel-violet',
  'panel-ink',
];

const getStudentColor = (name?: string) => {
  const colors = [
    { bg: accountsPalette.selected, text: accountsPalette.plum, border: '#D8B4FE' },
    { bg: '#FFF4D6', text: '#8C4A00', border: '#FCD34D' },
    { bg: '#F3E8FF', text: '#6B2FA0', border: '#DDD6FE' },
    { bg: '#DCFCE7', text: '#065F46', border: '#A7F3D0' },
    { bg: '#FCE7F3', text: '#9D174D', border: '#FBCFE8' },
    { bg: '#EDE9FE', text: '#4A1A75', border: '#C4B5FD' },
  ];
  if (!name) return colors[0];
  const code = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return colors[code % colors.length];
};

function StatusChip({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.POSTED;
  const label = FINE_STATUS_LABELS[status as FineStatus] || status;
  return (
    <View {...fineChipData} style={[st.chip, { backgroundColor: cfg.bg, borderColor: cfg.border }]}>
      <Ionicons name={cfg.icon} size={11} color={cfg.text} style={{ marginRight: 3 }} />
      <Text style={[st.chipText, { color: cfg.text }]}>{label}</Text>
    </View>
  );
}

export default function FinesAccountsScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { shellActive, openMobileNav } = useAccountsWebChrome();
  const { hasAnyPermission } = usePermissions();

  const canCreate = hasAnyPermission(['fine.create', 'fees.manage']);
  const canApprove = hasAnyPermission(['fine.approve', 'approvals.manage']);
  const canWaive = hasAnyPermission(['fine.waive', 'fees.manage']);

  const isDesktop = windowWidth >= 1024;
  const isTablet = windowWidth >= 640 && windowWidth < 1024;

  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const [tab, setTab] = useState<Tab>('Dashboard');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [stats, setStats] = useState<FineStats | null>(null);
  const [fines, setFines] = useState<Fine[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25, total_pages: 1 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categories, setCategories] = useState<FineCategory[]>([]);
  const [policies, setPolicies] = useState<FinePolicy[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    const [s, cats, pols] = await Promise.all([
      FineService.getStats(),
      FineService.getCategories(),
      FineService.getPolicies(),
    ]);
    setStats(s);
    setCategories(Array.isArray(cats) ? cats : []);
    setPolicies(Array.isArray(pols) ? pols : []);
  }, []);

  const loadFines = useCallback(
    async (page = 1) => {
      const res = await FineService.listFines({
        search: search || undefined,
        status: statusFilter || undefined,
        page,
        limit: 25,
      });
      setFines(res?.data || []);
      setMeta(res?.meta || { total: 0, page: 1, limit: 25, total_pages: 1 });
    },
    [search, statusFilter],
  );

  const boot = useCallback(async () => {
    try {
      setLoading(true);
      await Promise.all([loadDashboard(), loadFines(1)]);
    } catch {
      // FineService alerts on error
    } finally {
      setLoading(false);
    }
  }, [loadDashboard, loadFines]);

  useEffect(() => {
    boot();
  }, [boot]);

  useEffect(() => {
    if (tab === 'Transactions' || tab === 'Approvals') {
      const targetStatus = tab === 'Approvals' ? 'PENDING_APPROVAL' : statusFilter;
      FineService.listFines({
        search: search || undefined,
        status: targetStatus || undefined,
        page: 1,
        limit: 25,
      })
        .then((res) => {
          setFines(res?.data || []);
          setMeta(res?.meta || { total: 0, page: 1, limit: 25, total_pages: 1 });
        })
        .catch(() => {});
    }
  }, [tab, search, statusFilter]);

  const onRefresh = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRefreshing(true);
    await boot();
    setRefreshing(false);
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await FineService.exportFines();
      Toast.show({
        type: 'success',
        text1: 'Fines exported',
        text2: 'Spreadsheet download started.',
      });
    } catch {
      alertCompat('Export failed', 'Could not export fines report. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const openFilteredTransactions = (nextStatus: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStatusFilter(nextStatus);
    setTab('Transactions');
  };

  const statCardsData: {
    label: string;
    value: string;
    color: string;
    bg: string;
    icon: keyof typeof Ionicons.glyphMap;
    sub: string;
    sweep: FineKpiSweepVariant;
    actionHint: string;
    onPress: () => void;
    isProgress?: boolean;
    progress?: number;
  }[] = useMemo(
    () => [
      {
        label: 'Total Generated',
        value: formatFineCurrency(stats?.total_generated || 0),
        color: isDark ? '#DFC2F3' : accountsPalette.primary,
        bg: isDark ? accountsPalette.nightSelected : accountsPalette.selected,
        icon: 'wallet-outline',
        sub: 'Total penalties posted',
        sweep: 'kpi-purple',
        actionHint: 'View ledger',
        onPress: () => openFilteredTransactions(''),
      },
      {
        label: 'Collected',
        value: formatFineCurrency(stats?.total_collected || 0),
        color: isDark ? '#6EE7B7' : '#087856',
        bg: isDark ? 'rgba(16,185,129,0.18)' : '#DCFCE7',
        icon: 'checkmark-circle-outline',
        sub: 'Recovered to date',
        sweep: 'kpi-emerald',
        actionHint: 'View paid',
        onPress: () => openFilteredTransactions('PAID'),
      },
      {
        label: 'Outstanding',
        value: formatFineCurrency(stats?.total_outstanding || 0),
        color: isDark ? '#FCA5A5' : '#DC2626',
        bg: isDark ? 'rgba(239,68,68,0.18)' : '#FEE2E2',
        icon: 'alert-circle-outline',
        sub: 'Pending recovery',
        sweep: 'kpi-crimson',
        actionHint: 'View due',
        onPress: () => openFilteredTransactions('POSTED'),
      },
      {
        label: 'Waived',
        value: formatFineCurrency(stats?.total_waived || 0),
        color: isDark ? '#DDD6FE' : '#7B2FB5',
        bg: isDark ? 'rgba(123,47,181,0.22)' : '#F3E8FF',
        icon: 'gift-outline',
        sub: 'Principal approved',
        sweep: 'kpi-violet',
        actionHint: 'Open waivers',
        onPress: () => setTab('Waivers'),
      },
      {
        label: 'Pending Approval',
        value: String(stats?.pending_approvals_count || 0),
        color: isDark ? accountsPalette.gold : '#955A0C',
        bg: isDark ? 'rgba(249,168,37,0.18)' : '#FFF4D6',
        icon: 'time-outline',
        sub: 'Teacher requests awaiting review',
        sweep: 'kpi-gold',
        actionHint: 'Review',
        onPress: () => setTab('Approvals'),
      },
      {
        label: 'Active Disputes',
        value: String(stats?.active_disputes_count || 0),
        color: isDark ? '#F9A8D4' : '#9D174D',
        bg: isDark ? 'rgba(157,23,77,0.2)' : '#FCE7F3',
        icon: 'chatbubble-ellipses-outline',
        sub: 'Parent objections open',
        sweep: 'kpi-rose',
        actionHint: 'Inspect',
        onPress: () => setTab('Disputes'),
      },
      {
        label: 'Cancelled / Void',
        value: String(stats?.cancelled_count || 0),
        color: isDark ? '#C9BBD3' : accountsPalette.ink,
        bg: isDark ? 'rgba(255,255,255,0.08)' : '#F1EFF7',
        icon: 'close-circle-outline',
        sub: 'Dismissed or cancelled',
        sweep: 'kpi-ink',
        actionHint: 'View void',
        onPress: () => openFilteredTransactions('CANCELLED'),
      },
      {
        label: 'Collection Rate',
        value: `${stats?.collection_percentage || 0}%`,
        color: isDark ? '#DFC2F3' : accountsPalette.plum,
        bg: isDark ? accountsPalette.nightSelected : accountsPalette.selected,
        icon: 'pie-chart-outline',
        sub: 'Collected vs generated',
        sweep: 'kpi-plum',
        actionHint: 'Aging report',
        onPress: () => setTab('Reports'),
        isProgress: true,
        progress: Math.min((stats?.collection_percentage || 0) / 100, 1),
      },
    ],
    [isDark, stats],
  );

  if (loading) {
    return (
      <View style={[st.root, { backgroundColor: canvas }]}>
        <FinesHoverStyles />
        {!shellActive && (
          <AdminHeader title="Fines & Adjustments" showMenuButton onMenuPress={openMobileNav} />
        )}
        <View style={st.center}>
          <LogoLoader size={56} color={accent} />
          <Text style={[st.loadingHint, { color: muted }]}>Loading fines & adjustments…</Text>
        </View>
      </View>
    );
  }

  const cardWidth = isDesktop ? '23.8%' : isTablet ? '48.5%' : '48%';
  const totalBadgeCount = meta.total || fines.length;

  return (
    <View style={[st.root, { backgroundColor: canvas }]}>
      <FinesHoverStyles />
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {!shellActive && (
        <AdminHeader
          title="Fines & Adjustments"
          showBackButton
          showMenuButton
          onMenuPress={openMobileNav}
        />
      )}

      {/* School Ribbon Workspace Banner + Navigation Tabs */}
      <View style={[st.topChrome, { backgroundColor: surface, borderBottomColor: border }]}>
        <View style={st.maxWidthWrap}>
          <LinearGradient
            colors={SCHOOL_CONFIG.theme.ribbonGradient}
            locations={SCHOOL_CONFIG.theme.ribbonGradientLocations}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[st.heroBanner, isDesktop && st.heroBannerWide]}
          >
            <View style={st.heroTextGroup}>
              <View style={st.heroIconOrb}>
                <Ionicons name="shield-checkmark-outline" size={20} color={accountsPalette.gold} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={st.heroTitleLine}>
                  <Text accessibilityRole="header" style={st.heroTitle}>
                    Fines & Adjustments
                  </Text>
                  <View style={st.heroCountPill}>
                    <Text style={st.heroCountText}>{totalBadgeCount} total</Text>
                  </View>
                </View>
                <Text style={st.heroSub} numberOfLines={1}>
                  Track disciplinary penalties, fee adjustments, waivers & parent disputes
                </Text>
              </View>
            </View>

            <View style={st.headerActionRow}>
              {canCreate && (
                <Pressable
                  {...fineSweep('btn-ink')}
                  style={({ pressed }) => [
                    st.heroPrimaryBtn,
                    webCursor,
                    pressed && st.pressed,
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setCreateOpen(true);
                  }}
                >
                  <Ionicons name="add-circle" size={18} color={accountsPalette.ink} />
                  <Text style={st.heroPrimaryBtnText}>Create Fine</Text>
                </Pressable>
              )}

              <Pressable
                {...(!exporting ? fineSweep('btn-gold') : {})}
                style={({ pressed }) => [
                  st.heroGhostBtn,
                  webCursor,
                  (exporting || pressed) && st.pressed,
                ]}
                onPress={handleExport}
                disabled={exporting}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Export fines report"
              >
                {exporting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="download-outline" size={17} color="#FFFFFF" />
                )}
                {isDesktop && (
                  <Text style={st.heroGhostBtnText}>{exporting ? 'Exporting…' : 'Export'}</Text>
                )}
              </Pressable>

              <Pressable
                {...(!refreshing ? fineSweep('btn-violet') : {})}
                style={({ pressed }) => [
                  st.heroGhostBtn,
                  webCursor,
                  (refreshing || pressed) && st.pressed,
                ]}
                onPress={onRefresh}
                disabled={refreshing}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Refresh fines"
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="refresh-outline" size={17} color="#FFFFFF" />
                )}
                {isDesktop && <Text style={st.heroGhostBtnText}>Refresh</Text>}
              </Pressable>
            </View>
          </LinearGradient>

          {/* 7 Tabs — each tab sweeps left-to-right in a distinct School Colour */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={st.tabsScroll}
            contentContainerStyle={st.tabsContent}
          >
            {TABS.map((t) => {
              const active = tab === t.id;
              const badge =
                t.id === 'Approvals'
                  ? stats?.pending_approvals_count
                  : t.id === 'Disputes'
                    ? stats?.active_disputes_count
                    : 0;
              return (
                <Pressable
                  key={t.id}
                  {...(!active ? fineSweep(t.sweep) : {})}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setTab(t.id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    st.tabPill,
                    active
                      ? st.tabPillActive
                      : [
                          st.tabPillInactive,
                          {
                            backgroundColor: canvas,
                            borderColor: border,
                          },
                        ],
                    webCursor,
                    pressed && st.pressed,
                  ]}
                >
                  <Ionicons
                    name={t.icon}
                    size={15}
                    color={active ? accountsPalette.gold : muted}
                  />
                  <Text
                    style={[
                      st.tabLabel,
                      active ? st.tabLabelActive : { color: muted },
                    ]}
                  >
                    {t.label}
                  </Text>
                  {Boolean(badge && badge > 0) && (
                    <View
                      {...fineChipData}
                      style={[
                        st.tabBadge,
                        active && st.tabBadgeActive,
                      ]}
                    >
                      <Text style={[st.tabBadgeText, active && st.tabBadgeTextActive]}>
                        {badge}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* Tab 1: Dashboard */}
      {tab === 'Dashboard' && (
        <ScrollView
          contentContainerStyle={[st.scrollContent, st.maxWidthWrap]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {/* 8 Interactive Stat Cards — each fills left-to-right in its own School Colour */}
          <View style={st.grid}>
            {statCardsData.map((card) => (
              <Pressable
                key={card.label}
                {...fineSweep(card.sweep)}
                onPress={card.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${card.label}: ${card.value}. ${card.sub}`}
                style={({ pressed }) => [
                  st.statCard,
                  {
                    width: cardWidth,
                    backgroundColor: surface,
                    borderColor: border,
                  },
                  webCursor,
                  pressed && st.pressed,
                ]}
              >
                <View style={st.statCardHeader}>
                  <View {...fineChipData} style={[st.statIconWrap, { backgroundColor: card.bg }]}>
                    <Ionicons name={card.icon} size={18} color={card.color} />
                  </View>
                  <Text style={[st.statLabel, { color: muted }]} numberOfLines={1}>
                    {card.label}
                  </Text>
                </View>

                <Text
                  style={[st.statValue, { color: card.color }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {card.value}
                </Text>

                {card.isProgress ? (
                  <View style={st.progressContainer}>
                    <View
                      style={[
                        st.progressTrack,
                        { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#EDE9F3' },
                      ]}
                    >
                      <View
                        {...fineBarData}
                        style={[
                          st.progressFill,
                          {
                            width: `${Math.max(Math.min((card.progress || 0) * 100, 100), 4)}%`,
                            backgroundColor: card.color,
                          },
                        ]}
                      />
                    </View>
                    <View {...fineSubData} style={st.statFooterRow}>
                      <Text style={[st.statSub, { color: muted }]} numberOfLines={1}>
                        {card.sub}
                      </Text>
                      <Text style={[st.statHint, { color: accent }]}>{card.actionHint} →</Text>
                    </View>
                  </View>
                ) : (
                  <View {...fineSubData} style={st.statFooterRow}>
                    <Text style={[st.statSub, { color: muted }]} numberOfLines={1}>
                      {card.sub}
                    </Text>
                    <Text style={[st.statHint, { color: accent }]}>{card.actionHint} →</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>

          {/* Section: Recent Transactions */}
          <View style={st.sectionHeader}>
            <View>
              <Text style={[st.sectionTitle, { color: textStrong }]}>Recent Transactions</Text>
              <Text style={[st.sectionSub, { color: muted }]}>
                Latest fines posted to student accounts
              </Text>
            </View>
            <Pressable
              {...fineSweep('btn-purple')}
              style={({ pressed }) => [
                st.viewAllBtn,
                { backgroundColor: surface, borderColor: border },
                webCursor,
                pressed && st.pressed,
              ]}
              onPress={() => setTab('Transactions')}
            >
              <Text style={[st.viewAllText, { color: accent }]}>
                View all ({meta.total || fines.length})
              </Text>
              <Ionicons name="arrow-forward" size={14} color={accent} />
            </Pressable>
          </View>

          <View style={st.listWrap}>
            {(fines || []).slice(0, 8).map((item, idx) => (
              <FineRow
                key={item.id}
                item={item}
                index={idx}
                isDark={isDark}
                onPress={() => router.push(`/accounts/fines/${item.id}` as never)}
              />
            ))}

            {fines.length === 0 && (
              <Empty
                icon="shield-checkmark-outline"
                title="No active fines posted"
                text="No manual or automatic fines have been posted yet. You can create a fine or adjust fees at any time."
                actionLabel={canCreate ? 'Create Fine' : undefined}
                onAction={canCreate ? () => setCreateOpen(true) : undefined}
                isDark={isDark}
              />
            )}
          </View>
        </ScrollView>
      )}

      {/* Tab 2 & 3: Transactions & Approvals */}
      {(tab === 'Transactions' || tab === 'Approvals') && (
        <View style={[st.flexMain, st.maxWidthWrap]}>
          <View style={[st.toolbarCard, { backgroundColor: surface, borderColor: border }]}>
            <View style={st.searchRow}>
              <View style={[st.searchBox, { backgroundColor: canvas, borderColor: border }]}>
                <Ionicons name="search-outline" size={17} color={muted} />
                <AppTextInput
                  style={[ds.inputInChrome, st.searchInput, { color: textStrong }]}
                  placeholder="Search student name, admission no, fine ID…"
                  placeholderTextColor={muted}
                  value={search}
                  onChangeText={setSearch}
                />
                {Boolean(search) && (
                  <Pressable onPress={() => setSearch('')} hitSlop={6} style={webCursor}>
                    <Ionicons name="close-circle" size={16} color={muted} />
                  </Pressable>
                )}
              </View>

              {canCreate && tab === 'Transactions' && (
                <Pressable
                  {...fineSweep('btn-ink')}
                  style={({ pressed }) => [
                    st.actionBtnPrimary,
                    webCursor,
                    pressed && st.pressed,
                  ]}
                  onPress={() => setCreateOpen(true)}
                >
                  <Ionicons name="add" size={18} color={accountsPalette.ink} />
                  <Text style={st.actionBtnPrimaryText}>New Fine</Text>
                </Pressable>
              )}

              <Pressable
                {...fineSweep('btn-gold')}
                style={({ pressed }) => [
                  st.iconBtnGhost,
                  { backgroundColor: canvas, borderColor: border },
                  webCursor,
                  pressed && st.pressed,
                ]}
                onPress={handleExport}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Export fines"
              >
                <Ionicons name="download-outline" size={18} color={accent} />
              </Pressable>
            </View>

            {tab === 'Transactions' && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={st.filterScroll}
                contentContainerStyle={st.filterRow}
              >
                {STATUS_FILTER_CHIPS.map((s) => {
                  const on = statusFilter === s.key;
                  return (
                    <Pressable
                      key={s.key || 'all'}
                      {...(!on ? fineSweep(s.sweep) : {})}
                      onPress={() => setStatusFilter(s.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[
                        st.filterChip,
                        on
                          ? st.filterChipOn
                          : { backgroundColor: canvas, borderColor: border },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={[
                          st.filterChipText,
                          on ? st.filterChipTextOn : { color: muted },
                        ]}
                      >
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          <FlatList
            data={fines}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingBottom: 60, paddingHorizontal: 16 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            renderItem={({ item, index }) => (
              <FineRow
                item={item}
                index={index}
                isDark={isDark}
                onPress={() => router.push(`/accounts/fines/${item.id}` as never)}
              />
            )}
            ListEmptyComponent={
              <Empty
                icon={tab === 'Approvals' ? 'checkmark-circle-outline' : 'search-outline'}
                title={tab === 'Approvals' ? 'No pending approvals' : 'No records found'}
                text={
                  tab === 'Approvals'
                    ? 'All fine requests raised by teachers have been reviewed.'
                    : 'No fines match your current search query or status filter.'
                }
                isDark={isDark}
              />
            }
          />

          <View style={[st.paginationBar, { backgroundColor: surface, borderTopColor: border }]}>
            <Text style={[st.pageHint, { color: muted }]}>
              Page {meta.page} of {meta.total_pages} · {meta.total} records
            </Text>

            <View style={st.paginationBtns}>
              <Pressable
                {...(meta.page > 1 ? fineSweep('btn-plum') : {})}
                disabled={meta.page <= 1}
                onPress={() => loadFines(meta.page - 1)}
                style={[
                  st.pageBtn,
                  { backgroundColor: canvas, borderColor: border },
                  meta.page <= 1 && st.pageBtnDisabled,
                  webCursor,
                ]}
              >
                <Ionicons
                  name="chevron-back"
                  size={16}
                  color={meta.page <= 1 ? muted : accent}
                />
                <Text style={[st.pageBtnText, { color: meta.page <= 1 ? muted : accent }]}>
                  Previous
                </Text>
              </Pressable>

              <Pressable
                {...(meta.page < meta.total_pages ? fineSweep('btn-gold') : {})}
                disabled={meta.page >= meta.total_pages}
                onPress={() => loadFines(meta.page + 1)}
                style={[
                  st.pageBtn,
                  { backgroundColor: canvas, borderColor: border },
                  meta.page >= meta.total_pages && st.pageBtnDisabled,
                  webCursor,
                ]}
              >
                <Text
                  style={[
                    st.pageBtnText,
                    { color: meta.page >= meta.total_pages ? muted : accent },
                  ]}
                >
                  Next
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={meta.page >= meta.total_pages ? muted : accent}
                />
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* Tab 4: Policies */}
      {tab === 'Policies' && (
        <PoliciesTab
          categories={categories}
          policies={policies}
          canManage={canCreate}
          isDark={isDark}
          onReload={loadDashboard}
        />
      )}

      {/* Tab 5: Waivers */}
      {tab === 'Waivers' && <WaiversTab isDark={isDark} />}

      {/* Tab 6: Disputes */}
      {tab === 'Disputes' && (
        <DisputesTab canResolve={canApprove || canWaive} isDark={isDark} />
      )}

      {/* Tab 7: Reports */}
      {tab === 'Reports' && <ReportsTab isDark={isDark} />}

      {/* Modal: Create Fine */}
      <CreateFineModal
        visible={createOpen}
        categories={categories}
        policies={policies}
        isDark={isDark}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          boot();
        }}
      />
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Fine Row Item Component
 * ───────────────────────────────────────────────────────────── */
function FineRow({
  item,
  index = 0,
  isDark,
  onPress,
}: {
  item: Fine;
  index?: number;
  isDark: boolean;
  onPress: () => void;
}) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const avatar = getStudentColor(item.student_name);
  const initials = getFineStudentInitials(item.student_name);
  const sweepVariant = FINE_CARD_SWEEP_CYCLE[index % FINE_CARD_SWEEP_CYCLE.length];
  const cleanReason = sanitizeFineReason(item.reason, item.calculation_details);
  const sourceLabel = formatFineSource(item.source_type);
  const postedLabel = formatFineDate(item.created_at);
  const admNo = item.admission_no || item.student_admission_no;
  const originalAmt = Number(item.original_amount || 0);
  const outstandingAmt = Number(item.outstanding_amount || 0);
  const statusAccent =
    item.status === 'PAID'
      ? '#087856'
      : item.status === 'POSTED' || item.status === 'DISPUTED'
        ? '#DC2626'
        : item.status === 'PENDING_APPROVAL'
          ? SCHOOL_CONFIG.theme.accent
          : accountsPalette.primary;

  return (
    <Pressable
      {...fineSweep(sweepVariant)}
      style={({ pressed }) => [
        st.rowCard,
        {
          backgroundColor: surface,
          borderColor: border,
          borderLeftColor: statusAccent,
        },
        webCursor,
        pressed && st.pressed,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.student_name || 'Student'}, ${item.fine_no}, ${formatFineCurrency(outstandingAmt)}`}
    >
      <View
        {...fineChipData}
        style={[st.avatarBadge, { backgroundColor: avatar.bg, borderColor: avatar.border }]}
      >
        <Text style={[st.avatarText, { color: avatar.text }]}>{initials}</Text>
      </View>

      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <View style={st.rowTitleRow}>
          <Text style={[st.rowTitle, { color: textStrong }]} numberOfLines={1}>
            {item.student_name || 'Student'}
          </Text>
          {Boolean(item.class_name) && (
            <View
              {...fineChipData}
              style={[
                st.classBadge,
                {
                  backgroundColor: isDark ? accountsPalette.nightSelected : accountsPalette.selected,
                },
              ]}
            >
              <Text style={[st.classBadgeText, { color: accent }]}>
                {item.class_name} {item.section_name || ''}
              </Text>
            </View>
          )}
          {Boolean(postedLabel) && (
            <View {...fineSubData}>
              <Text style={[st.dateMeta, { color: muted }]}>· {postedLabel}</Text>
            </View>
          )}
        </View>

        <View style={st.rowMetaLine}>
          <Text style={[st.fineNoText, { color: accent }]}>{item.fine_no}</Text>
          {admNo ? (
            <View {...fineSubData}>
              <Text style={[st.rowMeta, { color: muted }]}>· #{admNo}</Text>
            </View>
          ) : null}
          <View {...fineChipData} style={[st.categoryTag, { backgroundColor: isDark ? 'rgba(249,168,37,0.16)' : '#FFF4D6' }]}>
            <Text style={[st.categoryTagText, { color: isDark ? accountsPalette.gold : '#8C4A00' }]}>
              {item.category_name || 'General'}
            </Text>
          </View>
          <View {...fineSubData}>
            <Text style={[st.rowMeta, { color: muted }]}>· {sourceLabel}</Text>
          </View>
        </View>

        {Boolean(cleanReason) && (
          <View {...fineSubData}>
            <Text style={[st.rowReason, { color: muted }]} numberOfLines={1}>
              {cleanReason}
            </Text>
          </View>
        )}
      </View>

      <View style={st.rowRight}>
        <Text style={[st.rowAmt, { color: textStrong }]}>
          {formatFineCurrency(outstandingAmt)}
        </Text>
        {originalAmt > 0 && originalAmt !== outstandingAmt ? (
          <View {...fineSubData}>
            <Text style={[st.rowSubAmt, { color: muted }]}>
              of {formatFineCurrency(originalAmt)}
            </Text>
          </View>
        ) : null}
        <StatusChip status={item.status} />
      </View>

      <Ionicons name="chevron-forward" size={16} color={muted} />
    </Pressable>
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Empty State Component
 * ───────────────────────────────────────────────────────────── */
function Empty({
  icon = 'shield-checkmark-outline',
  title = 'No items found',
  text,
  actionLabel,
  onAction,
  isDark,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title?: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  isDark: boolean;
}) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  return (
    <View style={[st.emptyCard, { backgroundColor: surface, borderColor: border }]}>
      <View
        style={[
          st.emptyIconBox,
          { backgroundColor: isDark ? accountsPalette.nightSelected : accountsPalette.selected },
        ]}
      >
        <Ionicons name={icon} size={32} color={accent} />
      </View>
      <Text style={[st.emptyTitle, { color: textStrong }]}>{title}</Text>
      <Text style={[st.emptyText, { color: muted }]}>{text}</Text>
      {Boolean(actionLabel && onAction) && (
        <Pressable
          {...fineSweep('btn-ink')}
          style={[st.actionBtnPrimary, webCursor]}
          onPress={onAction}
        >
          <Ionicons name="add-circle" size={16} color={accountsPalette.ink} />
          <Text style={st.actionBtnPrimaryText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Create Fine Modal (School Ribbon Theme)
 * ───────────────────────────────────────────────────────────── */
function CreateFineModal({
  visible,
  categories,
  policies,
  isDark,
  onClose,
  onCreated,
}: {
  visible: boolean;
  categories: FineCategory[];
  policies: FinePolicy[];
  isDark: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Student[]>([]);
  const [student, setStudent] = useState<Student | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [policyId, setPolicyId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedPolicy = policies.find((p) => p.id === policyId);

  useEffect(() => {
    if (query.length < 2) {
      setMatches([]);
      return;
    }
    const t = setTimeout(() => {
      StudentService.getAll<Student>({ search: query, limit: 8 })
        .then((page) => {
          setMatches(page?.data || []);
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!selectedPolicy) return;
    if (selectedPolicy.calculation_type === 'FIXED' && selectedPolicy.fixed_amount) {
      setAmount(String(selectedPolicy.fixed_amount));
    }
  }, [selectedPolicy]);

  const submit = async (confirmDuplicate = false) => {
    if (!student || !categoryId || !reason || !Number(amount)) {
      alertCompat('Missing details', 'Select a student, category, amount and reason.');
      return;
    }
    setSaving(true);
    try {
      await FineService.createFine({
        student_id: student.id,
        category_id: categoryId,
        policy_id: policyId || null,
        amount: Number(amount),
        reason,
        internal_note: note || null,
        confirm_duplicate: confirmDuplicate,
      });
      alertCompat('Fine posted', 'The parent will be notified and the student ledger updated.');
      onCreated();
    } catch (err) {
      if (err instanceof APIError && err.status === 409) {
        alertCompat(
          'Possible duplicate',
          'A similar fine exists for this student today. Create anyway?',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Create anyway', onPress: () => submit(true) },
          ],
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={st.modalBackdrop}>
        <View style={[st.modalCard, { backgroundColor: surface, borderColor: border }]}>
          <LinearGradient
            colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={st.modalHeaderGradient}
          >
            <View style={{ flex: 1 }}>
              <Text style={st.modalTitleWhite}>Create Fine / Penalty</Text>
              <Text style={st.modalSubWhite}>
                Assign a disciplinary fine or adjustment to student balance
              </Text>
            </View>
            <Pressable
              {...fineSweep('btn-gold')}
              onPress={onClose}
              style={[st.modalCloseBtn, webCursor]}
              hitSlop={8}
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </Pressable>
          </LinearGradient>

          <ScrollView style={st.modalBody} showsVerticalScrollIndicator={false}>
            <Text style={[st.fieldLabel, { color: textStrong }]}>
              Student <Text style={{ color: '#DC2626' }}>*</Text>
            </Text>
            {student ? (
              <View
                style={[
                  st.selectedStudentBox,
                  {
                    backgroundColor: isDark ? accountsPalette.nightSelected : accountsPalette.selected,
                    borderColor: accent,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[st.selectedStudentName, { color: textStrong }]}>
                    {student.display_name || `${student.first_name} ${student.last_name || ''}`}
                  </Text>
                  <Text style={[st.selectedStudentMeta, { color: accent }]}>
                    Adm: {student.admission_no}
                  </Text>
                </View>
                <Pressable
                  {...fineSweep('btn-gold')}
                  onPress={() => {
                    setStudent(null);
                    setQuery('');
                  }}
                  style={[st.changeStudentBtn, webCursor]}
                >
                  <Text style={[st.changeStudentText, { color: accountsPalette.ink }]}>Change</Text>
                </Pressable>
              </View>
            ) : (
              <View>
                <View style={[st.inputBox, { backgroundColor: canvas, borderColor: border }]}>
                  <Ionicons name="search" size={16} color={muted} />
                  <AppTextInput
                    placeholder="Search student by name or admission no…"
                    placeholderTextColor={muted}
                    value={query}
                    onChangeText={setQuery}
                    style={[ds.inputInChrome, st.input, { color: textStrong }]}
                  />
                </View>
                {matches.length > 0 && (
                  <View style={[st.matchDropdown, { backgroundColor: surface, borderColor: border }]}>
                    {matches.map((s, idx) => (
                      <Pressable
                        key={s.id}
                        {...fineSweep(FINE_CARD_SWEEP_CYCLE[idx % FINE_CARD_SWEEP_CYCLE.length])}
                        style={[st.matchItem, webCursor]}
                        onPress={() => {
                          setStudent(s);
                          setQuery('');
                          setMatches([]);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[st.matchTitle, { color: textStrong }]}>
                            {s.display_name || `${s.first_name} ${s.last_name || ''}`}
                          </Text>
                          <View {...fineSubData}>
                            <Text style={[st.matchMeta, { color: muted }]}>
                              Adm No: {s.admission_no}
                            </Text>
                          </View>
                        </View>
                        <Ionicons name="checkmark-circle-outline" size={18} color={accent} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            )}

            <Text style={[st.fieldLabel, { color: textStrong }]}>
              Fine Category <Text style={{ color: '#DC2626' }}>*</Text>
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginBottom: 8 }}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {categories
                .filter((c) => c.active)
                .map((c) => {
                  const on = categoryId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      {...(!on ? fineSweep('chip-all') : {})}
                      onPress={() => setCategoryId(c.id)}
                      style={[
                        st.filterChip,
                        on
                          ? st.filterChipOn
                          : { backgroundColor: canvas, borderColor: border },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={[
                          st.filterChipText,
                          on ? st.filterChipTextOn : { color: muted },
                        ]}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
            </ScrollView>

            {policies.filter((p) => !categoryId || p.category_id === categoryId).length > 0 && (
              <>
                <Text style={[st.fieldLabel, { color: textStrong }]}>
                  Preset Policy (optional)
                </Text>
                <View style={{ gap: 6, marginBottom: 8 }}>
                  {policies
                    .filter((p) => !categoryId || p.category_id === categoryId)
                    .map((p, idx) => {
                      const sel = policyId === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          {...(!sel
                            ? fineSweep(FINE_CARD_SWEEP_CYCLE[idx % FINE_CARD_SWEEP_CYCLE.length])
                            : {})}
                          onPress={() => setPolicyId(sel ? '' : p.id)}
                          style={[
                            st.policyCard,
                            { backgroundColor: canvas, borderColor: border },
                            sel && {
                              borderColor: accountsPalette.primary,
                              backgroundColor: isDark
                                ? accountsPalette.nightSelected
                                : accountsPalette.selected,
                            },
                            webCursor,
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[st.policyName, { color: sel ? accent : textStrong }]}>
                              {p.name}
                            </Text>
                            <View {...fineSubData}>
                              <Text style={[st.policyMeta, { color: muted }]}>
                                {p.calculation_type}
                                {p.fixed_amount ? ` · ${formatFineCurrency(Number(p.fixed_amount))}` : ''}
                                {p.per_day_amount ? ` · ${formatFineCurrency(Number(p.per_day_amount))}/day` : ''}
                              </Text>
                            </View>
                          </View>
                          <Ionicons
                            name={sel ? 'radio-button-on' : 'radio-button-off'}
                            size={18}
                            color={sel ? accent : muted}
                          />
                        </Pressable>
                      );
                    })}
                </View>
              </>
            )}

            <Text style={[st.fieldLabel, { color: textStrong }]}>
              Fine Amount (₹) <Text style={{ color: '#DC2626' }}>*</Text>
            </Text>
            <View style={[st.inputBox, { backgroundColor: canvas, borderColor: border }]}>
              <Text style={{ fontWeight: '800', color: accent, fontSize: 16 }}>₹</Text>
              <AppTextInput
                placeholder="e.g. 250"
                placeholderTextColor={muted}
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
                style={[ds.inputInChrome, st.input, { color: textStrong }]}
              />
            </View>

            <Text style={[st.fieldLabel, { color: textStrong }]}>
              Reason <Text style={{ color: '#DC2626' }}>*</Text>{' '}
              <Text style={[st.fieldHint, { color: muted }]}>(visible to parent & on receipts)</Text>
            </Text>
            <View style={[st.inputBox, { backgroundColor: canvas, borderColor: border }]}>
              <AppTextInput
                placeholder="e.g. Broken laboratory apparatus / Late book return"
                placeholderTextColor={muted}
                value={reason}
                onChangeText={setReason}
                style={[ds.inputInChrome, st.input, { color: textStrong }]}
              />
            </View>

            <Text style={[st.fieldLabel, { color: textStrong }]}>
              Internal Note <Text style={[st.fieldHint, { color: muted }]}>(staff only)</Text>
            </Text>
            <View style={[st.inputBox, { backgroundColor: canvas, borderColor: border }]}>
              <AppTextInput
                placeholder="Optional notes for audit logs…"
                placeholderTextColor={muted}
                value={note}
                onChangeText={setNote}
                style={[ds.inputInChrome, st.input, { color: textStrong }]}
              />
            </View>
          </ScrollView>

          <View style={[st.modalFooter, { borderTopColor: border }]}>
            <Pressable
              {...fineSweep('btn-gold')}
              onPress={onClose}
              style={[st.modalCancelBtn, { backgroundColor: canvas, borderColor: border }, webCursor]}
            >
              <Text style={[st.modalCancelText, { color: accent }]}>Cancel</Text>
            </Pressable>

            <Pressable
              {...(!saving ? fineSweep('btn-ink') : {})}
              style={[st.actionBtnPrimary, saving && { opacity: 0.7 }, webCursor]}
              onPress={() => submit(false)}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={accountsPalette.ink} size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={18} color={accountsPalette.ink} />
                  <Text style={st.actionBtnPrimaryText}>Post Fine</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Tab 4: Policies Component
 * ───────────────────────────────────────────────────────────── */
function PoliciesTab({
  categories,
  policies,
  canManage,
  isDark,
  onReload,
}: {
  categories: FineCategory[];
  policies: FinePolicy[];
  canManage: boolean;
  isDark: boolean;
  onReload: () => void;
}) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  return (
    <ScrollView contentContainerStyle={[st.scrollContent, st.maxWidthWrap]}>
      {canManage && (
        <View style={[st.cardSection, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[st.sectionTitle, { color: textStrong }]}>Add Fine Category</Text>
          <Text style={[st.sectionSub, { color: muted, marginBottom: 12 }]}>
            Categories group fines for reporting and policy rules
          </Text>

          <View style={st.formRow}>
            <AppTextInput
              placeholder="Category Name (e.g. Lab Damage)"
              placeholderTextColor={muted}
              value={name}
              onChangeText={setName}
              style={[
                st.formInput,
                { backgroundColor: canvas, borderColor: border, color: textStrong },
              ]}
            />
            <AppTextInput
              placeholder="Category Code (e.g. LAB_DAMAGE)"
              placeholderTextColor={muted}
              value={code}
              onChangeText={setCode}
              style={[
                st.formInput,
                { backgroundColor: canvas, borderColor: border, color: textStrong },
              ]}
            />
          </View>

          <Pressable
            {...(!submitting ? fineSweep('btn-ink') : {})}
            style={[
              st.actionBtnPrimary,
              { alignSelf: 'flex-start' },
              submitting && { opacity: 0.6 },
              webCursor,
            ]}
            disabled={submitting}
            onPress={async () => {
              if (!name || !code) {
                alertCompat('Required fields', 'Please provide a name and code.');
                return;
              }
              setSubmitting(true);
              try {
                await FineService.createCategory({ name, code: code.toUpperCase() });
                setName('');
                setCode('');
                onReload();
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {submitting ? (
              <ActivityIndicator color={accountsPalette.ink} size="small" />
            ) : (
              <>
                <Ionicons name="add-circle" size={16} color={accountsPalette.ink} />
                <Text style={st.actionBtnPrimaryText}>Add Category</Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      <Text style={[st.sectionTitle, { color: textStrong, marginTop: 16, marginBottom: 8 }]}>
        Active Categories ({categories.length})
      </Text>
      <View style={st.listWrap}>
        {categories.map((c, idx) => (
          <View
            key={c.id}
            {...fineSweep(PANEL_SWEEP_CYCLE[idx % PANEL_SWEEP_CYCLE.length])}
            style={[
              st.rowCard,
              {
                backgroundColor: surface,
                borderColor: border,
                borderLeftColor: c.active ? '#087856' : muted,
                alignItems: 'center',
              },
            ]}
          >
            <View {...fineBodyData} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                {...fineChipData}
                style={[
                  st.statIconWrap,
                  {
                    backgroundColor: c.active
                      ? '#DCFCE7'
                      : isDark
                        ? 'rgba(255,255,255,0.08)'
                        : '#F1EFF7',
                  },
                ]}
              >
                <Ionicons
                  name={c.active ? 'folder-open-outline' : 'folder-outline'}
                  size={18}
                  color={c.active ? '#087856' : muted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.rowTitle, { color: textStrong }]}>{c.name}</Text>
                <View {...fineSubData}>
                  <Text style={[st.rowMeta, { color: muted }]}>
                    Code: {c.code} · {c.active ? 'Active' : 'Disabled'}
                  </Text>
                </View>
              </View>
            </View>

            {canManage && (
              <Pressable
                {...fineSweep(c.active ? 'btn-crimson' : 'btn-emerald')}
                onPress={async () => {
                  await FineService.updateCategory(c.id, { active: !c.active });
                  onReload();
                }}
                style={[
                  st.pillBtn,
                  { backgroundColor: c.active ? '#FEE2E2' : '#DCFCE7' },
                  webCursor,
                ]}
              >
                <Text
                  style={[
                    st.pillBtnText,
                    { color: c.active ? '#DC2626' : '#065F46' },
                  ]}
                >
                  {c.active ? 'Deactivate' : 'Activate'}
                </Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>

      <Text style={[st.sectionTitle, { color: textStrong, marginTop: 20, marginBottom: 8 }]}>
        Configured Policies ({policies.length})
      </Text>
      <View style={st.listWrap}>
        {policies.map((p, idx) => (
          <View
            key={p.id}
            {...fineSweep(FINE_CARD_SWEEP_CYCLE[idx % FINE_CARD_SWEEP_CYCLE.length])}
            style={[
              st.rowCard,
              {
                backgroundColor: surface,
                borderColor: border,
                borderLeftColor: accountsPalette.primary,
                alignItems: 'center',
              },
            ]}
          >
            <View
              {...fineChipData}
              style={[
                st.statIconWrap,
                { backgroundColor: isDark ? accountsPalette.nightSelected : accountsPalette.selected },
              ]}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color={accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[st.rowTitle, { color: textStrong }]}>{p.name}</Text>
              <View {...fineSubData}>
                <Text style={[st.rowMeta, { color: muted }]}>
                  {p.category_name || 'Category'} · Formula: {p.calculation_type}
                  {p.fixed_amount ? ` · ${formatFineCurrency(Number(p.fixed_amount))}` : ''}
                  {p.per_day_amount ? ` · ${formatFineCurrency(Number(p.per_day_amount))}/day` : ''}
                  {' · '}
                  {p.auto_apply ? 'Auto-apply' : 'Manual'}
                  {p.approval_required ? ' · Approval required' : ''}
                </Text>
              </View>
            </View>
          </View>
        ))}

        {policies.length === 0 && (
          <Empty
            icon="shield-outline"
            title="No policies configured"
            text="Preset policies allow automated fee calculation for library delays, bus damage, and late fees."
            isDark={isDark}
          />
        )}
      </View>
    </ScrollView>
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Tab 5: Waivers Component
 * ───────────────────────────────────────────────────────────── */
function WaiversTab({ isDark }: { isDark: boolean }) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    FineService.listWaivers({ limit: 50 })
      .then((r) => setRows(r?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={st.center}>
        <ActivityIndicator size="large" color={accent} />
      </View>
    );
  }

  if (!rows.length) {
    return (
      <View style={st.maxWidthWrap}>
        <Empty
          icon="gift-outline"
          title="No waivers recorded"
          text="When principal or authorized accountants waive fines, waiver audit entries will appear here."
          isDark={isDark}
        />
      </View>
    );
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(i) => i.id}
      contentContainerStyle={[st.scrollContent, st.maxWidthWrap]}
      renderItem={({ item, index }) => {
        const avatar = getStudentColor(item.student_name);
        return (
          <View
            {...fineSweep(FINE_CARD_SWEEP_CYCLE[index % FINE_CARD_SWEEP_CYCLE.length])}
            style={[
              st.rowCard,
              {
                backgroundColor: surface,
                borderColor: border,
                borderLeftColor: '#087856',
                alignItems: 'center',
                marginBottom: 10,
              },
            ]}
          >
            <View
              {...fineChipData}
              style={[st.avatarBadge, { backgroundColor: avatar.bg, borderColor: avatar.border }]}
            >
              <Text style={[st.avatarText, { color: avatar.text }]}>
                {getFineStudentInitials(item.student_name)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[st.rowTitle, { color: textStrong }]}>{item.student_name}</Text>
              <View {...fineSubData}>
                <Text style={[st.rowMeta, { color: muted }]}>
                  Fine: {item.fine_no} · Reason: {item.reason || 'Management approval'}
                </Text>
              </View>
            </View>
            <Text style={[st.rowAmt, { color: isDark ? '#6EE7B7' : '#087856' }]}>
              -{formatFineCurrency(Number(item.amount))}
            </Text>
          </View>
        );
      }}
    />
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Tab 6: Disputes Component
 * ───────────────────────────────────────────────────────────── */
function DisputesTab({
  canResolve,
  isDark,
}: {
  canResolve: boolean;
  isDark: boolean;
}) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    FineService.listDisputes({ status: 'OPEN' })
      .then((r) => setRows(r?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <View style={st.center}>
        <ActivityIndicator size="large" color={accent} />
      </View>
    );
  }

  if (!rows.length) {
    return (
      <View style={st.maxWidthWrap}>
        <Empty
          icon="checkmark-circle-outline"
          title="No active disputes"
          text="Parents can request reviews for disputed fines from the student portal. None are currently pending."
          isDark={isDark}
        />
      </View>
    );
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(i) => i.id}
      contentContainerStyle={[st.scrollContent, st.maxWidthWrap]}
      renderItem={({ item, index }) => (
        <View
          {...fineSweep(PANEL_SWEEP_CYCLE[index % PANEL_SWEEP_CYCLE.length])}
          style={[
            st.rowCard,
            {
              backgroundColor: surface,
              borderColor: border,
              borderLeftColor: '#9D174D',
              flexDirection: 'column',
              alignItems: 'stretch',
              gap: 10,
              marginBottom: 10,
            },
          ]}
        >
          <View {...fineBodyData} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View {...fineChipData} style={[st.statIconWrap, { backgroundColor: '#FCE7F3' }]}>
                <Ionicons name="alert-circle-outline" size={18} color="#9D174D" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.rowTitle, { color: textStrong }]}>{item.student_name}</Text>
                <View {...fineSubData}>
                  <Text style={[st.rowMeta, { color: muted }]}>
                    Fine: {item.fine_no} · Type: {item.reason_type || item.reason}
                  </Text>
                </View>
              </View>
            </View>

            {Boolean(item.message) && (
              <View style={[st.quoteBox, { backgroundColor: canvas, borderColor: border }]}>
                <Text style={[st.quoteText, { color: textStrong }]}>{`"${item.message}"`}</Text>
              </View>
            )}
          </View>

          {canResolve && (
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <Pressable
                {...fineSweep('btn-crimson')}
                style={[st.pillBtn, { backgroundColor: '#FEE2E2' }, webCursor]}
                onPress={async () => {
                  await FineService.resolveDispute(item.id, {
                    resolution_action: 'DISMISSED',
                    resolution_note: 'Reviewed and upheld by accounts',
                  });
                  load();
                }}
              >
                <Text style={[st.pillBtnText, { color: '#DC2626' }]}>Dismiss Dispute</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    />
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Tab 7: Reports Component
 * ───────────────────────────────────────────────────────────── */
function ReportsTab({ isDark }: { isDark: boolean }) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const [aging, setAging] = useState<any>(null);
  const [cats, setCats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      FineService.getAgingReport()
        .then(setAging)
        .catch(() => {}),
      FineService.getCategoryReport()
        .then((r) => setCats(Array.isArray(r) ? r : []))
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={st.center}>
        <ActivityIndicator size="large" color={accent} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={[st.scrollContent, st.maxWidthWrap]}>
      <View style={[st.cardSection, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[st.sectionTitle, { color: textStrong }]}>Aging Analysis (Overdue Fines)</Text>
        <Text style={[st.sectionSub, { color: muted, marginBottom: 12 }]}>
          Breakdown of unpaid fine amounts by duration since posted
        </Text>

        <View style={{ gap: 8 }}>
          {aging &&
            Object.entries(aging).map(([k, v]: any, idx: number) => (
              <View
                key={k}
                {...fineSweep(FINE_CARD_SWEEP_CYCLE[idx % FINE_CARD_SWEEP_CYCLE.length])}
                style={[
                  st.reportRowCard,
                  { backgroundColor: canvas, borderColor: border },
                ]}
              >
                <Text style={[st.reportRowLabel, { color: textStrong }]}>{v.label || k}</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[st.reportRowVal, { color: textStrong }]}>
                    {formatFineCurrency(v.total_amount || 0)}
                  </Text>
                  <View {...fineSubData}>
                    <Text style={[st.reportRowSub, { color: muted }]}>{v.count || 0} fines</Text>
                  </View>
                </View>
              </View>
            ))}
        </View>
      </View>

      <View style={[st.cardSection, { backgroundColor: surface, borderColor: border, marginTop: 14 }]}>
        <Text style={[st.sectionTitle, { color: textStrong }]}>Distribution by Category</Text>
        <Text style={[st.sectionSub, { color: muted, marginBottom: 12 }]}>
          Revenue and outstanding amounts per penalty classification
        </Text>

        <View style={{ gap: 8 }}>
          {cats.map((c, idx) => (
            <View
              key={c.category_id}
              {...fineSweep(FINE_CARD_SWEEP_CYCLE[(idx + 2) % FINE_CARD_SWEEP_CYCLE.length])}
              style={[
                st.reportRowCard,
                { backgroundColor: canvas, borderColor: border },
              ]}
            >
              <View>
                <Text style={[st.reportRowLabel, { color: textStrong }]}>{c.category_name}</Text>
                <View {...fineSubData}>
                  <Text style={[st.reportRowSub, { color: muted }]}>
                    {c.fines_count || 0} total posted
                  </Text>
                </View>
              </View>
              <Text style={[st.reportRowVal, { color: isDark ? '#FCA5A5' : '#DC2626' }]}>
                {formatFineCurrency(Number(c.total_outstanding || 0))}
              </Text>
            </View>
          ))}
        </View>

        {cats.length === 0 && (
          <Text style={[st.emptyText, { color: muted, marginTop: 8 }]}>
            No fine category metrics available yet.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

/* ─────────────────────────────────────────────────────────────
 *  Styles
 * ───────────────────────────────────────────────────────────── */
const st = StyleSheet.create({
  root: { flex: 1 },
  flexMain: { flex: 1 },
  maxWidthWrap: {
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingHint: { fontSize: 13, fontWeight: '600' },
  scrollContent: { padding: 16, paddingBottom: 60 },
  pressed: { opacity: 0.76 },

  /* Top Chrome & Hero */
  topChrome: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  heroBanner: {
    borderRadius: 18,
    borderTopWidth: 2,
    borderTopColor: SCHOOL_CONFIG.theme.accent,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    marginBottom: 12,
  },
  heroBannerWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  heroTextGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 260,
  },
  heroIconOrb: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  heroCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: accountsPalette.gold,
    fontVariant: ['tabular-nums'],
  },
  heroSub: {
    fontSize: 12,
    marginTop: 3,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.84)',
  },
  headerActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  heroPrimaryBtn: {
    backgroundColor: accountsPalette.gold,
    borderWidth: 1,
    borderColor: SCHOOL_CONFIG.theme.accent,
    borderRadius: 12,
    minHeight: 40,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroPrimaryBtnText: {
    color: accountsPalette.ink,
    fontWeight: '800',
    fontSize: 13,
  },
  heroGhostBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    borderRadius: 12,
    minHeight: 40,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroGhostBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },

  /* Action Buttons inside tabs & modals */
  actionBtnPrimary: {
    backgroundColor: accountsPalette.gold,
    borderWidth: 1,
    borderColor: SCHOOL_CONFIG.theme.accent,
    borderRadius: 12,
    minHeight: 42,
    paddingVertical: 9,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtnPrimaryText: {
    color: accountsPalette.ink,
    fontWeight: '800',
    fontSize: 13,
  },
  iconBtnGhost: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Tabs */
  tabsScroll: { flexGrow: 0 },
  tabsContent: {
    paddingVertical: 2,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 38,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 12,
    gap: 6,
    borderWidth: 1,
  },
  tabPillActive: {
    backgroundColor: accountsPalette.plum,
    borderColor: accountsPalette.plum,
  },
  tabPillInactive: {},
  tabLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  tabLabelActive: {
    color: '#FFFFFF',
  },
  tabBadge: {
    backgroundColor: accountsPalette.primary,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  tabBadgeActive: {
    backgroundColor: accountsPalette.gold,
  },
  tabBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tabBadgeTextActive: {
    color: accountsPalette.ink,
  },

  /* Stat Cards Grid */
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 22,
  },
  statCard: {
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    minHeight: 116,
    justifyContent: 'space-between',
    gap: 6,
  },
  statCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  statFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  statSub: {
    fontSize: 11,
    fontWeight: '500',
    flex: 1,
  },
  statHint: {
    fontSize: 11,
    fontWeight: '800',
    flexShrink: 0,
  },
  progressContainer: { gap: 5 },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 999,
  },

  /* Section Header */
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionSub: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  viewAllText: {
    fontWeight: '800',
    fontSize: 12,
  },

  /* List & Cards */
  listWrap: { gap: 10 },
  rowCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  rowTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  classBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
  },
  classBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dateMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
  rowMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  fineNoText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowMeta: { fontSize: 12, fontWeight: '500' },
  categoryTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  rowReason: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  rowAmt: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  rowSubAmt: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  /* Status Chip */
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },

  /* Toolbar Card */
  toolbarCard: {
    margin: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 42,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
    backgroundColor: 'transparent',
  },
  filterScroll: { flexGrow: 0 },
  filterRow: { gap: 7, flexDirection: 'row' },
  filterChip: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterChipOn: {
    backgroundColor: accountsPalette.plum,
    borderColor: accountsPalette.plum,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterChipTextOn: { color: '#FFFFFF' },

  /* Pagination */
  paginationBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  pageHint: { fontSize: 12, fontWeight: '600' },
  paginationBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: { fontSize: 12, fontWeight: '700' },

  /* Empty State */
  emptyCard: {
    borderRadius: 18,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginVertical: 12,
    gap: 10,
  },
  emptyIconBox: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 380,
    lineHeight: 18,
  },

  /* Centered Modal */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,10,24,0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 22,
    borderWidth: 1,
    maxHeight: '90%',
    overflow: 'hidden',
    ...(IS_WEB ? { boxShadow: '0 24px 60px rgba(15,10,24,0.35)' } : { elevation: 12 }),
  },
  modalHeaderGradient: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 2,
    borderBottomColor: SCHOOL_CONFIG.theme.accent,
  },
  modalTitleWhite: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  modalSubWhite: { fontSize: 12, marginTop: 2, color: 'rgba(255,255,255,0.84)' },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { padding: 18 },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
  modalCancelBtn: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalCancelText: { fontWeight: '800', fontSize: 13 },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  fieldHint: { fontWeight: '400', fontSize: 11 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
    backgroundColor: 'transparent',
  },
  selectedStudentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  selectedStudentName: { fontSize: 14, fontWeight: '800' },
  selectedStudentMeta: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  changeStudentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: accountsPalette.gold,
  },
  changeStudentText: { fontSize: 11, fontWeight: '800' },
  matchDropdown: {
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
    overflow: 'hidden',
  },
  matchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(107,47,160,0.12)',
  },
  matchTitle: { fontSize: 13, fontWeight: '700' },
  matchMeta: { fontSize: 11, marginTop: 1 },
  policyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  policyName: { fontSize: 13, fontWeight: '700' },
  policyMeta: { fontSize: 11, marginTop: 2 },

  /* Policies & Reports */
  cardSection: {
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
  },
  formRow: { gap: 10, marginBottom: 12 },
  formInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 44,
  },
  pillBtn: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillBtnText: { fontSize: 12, fontWeight: '800' },
  quoteBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  quoteText: { fontSize: 13, fontStyle: 'italic', lineHeight: 18 },
  reportRowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  reportRowLabel: { fontSize: 14, fontWeight: '700' },
  reportRowVal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  reportRowSub: { fontSize: 11, marginTop: 1 },
});
