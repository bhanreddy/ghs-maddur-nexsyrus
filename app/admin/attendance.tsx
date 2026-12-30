import { TourTarget } from '@/src/features/app-tour';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, RefreshControl, Modal,
  Pressable, ScrollView, FlatList, Image, TextInput, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { useTheme } from '../../src/hooks/useTheme';
import { useAuth } from '../../src/hooks/useAuth';
import { darkTheme, lightTheme, Radii, Spacing, Typography } from '../../src/theme/themes';
import { ADMIN_THEME } from '../../src/constants/adminTheme';
import AdminHeader from '../../src/components/AdminHeader';
import PremiumButton from '../../src/components/PremiumButton';
import { api, APIError } from '../../src/services/apiClient';
import type { ValidatedUser } from '../../src/types/auth';
import AppDatePicker from '../../src/components/AppDatePicker';
import { formatAttendanceTime, IST, todayInIST } from '../../src/utils/staffAttendanceTime';
import StaffAttendanceCorrectionModal from '../../src/components/admin/StaffAttendanceCorrectionModal';
import StaffDeviceManagementModal from '../../src/components/admin/StaffDeviceManagementModal';
import CampusGeofenceModal from '../../src/components/admin/CampusGeofenceModal';
import StaffAttendanceExceptionsModal from '../../src/components/admin/StaffAttendanceExceptionsModal';

const ACCENT = ADMIN_THEME.colors.primary;
const STATUS_META = {
  present: { label: 'Present', icon: 'checkmark-circle', lightText: '#047857', darkText: '#6EE7B7', lightBg: '#ECFDF5', darkBg: '#12372F' },
  absent: { label: 'Absent', icon: 'close-circle', lightText: '#BE123C', darkText: '#FDA4AF', lightBg: '#FFF1F2', darkBg: '#3B202D' },
  half_day: { label: 'Half-Day', icon: 'time', lightText: '#92400E', darkText: '#FCD34D', lightBg: '#FFFBEB', darkBg: '#392F1D' },
} as const;
const STATUS_KEYS = ['present', 'absent', 'half_day'] as const;
const staffKey = (item: any) => String(item.staff_id);
const SOURCE_LABELS: Record<string, string> = {
  admin_manual: 'Manual entry', admin_correction: 'Admin correction', mobile_v2: 'Verified on mobile',
};

function sameId(a: unknown, b: unknown) {
  return a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();
}
function isOwnStaffRecord(staff: { staff_id?: string; person_id?: string } | null | undefined, user: ValidatedUser | null) {
  if (!staff || !user) return false;
  return sameId(staff.staff_id, user.staffId || user.staff_id) || sameId(staff.person_id, user.personId || user.person_id);
}

