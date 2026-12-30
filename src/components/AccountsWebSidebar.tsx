import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Platform } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { accountsCardHover, accountsHoverChip } from './accounts/AccountsHoverStyles';
import { accountsPalette } from '../styles/clayTokens';
import { SCHOOL_NAME } from '../constants/school';
import {
  DASHBOARD_SIDEBAR_COLLAPSED,
  DASHBOARD_SIDEBAR_EXPANDED,
} from './DashboardWebSidebar';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export interface AccountsSidebarNavItem {
  title: string;
  icon: IconName;
  route: string;
  gradient: [string, string];
  badge?: number;
  category?: string;
  /** RBAC permission required to see this entry (optional). */
  permission?: string;
}

function routeIsActive(pathname: string, itemRoute: string): boolean {
  const p = pathname.split('?')[0].replace(/\/$/, '') || '';
  const r = itemRoute.replace(/\/$/, '');
  if (p === r) return true;
  if (r === '/accounts/dashboard') return p === '/accounts/dashboard';
  return p.startsWith(`${r}/`);
}

const SECTION_LABELS = {
  workspace: 'Workspace',
  people: 'People',
  system: 'System',
} as const;

/** Shared accounts portal nav — used by the desktop sidebar and the mobile drawer. */
export const ACCOUNTS_SIDEBAR_NAV: AccountsSidebarNavItem[] = [
  {
    title: 'Dashboard',
    icon: 'grid-outline',
    route: '/accounts/dashboard',
    gradient: ['#3B82F6', '#1D4ED8'],
    category: 'Overview',
  },
  {
    title: 'Transactions',
    icon: 'swap-horizontal-outline',
    route: '/accounts/fees',
    gradient: ['#10B981', '#059669'],
    category: 'Fees & payments',
  },
  {
    title: 'Fines & Penalties',
    icon: 'shield-checkmark-outline',
    route: '/accounts/fines',
    gradient: ['#D97706', '#F59E0B'],
    category: 'Fees & payments',
    permission: 'fees.view',
  },
  {
    title: 'Event Collections',
    icon: 'ticket-outline',
    route: '/accounts/event-collections',
    gradient: ['#4F46E5', '#06B6D4'],
    category: 'Fees & payments',
  },
  {
    title: 'Reports',
    icon: 'bar-chart-outline',
    route: '/accounts/invoices',
    gradient: ['#8B5CF6', '#6D28D9'],
    category: 'Invoices',
  },
  {
    title: 'Marks Export',
    icon: 'download-outline',
    route: '/accounts/marks',
    gradient: ['#2563EB', '#1D4ED8'],
    category: 'School reports',
  },
  {
    title: 'Exams',
    icon: 'clipboard-outline',
    route: '/accounts/exams',
    gradient: ['#3730A3', '#0EA5E9'],
    category: 'Academic',
  },
  {
    title: 'OMR Answer Keys',
    icon: 'key-outline',
    route: '/accounts/omr-answer-key',
    gradient: ['#4F46E5', '#06B6D4'],
    category: 'Academic',
    permission: 'omr.create_answer_key',
  },
  {
    title: 'Print OMR Sheets',
    icon: 'print-outline',
    route: '/accounts/omr-print',
    gradient: ['#4338CA', '#6366F1'],
    category: 'Academic',
    permission: 'omr.view',
  },
  {
    title: 'Certificates',
    icon: 'ribbon-outline',
    route: '/accounts/certificate-generator',
    gradient: ['#1E40AF', '#06B6D4'],
    category: 'Certificates',
    permission: 'certificates.issue',
  },
  {
    title: 'Users / Clients',
    icon: 'people-outline',
    route: '/accounts/manage-users',
    gradient: ['#0EA5E9', '#0284C7'],
    category: 'Directory',
  },
  {
    title: 'Pending Enrolments',
    icon: 'person-add-outline',
    route: '/accounts/pending-enrollments',
    gradient: ['#8B5CF6', '#7C3AED'],
    category: 'Admissions',
  },
  {
    title: 'Student Login QR Codes',
    icon: 'qr-code-outline',
    route: '/accounts/student-login-qr',
    gradient: ['#5B21B6', '#8B5CF6'],
    category: 'Student access',
  },
  {
    title: 'Role Login QR Codes',
    icon: 'qr-code-outline',
    route: '/accounts/role-login-qr',
    gradient: ['#0F766E', '#0D9488'],
    category: 'Staff access',
  },
  {
    title: 'Hostel Students',
    icon: 'bed-outline',
    route: '/accounts/hostel',
    gradient: ['#312E81', '#6366F1'],
    category: 'Student services',
    permission: 'hostel.allocate',
  },
  {
    title: 'Apply Leave',
    icon: 'document-text-outline',
    route: '/accounts/leaves',
    gradient: ['#9A3412', '#FB923C'],
    category: 'People',
  },
  {
    title: 'Updates',
    icon: 'notifications-circle-outline',
    route: '/accounts/updates',
    gradient: ['#4F46E5', '#6366F1'],
    category: 'Workspace',
  },
];