function StatusSegment({ status, isDark, onSelect, disabled = false }: {
  status: string; isDark: boolean; onSelect: (s: string) => void; disabled?: boolean;
}) {
  const colors = (isDark ? darkTheme : lightTheme).colors;
  return (
    <View style={[styles.segmentTrack, { backgroundColor: colors.background, borderColor: colors.border }]}>
      {STATUS_KEYS.map((key) => {
        const meta = STATUS_META[key];
        const active = status === key;
        const color = active ? (isDark ? meta.darkText : meta.lightText) : colors.textSecondary;
        return (
          <TouchableOpacity key={key} accessibilityRole="button" accessibilityLabel={`Mark ${meta.label}`}
            accessibilityState={{ selected: active, disabled }} disabled={disabled} activeOpacity={0.65}
            onPress={() => onSelect(key)}
            style={[styles.segmentBtn, active && { backgroundColor: isDark ? meta.darkBg : meta.lightBg, borderColor: color }]}>
            <Ionicons name={meta.icon} size={15} color={color} />
            <Text style={[styles.segmentLabel, { color }]}>{meta.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const StaffCard = memo(function StaffCard({ staff, isDark, compact, onSelectStatus, onOpenCorrection, isSelf = false, disabled = false }: {
  staff: any; isDark: boolean; compact: boolean; isSelf?: boolean; disabled?: boolean;
  onSelectStatus: (staffId: string, status: string) => void; onOpenCorrection: (staff: any) => void;
}) {
  const colors = (isDark ? darkTheme : lightTheme).colors;
  const status = staff.status || 'absent';
  const meta = STATUS_META[status as keyof typeof STATUS_META] || STATUS_META.absent;
  const checkIn = formatAttendanceTime(staff.check_in_time, IST, '24h');
  const checkOut = formatAttendanceTime(staff.check_out_time, IST, '24h');
  const initials = (staff.staff_name || '?').trim().split(/\s+/).slice(0, 2).map((w: string) => w[0]).join('').toUpperCase();
  const selectStatus = useCallback((value: string) => onSelectStatus(staff.staff_id, value), [onSelectStatus, staff.staff_id]);
  const edit = (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Correct attendance for ${staff.staff_name || 'staff'}`}
      disabled={disabled} accessibilityState={{ disabled }} onPress={() => onOpenCorrection(staff)} activeOpacity={0.65}
      style={[styles.editButton, { backgroundColor: colors.background }]}>
      <Ionicons name="create-outline" size={20} color={colors.primary} />
    </TouchableOpacity>
  );
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, compact && styles.cardStacked, disabled && styles.muted]}>
      <View style={styles.cardIdentity}>
        <View style={[styles.avatar, { backgroundColor: isDark ? colors.navPill : colors.background, borderColor: colors.border }]}>
          {staff.photo_url ? <Image source={{ uri: staff.photo_url }} style={styles.avatarImg} resizeMode="cover" />
            : <Text style={[styles.avatarText, { color: colors.primary }]}>{initials}</Text>}
        </View>
        <View style={styles.cardInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.staffName, { color: colors.textStrong }]} numberOfLines={compact ? 2 : 1}>{staff.staff_name || 'Unknown staff'}</Text>
            {isSelf && <View style={[styles.youBadge, { backgroundColor: colors.navPill }]}><Text style={[styles.youText, { color: colors.primary }]}>You</Text></View>}
          </View>
          <Text style={[styles.staffRole, { color: colors.textSecondary }]} numberOfLines={compact ? 2 : 1}>
            {staff.designation || 'Staff'}{staff.verification_source ? ` · ${SOURCE_LABELS[staff.verification_source] || staff.verification_source.replace(/_/g, ' ')}` : ''}
          </Text>
          {!!(checkIn || checkOut) && <Text style={[styles.punchTime, { color: colors.textSecondary }]}>
            {[checkIn && `IN: ${checkIn}`, checkOut && `OUT: ${checkOut}`].filter(Boolean).join('  ·  ')} IST
          </Text>}
        </View>
        {compact && edit}
      </View>
      <View style={[styles.cardControls, compact && styles.cardControlsFull]}>
        <StatusSegment status={status} isDark={isDark} onSelect={selectStatus} disabled={disabled} />
        {!compact && edit}
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.statusEdge, { backgroundColor: isDark ? meta.darkText : meta.lightText }]} />
    </View>
  );
});

function FilterChip({ label, active, isDark, onPress, icon, disabled = false }: {
  label: string; active: boolean; isDark: boolean; onPress: () => void;
  icon: keyof typeof Ionicons.glyphMap; disabled?: boolean;
}) {
  const colors = (isDark ? darkTheme : lightTheme).colors;
  return <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.65}
    accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: false, disabled }}
    style={[styles.filterChip, { backgroundColor: active ? colors.navPill : colors.card, borderColor: active ? colors.primary : colors.border }]}>
    <Ionicons name={icon} size={18} color={colors.primary} />
    <Text style={[styles.filterChipText, { color: colors.text }]} numberOfLines={1}>{label}</Text>
    <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
  </TouchableOpacity>;
}

function FilterMenu({ visible, title, options, selected, isDark, onSelect, onClose }: {
  visible: boolean; title: string; options: { label: string; value: string | null }[];
  selected: string | null; isDark: boolean; onSelect: (v: string | null) => void; onClose: () => void;
}) {
  const colors = (isDark ? darkTheme : lightTheme).colors;
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
    <Pressable style={styles.menuBackdrop} onPress={onClose}>
      <Pressable accessibilityViewIsModal style={[styles.menuCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.menuHeading}>
          <Text accessibilityRole="header" style={[styles.menuTitle, { color: colors.textStrong }]}>{title}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} style={styles.editButton}><Ionicons name="close" size={22} color={colors.textSecondary} /></TouchableOpacity>
        </View>
        <ScrollView style={styles.menuOptions} keyboardShouldPersistTaps="handled">
          {options.map((opt) => <TouchableOpacity key={opt.label} accessibilityRole="button" accessibilityState={{ selected: selected === opt.value }}
            activeOpacity={0.65} style={[styles.menuRow, selected === opt.value && { backgroundColor: colors.navPill }]}
            onPress={() => { onSelect(opt.value); onClose(); }}>
            <Text style={[styles.menuRowText, { color: selected === opt.value ? colors.primary : colors.text }]}>{opt.label}</Text>
            {selected === opt.value && <Ionicons name="checkmark" size={18} color={colors.primary} />}
          </TouchableOpacity>)}
        </ScrollView>
      </Pressable>
    </Pressable>
  </Modal>;
}

export default function AdminAttendanceScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  // Measure the available pane: desktop navigation can consume part of the window.
  const [paneWidth, setPaneWidth] = useState(windowWidth);
  const isCompact = paneWidth < 680 || fontScale > 1.3;
  const isNarrow = paneWidth < 440;
  const colors = (isDark ? darkTheme : lightTheme).colors;

  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [originalStaff, setOriginalStaff] = useState<any[]>([]);
  const bulkSaveRequestKeyRef = React.useRef<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const todayYMD = todayInIST();
  const [selectedDate, setSelectedDate] = useState(todayYMD);
  const [deptFilter, setDeptFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<'dept' | 'status' | null>(null);
  const [correctionStaff, setCorrectionStaff] = useState<any | null>(null);
  const [deviceModalVisible, setDeviceModalVisible] = useState(false);
  const [geofenceModalVisible, setGeofenceModalVisible] = useState(false);
  const [exceptionsModalVisible, setExceptionsModalVisible] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const requestRef = React.useRef(0);

  const fetchAttendance = React.useCallback(async () => {
    const requestId = ++requestRef.current;
    try {
      setLoadError(null);
      const data = await api.get<any[]>('/attendance/staff', { date: selectedDate });
      if (requestId !== requestRef.current) return;
      const list = data || [];
      setStaffList(list);
      setOriginalStaff(list.map((s) => ({ ...s })));
    } catch {
      if (requestId !== requestRef.current) return;
      setLoadError('Attendance could not be loaded. Check your connection and try again.');
    }
    finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [selectedDate]);

  useEffect(() => {
    const request = requestRef;
    void fetchAttendance();
    return () => { request.current++; };
  }, [fetchAttendance]);

  const pendingCount = useMemo(() => {
    const originals = new Map(originalStaff.map((s) => [s.staff_id, s.status || 'absent']));
    return staffList.filter((s) => originals.get(s.staff_id) !== (s.status || 'absent')).length;
  }, [staffList, originalStaff]);
  const confirmDiscard = useCallback((action: () => void) => {
    if (!pendingCount) { action(); return; }
    alertCompat('Discard unsaved changes?', 'Your attendance changes have not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard changes', style: 'destructive', onPress: action },
    ]);
  }, [pendingCount]);
  const changeDate = (date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayYMD || date === selectedDate || isSaving) return;
    confirmDiscard(() => { setLoading(true); setSelectedDate(date); });
  };
  const onRefresh = () => {
    if (isSaving) return;
    confirmDiscard(() => { setRefreshing(true); void fetchAttendance(); });
  };

  const setStaffStatus = useCallback((staffId: string, status: string) => {
    bulkSaveRequestKeyRef.current = null;
    setStaffList((prev) =>
      prev.map((s) => (s.staff_id === staffId ? { ...s, status } : s))
    );
  }, []);

  const handleMarkAll = () => {
    bulkSaveRequestKeyRef.current = null;
    const ids = new Set(filteredStaff.map((s) => s.staff_id));
    if (ids.size === 0) return;
    setStaffList((prev) =>
      prev.map((s) => (ids.has(s.staff_id) ? { ...s, status: 'present' } : s))
    );
  };

  const handleReset = useCallback(() => {
    bulkSaveRequestKeyRef.current = null;
    setStaffList(originalStaff.map((s) => ({ ...s })));
  }, [originalStaff]);

  const openCorrection = useCallback((staff: any) => {
    confirmDiscard(() => {
      handleReset();
      setCorrectionStaff(originalStaff.find((record) => record.staff_id === staff.staff_id) || staff);
    });
  }, [confirmDiscard, handleReset, originalStaff]);

  const submitAttendance = async () => {
    if (isSaving) return;
    try {
      setIsSaving(true);
      const originals = new Map(originalStaff.map((s) => [s.staff_id, s.status || 'absent']));
      const records = staffList
        .map((s) => ({ staff_id: s.staff_id, status: s.status || 'absent' }))
        .filter((row) => originals.get(row.staff_id) !== row.status);
      if (records.length === 0) {
        alertCompat('No Changes', 'There are no staff attendance changes to save.');
        return;
      }
      const idempotencyKey = bulkSaveRequestKeyRef.current || Crypto.randomUUID();
      bulkSaveRequestKeyRef.current = idempotencyKey;
      await api.post('/attendance/staff', {
        date: selectedDate,
        attendance: records,
        reason: 'Attendance sheet saved from the administrator portal',
        idempotency_key: idempotencyKey,
      }, { silent: true });
      setOriginalStaff(staffList.map((s) => ({ ...s })));
      bulkSaveRequestKeyRef.current = null;
      // A manual correction may replace a verified status while retaining its
      // punch times. Reload the shared summary and source after confirmation.
      await fetchAttendance();
      alertCompat('✓ Saved', 'Attendance marked successfully.');
    } catch (err) {
      const message = err instanceof APIError && err.message
        ? err.message
        : 'Failed to save attendance.';
      alertCompat('Error', message);
    } finally {
      setIsSaving(false);
    }
  };

  const stats = useMemo(() => {
    let present = 0, absent = 0, half = 0;
    staffList.forEach((s) => {
      if (s.status === 'present') present++;
      else if (s.status === 'absent') absent++;
      else if (s.status === 'half_day') half++;
      else absent++;
    });
    return { present, absent, half, total: staffList.length };
  }, [staffList]);

  const presentPct = stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : 0;

  const deptOptions = useMemo(() => {
    const set = new Set<string>();
    staffList.forEach((s) => { if (s.designation) set.add(s.designation); });
    return [
      { label: 'All roles', value: null as string | null },
      ...Array.from(set).sort().map((d) => ({ label: d, value: d })),
    ];
  }, [staffList]);

  const statusOptions: { label: string; value: string | null }[] = [
    { label: 'All Statuses', value: null },
    { label: 'Present', value: 'present' },
    { label: 'Absent', value: 'absent' },
    { label: 'Half-Day', value: 'half_day' },
  ];

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staffList.filter((s) => {
      const st = s.status || 'absent';
      if (deptFilter && s.designation !== deptFilter) return false;
      if (statusFilter && st !== statusFilter) return false;
      if (q) {
        const name = (s.staff_name || '').toLowerCase();
        const role = (s.designation || '').toLowerCase();
        if (!name.includes(q) && !role.includes(q)) return false;
      }
      return true;
    });
  }, [staffList, deptFilter, statusFilter, searchQuery]);

  const hasActiveFilters = !!(deptFilter || statusFilter || searchQuery.trim());

  const clearFilters = () => {
    setDeptFilter(null);
    setStatusFilter(null);
    setSearchQuery('');
  };

  const toggleStatusFilter = (key: string) => {
    setStatusFilter((prev) => (prev === key ? null : key));
  };

  const isToday = selectedDate === todayYMD;
  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedDate]);
  const todayStr = selectedDateObj.toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });

  const renderStaff = useCallback(({ item }: { item: any }) => (
    <StaffCard staff={item} isDark={isDark} compact={isCompact}
      isSelf={isOwnStaffRecord(item, user)} disabled={isSaving || refreshing || !!loadError}
      onSelectStatus={setStaffStatus} onOpenCorrection={openCorrection} />
  ), [isDark, isCompact, user, isSaving, refreshing, loadError, setStaffStatus, openCorrection]);
  const blocked = isSaving || refreshing || loading || !!loadError;

  return (
    <TourTarget id="screen.admin-attendance.workspace" native>
      <View style={[styles.container, { backgroundColor: colors.background }]}
        onLayout={(event) => setPaneWidth(event.nativeEvent.layout.width)}>
        <TourTarget id="screen.admin-attendance.overview">
          <AdminHeader title={isNarrow ? 'Attendance' : 'Staff Attendance'} showBackButton showMenuButton={false}
            showNotification={!isCompact} showProfileButton={!isCompact}
            rightAction={{ icon: 'analytics-outline', accessibilityLabel: 'Attendance insights', onPress: () => router.push('/admin/attendance-risk' as any) }} />
        </TourTarget>
        <View style={[styles.body, isNarrow && styles.bodyNarrow]}>
          <FlatList data={loading || loadError ? [] : filteredStaff} keyExtractor={staffKey} renderItem={renderStaff}
            style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator initialNumToRender={10} maxToRenderPerBatch={10} windowSize={7}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!isSaving} tintColor={colors.primary} colors={[colors.primary]} />}
            ListHeaderComponent={<View>
              <View style={[styles.pageHeading, isCompact && styles.pageHeadingStacked]}>
                <View style={styles.headingCopy}>
                  <Text accessibilityRole="header" style={[styles.pageTitle, { color: colors.textStrong }]}>{isNarrow ? 'Staff register' : 'Daily register'}</Text>
                  {!isCompact && <Text style={[styles.pageSubtitle, { color: colors.textSecondary }]}>Choose a status for each person, then save your changes.</Text>}
                </View>
                <View style={[styles.adminActions, isCompact && styles.adminActionsFull]}>
                  {([
                    ['Devices', 'phone-portrait-outline', () => setDeviceModalVisible(true)],
                    ['Geofence', 'navigate-outline', () => setGeofenceModalVisible(true)],
                    ['Exceptions', 'shield-checkmark-outline', () => setExceptionsModalVisible(true)],
                  ] as const).map(([label, icon, action]) => <TouchableOpacity key={label} onPress={action} disabled={blocked}
                    accessibilityRole="button" accessibilityLabel={label} activeOpacity={0.65}
                    style={[styles.adminAction, { backgroundColor: colors.card, borderColor: colors.border }, blocked && styles.muted]}>
                    <Ionicons name={icon} size={18} color={colors.primary} />
                    <Text style={[styles.adminActionText, { color: colors.text }]}>{label}</Text>
                  </TouchableOpacity>)}
                </View>
              </View>

              <View style={[styles.summaryStrip, { backgroundColor: colors.card, borderColor: colors.border }, isCompact && styles.summaryStacked]}>
                <View style={[styles.summaryCopy, isCompact && styles.summaryCopyStacked]}>
                  <Text style={[styles.dateTitle, { color: colors.textStrong }]}>{isToday ? 'Today · ' : ''}{todayStr}</Text>
                  <View style={styles.pctRow}>
                    <Text style={[styles.pctText, { color: isDark ? STATUS_META.present.darkText : STATUS_META.present.lightText }, isCompact && styles.pctTextCompact]}>{presentPct}%</Text>
                    <Text style={[styles.pctSub, { color: colors.textSecondary }]}>{stats.present} of {stats.total} staff present</Text>
                  </View>
                  {!isCompact && <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
                    <View style={[styles.progressFill, { width: `${presentPct}%`, backgroundColor: colors.success }]} />
                  </View>}
                </View>
                <View style={styles.statRow}>
                  {STATUS_KEYS.map((key) => {
                    const meta = STATUS_META[key];
                    const active = statusFilter === key;
                    const color = isDark ? meta.darkText : meta.lightText;
                    const value = key === 'half_day' ? stats.half : stats[key];
                    return <TouchableOpacity key={key} accessibilityRole="button" accessibilityLabel={`Filter ${meta.label}`}
                      accessibilityState={{ selected: active }} activeOpacity={0.65} onPress={() => toggleStatusFilter(key)}
                      style={[styles.statCard, { backgroundColor: isDark ? meta.darkBg : meta.lightBg, borderColor: active ? color : 'transparent' }, isCompact && styles.statCardCompact]}>
                      <View style={styles.statValueRow}><Ionicons name={meta.icon} size={18} color={color} /><Text style={[styles.statValue, { color }]}>{value}</Text></View>
                      <Text style={[styles.statLabel, { color }]}>{meta.label}</Text>
                    </TouchableOpacity>;
                  })}
                </View>
              </View>

              <View style={[styles.filterPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.toolbar}>
                  <View style={[styles.searchWrap, { backgroundColor: colors.background, borderColor: colors.border }, isCompact && styles.searchFull]}>
                    <Ionicons name="search-outline" size={20} color={colors.textSecondary} />
                    <TextInput value={searchQuery} onChangeText={setSearchQuery} placeholder="Search by name or role"
                      accessibilityLabel="Search staff by name or role" placeholderTextColor={colors.textSecondary}
                      style={[styles.searchInput, { color: colors.textStrong }]} returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
                    {!!searchQuery && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearchQuery('')} style={styles.clearSearch}>
                      <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                    </TouchableOpacity>}
                  </View>
                  <View style={[styles.filterRow, isCompact && styles.filterRowFull]}>
                    <FilterChip label={deptFilter || 'All roles'} active={!!deptFilter} isDark={isDark} icon="people-outline" onPress={() => setOpenMenu('dept')} />
                    <FilterChip label={statusFilter ? (STATUS_META[statusFilter as keyof typeof STATUS_META]?.label || 'All statuses') : 'All statuses'}
                      active={!!statusFilter} isDark={isDark} icon="funnel-outline" onPress={() => setOpenMenu('status')} />
                  </View>
                  <View style={[styles.dateControls, isCompact && styles.dateControlsFull]}>
                    <AppDatePicker value={selectedDate} onChange={changeDate} maximumDate={todayYMD} disabled={isSaving || refreshing}
                      variant="compact" isDark={isDark} accentColor={colors.primary} textColor={colors.textStrong} borderColor={colors.border}
                      containerStyle={styles.datePickerContainer} wrapperStyle={styles.datePickerWrapper} />
                    {!isToday && <TouchableOpacity onPress={() => changeDate(todayYMD)} disabled={isSaving || refreshing} accessibilityRole="button" style={styles.todayButton}>
                      <Text style={[styles.linkText, { color: colors.primary }]}>Today</Text>
                    </TouchableOpacity>}
                  </View>
                  {hasActiveFilters && <TouchableOpacity onPress={clearFilters} accessibilityRole="button" style={styles.clearFilters}>
                    <Ionicons name="close" size={16} color={colors.primary} /><Text style={[styles.linkText, { color: colors.primary }]}>Clear filters</Text>
                  </TouchableOpacity>}
                </View>
              </View>

              <View style={styles.listHeading}>
                <View style={styles.listHeadingCopy}>
                  <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textStrong }]}>Staff register</Text>
                  <Text style={[styles.resultCount, { color: colors.textSecondary }]}>{filteredStaff.length} of {staffList.length} staff</Text>
                </View>
                <TouchableOpacity onPress={handleMarkAll} disabled={blocked || filteredStaff.length === 0}
                  accessibilityRole="button" accessibilityLabel="Mark all visible staff present" activeOpacity={0.65}
                  style={[styles.bulkButton, { borderColor: colors.border }, (blocked || filteredStaff.length === 0) && styles.muted]}>
                  <Ionicons name="checkmark-done-outline" size={18} color={colors.primary} />
                  <Text style={[styles.linkText, { color: colors.primary }]}>Mark visible present</Text>
                </TouchableOpacity>
              </View>
            </View>}
            ListEmptyComponent={loading ? <View accessibilityLabel="Loading attendance" style={styles.loadingRows}>
              {[0, 1, 2, 3].map((row) => <View key={row} style={[styles.skeletonRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.skeletonAvatar, { backgroundColor: colors.border }]} />
                <View style={styles.skeletonCopy}><View style={[styles.skeletonLine, { backgroundColor: colors.border }]} /><View style={[styles.skeletonLineShort, { backgroundColor: colors.border }]} /></View>
              </View>)}
            </View> : <View style={styles.emptyBox}>
              <View style={[styles.emptyIcon, { backgroundColor: colors.navPill }]}><Ionicons name={loadError ? 'cloud-offline-outline' : staffList.length ? 'search-outline' : 'people-outline'} size={32} color={colors.primary} /></View>
              <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.textStrong }]}>{loadError ? 'Unable to load attendance' : staffList.length ? 'No matching staff' : 'No staff to display'}</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>{loadError || (staffList.length ? 'Try another name or role, or clear your filters.' : 'Staff attendance will appear here once staff are available.')}</Text>
              <TouchableOpacity accessibilityRole="button" activeOpacity={0.65} onPress={hasActiveFilters && !loadError ? clearFilters : onRefresh} style={[styles.emptyAction, { backgroundColor: colors.navPill }]}>
                <Text style={[styles.linkText, { color: colors.primary }]}>{hasActiveFilters && !loadError ? 'Clear filters' : 'Try again'}</Text>
              </TouchableOpacity>
            </View>} />

          {!!staffList.length && !loading && <View style={[styles.saveBar, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.sm) }, isCompact && styles.saveBarStacked]}>
            <View style={styles.saveMeta} accessibilityLiveRegion="polite">
              <Ionicons name={pendingCount ? 'ellipse' : 'checkmark-circle-outline'} size={pendingCount ? 9 : 19} color={pendingCount ? colors.primary : colors.textSecondary} />
              <View style={styles.saveMetaCopy}>
                <Text style={[styles.saveTitle, { color: colors.textStrong }]}>{isSaving ? 'Saving attendance…' : pendingCount ? `${pendingCount} unsaved ${pendingCount === 1 ? 'change' : 'changes'}` : 'No unsaved changes'}</Text>
                {!isCompact && <Text style={[styles.pageSubtitle, { color: colors.textSecondary }]}>{pendingCount ? 'Review your updates, then save.' : 'Your register is up to date.'}</Text>}
              </View>
            </View>
            <View style={[styles.saveActions, isCompact && styles.saveActionsFull, fontScale > 1.3 && styles.saveActionsStacked]}>
              <TouchableOpacity onPress={() => confirmDiscard(handleReset)} disabled={blocked || !pendingCount} activeOpacity={0.65}
                accessibilityRole="button" accessibilityLabel="Reset attendance to last loaded values" accessibilityState={{ disabled: blocked || !pendingCount }}
                style={[styles.resetButton, { borderColor: colors.border }, (blocked || !pendingCount) && styles.muted]}>
                <Text style={[styles.linkText, { color: colors.textSecondary }]}>Reset</Text>
              </TouchableOpacity>
              <PremiumButton title="Save Attendance" onPress={submitAttendance} disabled={blocked || !pendingCount} loading={isSaving}
                colors={[ACCENT, ACCENT]} height={Math.max(48, 40 * fontScale)} style={styles.saveButton}
                icon={<Ionicons name="checkmark" size={18} color={ADMIN_THEME.colors.text.inverse} />} />
            </View>
          </View>}
        </View>
        <FilterMenu visible={openMenu === 'dept'} title="Filter by role" options={deptOptions} selected={deptFilter} isDark={isDark} onSelect={setDeptFilter} onClose={() => setOpenMenu(null)} />
        <FilterMenu visible={openMenu === 'status'} title="Filter by status" options={statusOptions} selected={statusFilter} isDark={isDark} onSelect={setStatusFilter} onClose={() => setOpenMenu(null)} />
        <StaffAttendanceCorrectionModal visible={!!correctionStaff} staff={correctionStaff} date={selectedDate} isDark={isDark} onClose={() => setCorrectionStaff(null)} onSuccess={() => fetchAttendance()} />
        <StaffDeviceManagementModal visible={deviceModalVisible} isDark={isDark} onClose={() => setDeviceModalVisible(false)} />
        <CampusGeofenceModal visible={geofenceModalVisible} isDark={isDark} onClose={() => setGeofenceModalVisible(false)} />
        <StaffAttendanceExceptionsModal visible={exceptionsModalVisible} isDark={isDark} onClose={() => setExceptionsModalVisible(false)} />
      </View>
    </TourTarget>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0, minHeight: 0 },
  body: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1248, alignSelf: 'center', paddingHorizontal: Spacing.lg },
  bodyNarrow: { paddingHorizontal: Spacing.md },
  list: { flex: 1, minHeight: 0 },
  listContent: { flexGrow: 1, paddingTop: Spacing.md, paddingBottom: Spacing.md },
  pageHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.md, marginBottom: Spacing.md },
  pageHeadingStacked: { alignItems: 'stretch', flexDirection: 'column' },
  headingCopy: { minWidth: 0, flexShrink: 1 },
  pageTitle: { ...Typography.subheading, fontSize: 24, fontWeight: '700', marginBottom: Spacing.xxs },
  pageSubtitle: { ...Typography.caption },
  adminActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  adminActionsFull: { width: '100%' },
  adminAction: { flexGrow: 1, minHeight: 44, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: Radii.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xxs },
  adminActionText: { ...Typography.caption, fontWeight: '600' },
  summaryStrip: { borderWidth: 1, borderRadius: Radii.xl, padding: Spacing.sm, flexDirection: 'row', alignItems: 'center', gap: Spacing.lg, marginBottom: Spacing.md },
  summaryStacked: { flexDirection: 'column', alignItems: 'stretch', gap: Spacing.md },
  summaryCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  summaryCopyStacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  dateTitle: { ...Typography.title, marginBottom: Spacing.xxs },
  pctRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: Spacing.xs },
  pctText: { ...Typography.stat },
  pctTextCompact: { ...Typography.subheading, fontWeight: '700' },
  pctSub: { ...Typography.caption },
  progressTrack: { height: 4, borderRadius: Radii.pill, marginTop: Spacing.xs, overflow: 'hidden', maxWidth: 320 },
  progressFill: { height: '100%', borderRadius: Radii.pill },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, flexGrow: 1 },
  statCard: { flex: 1, minWidth: 72, borderRadius: Radii.md, borderWidth: 1, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm, alignItems: 'center', justifyContent: 'center', gap: Spacing.xxs },
  statCardCompact: { paddingVertical: Spacing.xs },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  statValue: { ...Typography.subheading, fontWeight: '700' },
  statLabel: { ...Typography.caption, fontWeight: '600', textAlign: 'center' },
  filterPanel: { borderWidth: 1, borderRadius: Radii.lg, padding: Spacing.sm, marginBottom: Spacing.md, gap: Spacing.xs },
  toolbar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.xs },
  searchWrap: { flexGrow: 1, flexBasis: 240, minWidth: 0, minHeight: 48, borderRadius: Radii.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.sm, paddingRight: Spacing.xxs, gap: Spacing.xs },
  searchFull: { flexBasis: '100%' },
  searchInput: { flex: 1, minWidth: 0, ...Typography.body, paddingVertical: Spacing.sm, paddingHorizontal: 0 },
  clearSearch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dateControls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, width: 200, flexGrow: 1, maxWidth: 240 },
  dateControlsFull: { width: '100%', maxWidth: '100%' },
  datePickerContainer: { flex: 1, minWidth: 0 },
  datePickerWrapper: { minHeight: 48, borderRadius: Radii.md },
  todayButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.xs },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, flexGrow: 1, flexBasis: 300, maxWidth: 360 },
  filterRowFull: { flexBasis: '100%', maxWidth: '100%' },
  filterChip: { flexDirection: 'row', alignItems: 'center', minHeight: 48, flexGrow: 1, flexBasis: 100, minWidth: 0, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: Radii.md, borderWidth: 1, gap: Spacing.xs },
  filterChipText: { ...Typography.caption, fontWeight: '600', flex: 1 },
  clearFilters: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: Spacing.xs, gap: Spacing.xxs },
  linkText: { ...Typography.caption, fontWeight: '600', flexShrink: 1 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.xs },
  listHeadingCopy: { gap: Spacing.xxs },
  sectionTitle: { ...Typography.title },
  resultCount: { ...Typography.caption },
  bulkButton: { borderWidth: 1, borderRadius: Radii.md, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 44, paddingHorizontal: Spacing.sm },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: 1, borderRadius: Radii.lg, padding: Spacing.md, marginBottom: Spacing.xs, overflow: 'hidden' },
  cardStacked: { flexDirection: 'column', alignItems: 'stretch', gap: Spacing.sm },
  cardIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  avatar: { width: 44, height: 44, borderRadius: Radii.pill, borderWidth: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { ...Typography.title },
  cardInfo: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  staffName: { ...Typography.title, flexShrink: 1 },
  staffRole: { ...Typography.caption },
  punchTime: { ...Typography.caption },
  youBadge: { borderRadius: Radii.sm, paddingHorizontal: Spacing.xs, paddingVertical: 2 },
  youText: { ...Typography.caption, fontWeight: '600' },
  cardControls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, width: 370, maxWidth: '100%' },
  cardControlsFull: { width: '100%' },
  editButton: { minWidth: 44, minHeight: 44, borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center' },
  statusEdge: { position: 'absolute', left: 0, top: Spacing.md, bottom: Spacing.md, width: 3, borderRadius: Radii.pill },
  segmentTrack: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, padding: 3, gap: 3, borderRadius: Radii.md },
  segmentBtn: { flex: 1, minWidth: 72, minHeight: 44, borderWidth: 1, borderColor: 'transparent', borderRadius: Radii.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: Spacing.xxs, paddingVertical: Spacing.xs },
  segmentLabel: { ...Typography.caption, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  muted: { opacity: 0.45 },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: Spacing.md },
  menuCard: { width: '100%', maxWidth: 400, maxHeight: '80%', borderRadius: Radii.xl, borderWidth: 1, padding: Spacing.sm },
  menuHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.xs, paddingLeft: Spacing.xs },
  menuTitle: { ...Typography.title, flexShrink: 1 },
  menuOptions: { flexGrow: 0 },
  menuRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm, borderRadius: Radii.md, gap: Spacing.xs },
  menuRowText: { ...Typography.body, flexShrink: 1 },
  emptyBox: { alignItems: 'center', paddingVertical: Spacing.xl, paddingHorizontal: Spacing.md, gap: Spacing.sm },
  emptyIcon: { width: 64, height: 64, borderRadius: Radii.xl, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...Typography.title, textAlign: 'center' },
  emptySub: { ...Typography.body, textAlign: 'center', maxWidth: 400 },
  emptyAction: { minHeight: 44, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radii.md, justifyContent: 'center' },
  loadingRows: { gap: Spacing.xs },
  skeletonRow: { minHeight: 90, borderWidth: 1, borderRadius: Radii.lg, padding: Spacing.md, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  skeletonAvatar: { width: 44, height: 44, borderRadius: Radii.pill },
  skeletonCopy: { flex: 1, gap: Spacing.xs },
  skeletonLine: { width: '60%', maxWidth: 220, height: 14, borderRadius: Radii.sm },
  skeletonLineShort: { width: '40%', maxWidth: 140, height: 12, borderRadius: Radii.sm },
  saveBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', borderWidth: 1, borderBottomWidth: 0, borderTopLeftRadius: Radii.lg, borderTopRightRadius: Radii.lg, paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, gap: Spacing.sm },
  saveBarStacked: { flexDirection: 'column', alignItems: 'stretch' },
  saveMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flex: 1, minWidth: 0 },
  saveMetaCopy: { flex: 1, gap: Spacing.xxs },
  saveTitle: { ...Typography.caption, fontWeight: '600' },
  saveActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, width: 320, maxWidth: '100%' },
  saveActionsFull: { width: '100%' },
  saveActionsStacked: { flexDirection: 'column', alignItems: 'stretch' },
  resetButton: { minHeight: 48, minWidth: 64, borderWidth: 1, borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.sm },
  saveButton: { flex: 1, width: undefined, shadowOpacity: 0, elevation: 0 },
});