interface AccountsWebSidebarProps {
  collapsed: boolean;
  pendingEnrollmentsBadge?: number;
}

function NavRow({
  item,
  collapsed,
  active,
  isDark,
  onNavigate,
  styles,
}: {
  item: AccountsSidebarNavItem;
  collapsed: boolean;
  active: boolean;
  isDark: boolean;
  onNavigate: (route: string) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const showBadge = item.badge !== undefined && item.badge > 0;
  const iconColor = active
    ? (isDark ? accountsPalette.gold : accountsPalette.plum)
    : (isDark ? accountsPalette.nightMuted : accountsPalette.muted);

  return (
    <Pressable
      onPress={() => onNavigate(item.route)}
      {...accountsCardHover}
      style={[styles.row, collapsed && styles.rowCollapsed, active && styles.rowActiveShell]}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      accessibilityState={{ selected: active }}
    >
      {active && <View pointerEvents="none" style={styles.activeMark} />}
      <View {...accountsHoverChip} style={[styles.iconWrap, active && styles.iconActive]}>
        <Ionicons name={item.icon} size={19} color={iconColor} />
        {collapsed && showBadge ? <View style={styles.badgeDot} /> : null}
      </View>

      {!collapsed ? (
        <View style={styles.meta}>
          <View style={styles.titleRow}>
            <Text style={[styles.itemTitle, active && styles.itemTitleActive]} numberOfLines={1}>
              {item.title}
            </Text>
            {showBadge ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.badge! > 99 ? '99+' : item.badge}</Text>
              </View>
            ) : null}
          </View>
          {item.category ? (
            <Text style={[styles.category, active && styles.categoryActive]} numberOfLines={1}>
              {item.category}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

export function useAccountsLogout() {
  const { signOut } = useAuth();
  const router = useRouter();
  return useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      await AsyncStorage.removeItem('accounts_auto_login');
      await signOut();
      router.replace('/welcome');
    } catch (e) {
      console.error('Button action failed:', e);
    }
  }, [router, signOut]);
}

export default function AccountsWebSidebar({
  collapsed,
  pendingEnrollmentsBadge = 0,
}: AccountsWebSidebarProps) {
  const { isDark } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const onLogout = useAccountsLogout();
  const { hasPermission } = usePermissions();
  const [logoutHovered, setLogoutHovered] = useState(false);

  const widthSV = useSharedValue(
    collapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED,
  );

  useEffect(() => {
    widthSV.value = withTiming(
      collapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED,
      { duration: 280, easing: Easing.out(Easing.cubic) },
    );
  }, [collapsed, widthSV]);

  const shellAnimStyle = useAnimatedStyle(() => ({
    width: widthSV.value,
    overflow: 'hidden' as const,
  }));

  const items = useMemo(() => {
    return ACCOUNTS_SIDEBAR_NAV
      .filter((it) => !it.permission || hasPermission(it.permission))
      .map((it) =>
        it.route === '/accounts/pending-enrollments' && pendingEnrollmentsBadge > 0
          ? { ...it, badge: pendingEnrollmentsBadge }
          : it,
      );
  }, [pendingEnrollmentsBadge, hasPermission]);

  const grouped = useMemo(() => {
    const workspace = items.filter((i) =>
      [
        '/accounts/dashboard',
        '/accounts/fees',
        '/accounts/invoices',
        '/accounts/marks',
        '/accounts/exams',
        '/accounts/omr-answer-key',
        '/accounts/omr-print',
        '/accounts/certificate-generator',
      ].includes(i.route),
    );
    const people = items.filter((i) =>
      ['/accounts/manage-users', '/accounts/pending-enrollments', '/accounts/student-login-qr', '/accounts/role-login-qr', '/accounts/leaves'].includes(i.route),
    );
    const system = items.filter((i) => i.route === '/accounts/settings');
    return [
      { key: 'workspace' as const, label: SECTION_LABELS.workspace, items: workspace },
      { key: 'people' as const, label: SECTION_LABELS.people, items: people },
      { key: 'system' as const, label: SECTION_LABELS.system, items: system },
    ].filter((g) => g.items.length > 0);
  }, [items]);

  const flatForCollapsed = useMemo(() => items, [items]);

  const styles = useMemo(() => createStyles(isDark, collapsed), [isDark, collapsed]);

  const onNavigate = useCallback(
    (route: string) => {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push(route as any);
      } catch (e) {
        console.error('Button action failed:', e);
      }
    },
    [router],
  );

  return (
    <Animated.View style={[styles.shellOuter, shellAnimStyle]}>
      <View style={styles.shellInner}>
        <View style={[styles.topBrand, !collapsed && styles.topBrandExpanded]}>
          <LinearGradient
            colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
            locations={[0, 0.55, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.brandPill}
          >
            <View style={styles.brandOrb}>
              <Ionicons name="wallet-outline" size={collapsed ? 17 : 19} color="#FFFFFF" />
            </View>
            {!collapsed ? (
              <View style={styles.brandTextWrap}>
                <Text style={styles.brandName} numberOfLines={1}>
                  {SCHOOL_NAME || 'SchoolIMS'}
                </Text>
                <View style={styles.brandSubRow}>
                  <View style={styles.brandLiveDot} />
                  <Text style={styles.brandSub}>Accounts</Text>
                </View>
              </View>
            ) : null}
          </LinearGradient>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          {collapsed
            ? flatForCollapsed.map((item) => (
                <NavRow
                  key={item.route}
                  item={item}
                  collapsed
                  active={routeIsActive(pathname, item.route)}
                  isDark={isDark}
                  onNavigate={onNavigate}
                  styles={styles}
                />
              ))
            : grouped.map((group) => (
                <View key={group.key} style={styles.sectionBlock}>
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionHeadLabel}>{group.label}</Text>
                    <View style={styles.sectionHeadLine} />
                  </View>
                  <View style={styles.navStack}>
                    {group.items.map((item) => (
                      <NavRow
                        key={item.route}
                        item={item}
                        collapsed={false}
                        active={routeIsActive(pathname, item.route)}
                        isDark={isDark}
                        onNavigate={onNavigate}
                        styles={styles}
                      />
                    ))}
                  </View>
                </View>
              ))}
        </ScrollView>

        <Pressable
          onPress={onLogout}
          accessibilityLabel="Logout"
          onHoverIn={() => setLogoutHovered(true)}
          onHoverOut={() => setLogoutHovered(false)}
          style={[Platform.OS === 'web' && { cursor: 'pointer' }]}
          accessibilityRole="button"
        >
          <View
            style={[
              styles.logoutRow,
              collapsed && styles.logoutRowCollapsed,
              logoutHovered && styles.logoutHovered,
            ]}
          >
            <View style={styles.iconWrapLogout}>
              <Ionicons
                name="log-out-outline"
                size={collapsed ? 17 : 14}
                color={isDark ? 'rgba(248,113,113,0.95)' : '#DC2626'}
              />
            </View>
            {!collapsed ? <Text style={styles.logoutLabel}>Logout</Text> : null}
          </View>
        </Pressable>
      </View>
    </Animated.View>
  );
}

function createStyles(isDark: boolean, collapsed: boolean) {
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const logoutColor = isDark ? '#FDA4AF' : '#A53648';

  return StyleSheet.create({
    shellOuter: { alignSelf: 'stretch', flexShrink: 0 },
    shellInner: {
      flex: 1, backgroundColor: isDark ? accountsPalette.nightPanel : '#FFFFFF',
      borderRightWidth: 1, borderRightColor: border,
    },
    topBrand: { padding: collapsed ? 10 : 14, alignItems: 'center' },
    topBrandExpanded: { alignItems: 'stretch' },
    brandPill: {
      flexDirection: 'row', alignItems: 'center', padding: collapsed ? 7 : 14,
      borderRadius: 16, gap: 10, overflow: 'hidden',
    },
    brandOrb: {
      width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)',
    },
    brandTextWrap: { flex: 1, minWidth: 0 },
    brandName: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.3 },
    brandSubRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    brandLiveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: accountsPalette.gold },
    brandSub: { fontSize: 10, fontWeight: '600', letterSpacing: 1.4, color: accountsPalette.gold, textTransform: 'uppercase' },
    scroll: { flex: 1, minHeight: 0 },
    scrollContent: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 16 },
    sectionBlock: { marginBottom: 18 },
    sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, paddingHorizontal: 10 },
    sectionHeadLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.3, color: muted, textTransform: 'uppercase' },
    sectionHeadLine: { flex: 1, height: 1, backgroundColor: border },
    navStack: { gap: 2 },
    row: {
      flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 10,
      paddingVertical: 6, gap: 10, borderRadius: 12, overflow: 'hidden',
    },
    rowCollapsed: { justifyContent: 'center', paddingHorizontal: 0, marginBottom: 4 },
    rowActiveShell: { backgroundColor: isDark ? accountsPalette.nightSelected : accountsPalette.selected },
    activeMark: { position: 'absolute', left: 0, width: 3, height: 20, borderRadius: 2, backgroundColor: isDark ? accountsPalette.gold : accountsPalette.primary },
    iconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    iconActive: { backgroundColor: isDark ? accountsPalette.plum : '#FAF6FD' },
    badgeDot: { position: 'absolute', top: 2, right: 2, width: 8, height: 8, borderRadius: 4, backgroundColor: logoutColor },
    meta: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    itemTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: isDark ? '#F8F4FB' : accountsPalette.ink },
    itemTitleActive: { color: isDark ? accountsPalette.gold : accountsPalette.plum, fontWeight: '700' },
    category: { fontSize: 11, color: muted, marginTop: 2 },
    categoryActive: { color: isDark ? accountsPalette.nightMuted : accountsPalette.primary },
    badge: { minWidth: 22, paddingHorizontal: 6, height: 20, borderRadius: 8, backgroundColor: accountsPalette.plum, alignItems: 'center', justifyContent: 'center' },
    badgeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 11 },
    logoutRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 10, margin: 10, padding: 8, borderTopWidth: 1, borderColor: border },
    logoutRowCollapsed: { justifyContent: 'center' },
    logoutHovered: { backgroundColor: isDark ? '#3E2930' : '#FFF1F2' },
    iconWrapLogout: { width: 32, alignItems: 'center' },
    logoutLabel: { fontSize: 13, fontWeight: '600', color: logoutColor },
  });
}
