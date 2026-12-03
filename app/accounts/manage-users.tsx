import { TourScrollView, TourTarget } from '@/src/features/app-tour';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppTextInput from '@/src/components/AppTextInput';
import { styles as ds } from '@/src/theme/styles';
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
  TouchableOpacity,
  View,
  useWindowDimensions,
  type ScrollViewProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import AdminHeader from '../../src/components/AdminHeader';
import HardDeleteStudentModal from '../../src/components/accounts/HardDeleteStudentModal';
import {
  ManageUsersHoverStyles,
  USER_CARD_SWEEP_CYCLE,
  UserControlSweepVariant,
  userSweep,
} from '../../src/components/accounts/users/ManageUsersHoverStyles';
import { UserDirectoryCard } from '../../src/components/accounts/users/UserDirectoryCard';
import { UsersSkeleton } from '../../src/components/accounts/users/UsersSkeleton';
import { SCHOOL_CONFIG } from '../../src/constants/schoolConfig';
import { useAccountsWebChrome } from '../../src/contexts/AccountsWebChromeContext';
import { useAuth } from '../../src/hooks/useAuth';
import { useTheme } from '../../src/hooks/useTheme';
import { APIError } from '../../src/services/apiClient';
import { ClassInfo, ClassService, Section } from '../../src/services/classService';
import { StaffService } from '../../src/services/staffService';
import { StudentService } from '../../src/services/studentService';
import { accountsPalette } from '../../src/styles/clayTokens';
import { Elevation } from '../../src/theme/themes';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { personListDisplayName } from '../../src/utils/displayHelpers';
import * as Haptics from '../../src/utils/haptics';
import {
  DirectorySort,
  DirectoryTab,
  extractEnrollmentMeta,
  formatDirectoryCount,
  sortDirectoryUsers,
} from '../../src/utils/manageUsersPresentation';

const SEARCH_DEBOUNCE_MS = 400;
const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;
const renderUsersScroll = (props: ScrollViewProps) => <TourScrollView {...props} />;

type FilterOption = { id: string; name: string };

const CLASS_CHIP_SWEEPS: readonly UserControlSweepVariant[] = ['chip-0', 'chip-1', 'chip-2'];

const SORT_CYCLE_STUDENT: readonly { key: DirectorySort; label: string }[] = [
  { key: 'name_asc', label: 'Name A–Z' },
  { key: 'code_asc', label: 'Adm No.' },
  { key: 'class_asc', label: 'Class' },
];

const SORT_CYCLE_STAFF: readonly { key: DirectorySort; label: string }[] = [
  { key: 'name_asc', label: 'Name A–Z' },
  { key: 'code_asc', label: 'Staff Code' },
];

function FilterDropdown({
  label,
  value,
  options,
  allLabel,
  onChange,
  isDark,
  sweepVariant,
}: {
  label: string;
  value: string | null;
  options: FilterOption[];
  allLabel: string;
  onChange: (id: string | null) => void;
  isDark: boolean;
  sweepVariant: UserControlSweepVariant;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? options.find((o) => o.id === value) : null;
  const display = selected?.name ?? allLabel;

  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const selectedBg = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  return (
    <View style={ddStyles.wrap}>
      <Text style={[ddStyles.label, { color: muted }]}>{label}</Text>
      <Pressable
        {...userSweep(sweepVariant)}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        style={({ pressed }) => [
          ddStyles.trigger,
          { backgroundColor: value ? selectedBg : canvas, borderColor: value ? accent : border },
          webCursor,
          pressed && { opacity: 0.78 },
        ]}
      >
        <Text
          style={[ddStyles.triggerText, { color: value ? accent : textStrong }]}
          numberOfLines={1}
        >
          {display}
        </Text>
        <Ionicons name="chevron-down" size={16} color={value ? accent : muted} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={ddStyles.overlay} onPress={() => setOpen(false)}>
          <Pressable
            style={[ddStyles.sheet, { backgroundColor: surface, borderColor: border }]}
            onPress={() => {}}
          >
            <LinearGradient
              colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={ddStyles.sheetHeader}
            >
              <Text style={ddStyles.sheetTitle}>{label}</Text>
              <Pressable
                {...userSweep('btn-gold')}
                onPress={() => setOpen(false)}
                hitSlop={8}
                accessibilityLabel="Close"
                style={[ddStyles.closeBtn, webCursor]}
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </Pressable>
            </LinearGradient>
            <ScrollView style={ddStyles.optionList} keyboardShouldPersistTaps="handled">
              <Pressable
                {...userSweep('card-purple')}
                style={[
                  ddStyles.option,
                  { borderBottomColor: border },
                  !value && { backgroundColor: selectedBg },
                  webCursor,
                ]}
                onPress={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                <Text
                  style={[
                    ddStyles.optionText,
                    { color: !value ? accent : textStrong },
                    !value && { fontWeight: '800' },
                  ]}
                >
                  {allLabel}
                </Text>
                {!value ? <Ionicons name="checkmark" size={18} color={accent} /> : null}
              </Pressable>
              {options.map((opt, idx) => {
                const active = value === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    {...userSweep(USER_CARD_SWEEP_CYCLE[(idx + 1) % USER_CARD_SWEEP_CYCLE.length])}
                    style={[
                      ddStyles.option,
                      { borderBottomColor: border },
                      active && { backgroundColor: selectedBg },
                      webCursor,
                    ]}
                    onPress={() => {
                      onChange(opt.id);
                      setOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        ddStyles.optionText,
                        { color: active ? accent : textStrong },
                        active && { fontWeight: '800' },
                      ]}
                    >
                      {opt.name}
                    </Text>
                    {active ? <Ionicons name="checkmark" size={18} color={accent} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const ddStyles = StyleSheet.create({
  wrap: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingLeft: 2,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  triggerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 24, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '72%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 20px 50px rgba(15,10,24,0.28)' } as object,
      default: Elevation.level3,
    }),
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 2,
    borderBottomColor: SCHOOL_CONFIG.theme.accent,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionList: {
    maxHeight: 340,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: {
    fontSize: 14,
    fontWeight: '600',
  },
});

export default function ManageUsersScreen() {
  const { isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { shellActive, sidebarCollapsed, openMobileNav } = useAccountsWebChrome();
  const sidebarWidth = sidebarCollapsed ? 76 : 256;
  const contentWidth = shellActive ? windowWidth - sidebarWidth : windowWidth;
  const isNarrow = contentWidth < 680;
  const wide = contentWidth >= 760;

  const styles = useMemo(() => getStyles(isDark, isNarrow), [isDark, isNarrow]);
  const router = useRouter();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<DirectoryTab>('student');
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<DirectorySort>('name_asc');
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    subtitle: string;
  } | null>(null);

  const requestSeq = useRef(0);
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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cls, sec] = await Promise.all([
          ClassService.getClasses(),
          ClassService.getSections(),
        ]);
        if (!cancelled) {
          setClasses(cls);
          setSections(sec);
        }
      } catch {
        if (!cancelled) {
          setClasses([]);
          setSections([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadUsers = useCallback(
    async (
      tab: DirectoryTab,
      search: string,
      {
        isSearch,
        isRefresh,
        classId,
        sectionId,
      }: {
        isSearch?: boolean;
        isRefresh?: boolean;
        classId?: string | null;
        sectionId?: string | null;
      } = {},
    ) => {
      if (!user?.userId) {
        setLoading(false);
        setSearching(false);
        setRefreshing(false);
        return;
      }
      const seq = ++requestSeq.current;
      if (isSearch) setSearching(true);
      else if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const trimmed = search.trim();
        let list: Record<string, unknown>[] = [];
        if (tab === 'student') {
          const resolvedClassId = classId !== undefined ? classId : selectedClassId;
          const resolvedSectionId = sectionId !== undefined ? sectionId : selectedSectionId;
          list = (await StudentService.getAllPages({
            search: trimmed || undefined,
            lifecycle: 'active',
            class_id: resolvedClassId || undefined,
            section_id: resolvedSectionId || undefined,
          })) as unknown as Record<string, unknown>[];
        } else {
          list = (await StaffService.getAllPages({
            search: trimmed || undefined,
          })) as unknown as Record<string, unknown>[];
        }
        if (seq !== requestSeq.current) return;
        setUsers(list);
      } catch {
        if (seq !== requestSeq.current) return;
        setUsers([]);
        alertCompat('Error', 'Failed to load users');
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setSearching(false);
          setRefreshing(false);
        }
      }
    },
    [user?.userId, selectedClassId, selectedSectionId],
  );

  useEffect(() => {
    setSearchQuery('');
    setSelectedClassId(null);
    setSelectedSectionId(null);
    setSortBy('name_asc');
    loadUsers(activeTab, '', { classId: null, sectionId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run on tab/user
  }, [activeTab, user?.userId]);

  const filtersMountedRef = useRef(false);
  useEffect(() => {
    if (!filtersMountedRef.current) {
      filtersMountedRef.current = true;
      return;
    }
    if (activeTab !== 'student') return;
    loadUsers('student', searchQuery, {
      classId: selectedClassId,
      sectionId: selectedSectionId,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on filter ids only
  }, [selectedClassId, selectedSectionId]);

  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      loadUsers(activeTab, searchQuery, { isSearch: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const hasActiveFilters = Boolean(selectedClassId || selectedSectionId || searchQuery.trim());
  const selectedClassName = classes.find((c) => c.id === selectedClassId)?.name;
  const selectedSectionName = sections.find((s) => s.id === selectedSectionId)?.name;

  const sortedUsers = useMemo(
    () => sortDirectoryUsers(users, activeTab, sortBy),
    [users, activeTab, sortBy],
  );

  const sortOptions = activeTab === 'student' ? SORT_CYCLE_STUDENT : SORT_CYCLE_STAFF;
  const currentSortLabel = useMemo(
    () => sortOptions.find((opt) => opt.key === sortBy)?.label || 'Name A–Z',
    [sortBy, sortOptions],
  );

  const cycleSort = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const idx = sortOptions.findIndex((opt) => opt.key === sortBy);
    const next = sortOptions[(idx + 1) % sortOptions.length];
    setSortBy(next.key);
  }, [sortBy, sortOptions]);

  const clearFilters = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSearchQuery('');
    setSelectedClassId(null);
    setSelectedSectionId(null);
  }, []);

  const handleRefresh = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    loadUsers(activeTab, searchQuery, { isRefresh: true });
  }, [activeTab, loadUsers, searchQuery]);

  const handleEdit = useCallback(
    (target: Record<string, unknown>) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const id = String(target.id || '');
      if (activeTab === 'student') {
        router.push({
          pathname: '/accounts/addStudent',
          params: { id },
        });
      } else {
        router.push({
          pathname: '/accounts/addStaff',
          params: { id },
        });
      }
    },
    [activeTab, router],
  );

  const handleOpenLedger = useCallback(
    (target: Record<string, unknown>) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const studentId = String(target.id || '');
      const name = personListDisplayName(target);
      router.push({
        pathname: '/accounts/fees/details' as any,
        params: { studentId, name },
      });
    },
    [router],
  );

  const handleDelete = useCallback(
    (targetUser: Record<string, unknown>) => {
      const nm = personListDisplayName(targetUser);

      if (activeTab === 'student') {
        const meta = extractEnrollmentMeta(targetUser.current_enrollment);
        setDeleteTarget({
          id: String(targetUser.id || ''),
          name: nm,
          subtitle: `Class: ${meta.classLabel} - ${meta.section} • Roll: ${meta.roll}`,
        });
        return;
      }

      alertCompat('Confirm Delete', `Are you sure you want to delete ${nm}?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await StaffService.delete(String(targetUser.id || ''));
              loadUsers(activeTab, searchQuery);
              alertCompat('Success', 'User deleted.');
            } catch (e) {
              const message = e instanceof APIError ? e.message : 'Failed to delete user';
              alertCompat('Error', message);
            }
          },
        },
      ]);
    },
    [activeTab, loadUsers, searchQuery],
  );

  const handleAdd = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeTab === 'student') router.push('/accounts/addStudent');
    else router.push('/accounts/addStaff');
  }, [activeTab, router]);

  const resultLabel = useMemo(
    () => formatDirectoryCount(sortedUsers.length, activeTab),
    [sortedUsers.length, activeTab],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: Record<string, unknown>; index: number }) => (
      <UserDirectoryCard
        item={item}
        index={index}
        activeTab={activeTab}
        isDark={isDark}
        wide={wide}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onOpenLedger={activeTab === 'student' ? handleOpenLedger : undefined}
      />
    ),
    [activeTab, handleDelete, handleEdit, handleOpenLedger, isDark, wide],
  );

  const emptyCopy = hasActiveFilters
    ? {
        title: 'No matches found',
        subtitle: 'Try a different search or clear the class / section filters.',
      }
    : {
        title: activeTab === 'student' ? 'No students yet' : 'No staff yet',
        subtitle:
          activeTab === 'student'
            ? 'Add your first student to start building the directory.'
            : 'Add a staff member to get started.',
      };

  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;

  const listHeader = (
    <View style={styles.headerStack}>
      {/* Hero Banner with School Colours */}
      <LinearGradient
        colors={SCHOOL_CONFIG.theme.ribbonGradient}
        locations={SCHOOL_CONFIG.theme.ribbonGradientLocations}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.heroBanner, wide && styles.heroBannerWide]}
      >
        <View style={styles.heroIntro}>
          <View style={styles.heroOrb}>
            <Ionicons name="people-outline" size={20} color={accountsPalette.gold} />
          </View>
          <View style={styles.heroCopy}>
            <View style={styles.heroTitleRow}>
              <Text accessibilityRole="header" style={styles.heroTitle}>
                Users & Clients
              </Text>
              {!loading ? (
                <View style={styles.heroCountPill}>
                  <Text style={styles.heroCountText}>{resultLabel}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.heroSub} numberOfLines={1}>
              {activeTab === 'student'
                ? 'Manage student profiles, enrollments & jump straight to fee ledgers'
                : 'Manage staff profiles, roles & access credentials'}
            </Text>
          </View>
        </View>

        <View style={styles.heroActions}>
          <Pressable
            {...(!refreshing && !loading ? userSweep('btn-violet') : {})}
            onPress={handleRefresh}
            disabled={refreshing || loading}
            accessibilityRole="button"
            accessibilityLabel="Refresh directory"
            style={({ pressed }) => [
              styles.heroGhostBtn,
              webCursor,
              (refreshing || loading || pressed) && styles.pressed,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
            )}
            {wide ? <Text style={styles.heroGhostText}>Refresh</Text> : null}
          </Pressable>

          <Pressable
            {...userSweep('btn-ink')}
            onPress={handleAdd}
            accessibilityRole="button"
            accessibilityLabel={activeTab === 'student' ? 'Add student' : 'Add staff'}
            style={({ pressed }) => [styles.heroPrimaryBtn, webCursor, pressed && styles.pressed]}
          >
            <Ionicons name="add-circle" size={18} color={accountsPalette.ink} />
            <Text style={styles.heroPrimaryText}>
              {activeTab === 'student' ? 'Add Student' : 'Add Staff'}
            </Text>
          </Pressable>
        </View>
      </LinearGradient>

      {/* Segmented Tabs — Students & Staff sweep differently on hover */}
      <TourTarget id="screen.accounts-manage-users.workspace" native>
        <View style={styles.tabs}>
          {(
            [
              {
                key: 'student' as const,
                label: 'Students',
                icon: 'school-outline' as const,
                sweep: 'tab-students' as const,
              },
              {
                key: 'staff' as const,
                label: 'Staff',
                icon: 'briefcase-outline' as const,
                sweep: 'tab-staff' as const,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                {...(!active ? userSweep(tab.sweep) : {})}
                style={({ pressed }) => [
                  styles.tab,
                  active && styles.activeTab,
                  webCursor,
                  pressed && styles.pressed,
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setActiveTab(tab.key);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Ionicons
                  name={tab.icon}
                  size={16}
                  color={active ? accountsPalette.gold : muted}
                />
                <Text style={[styles.tabText, active && styles.activeTabText]}>{tab.label}</Text>
                {active && !loading ? (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{sortedUsers.length}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </TourTarget>

      {/* Search, Filters & Quick Class Pills */}
      <View style={styles.toolbarCard}>
        <View style={styles.searchRow}>
          <Animated.View style={[styles.searchContainer, searchBorderAnim]}>
            <Ionicons name="search-outline" size={18} color={muted} />
            <AppTextInput
              style={[ds.inputInChrome, styles.searchInput]}
              placeholder={
                isNarrow
                  ? 'Search…'
                  : `Search ${activeTab === 'student' ? 'by name or admission no' : 'by name or staff code'}…`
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
            {searchQuery.length > 0 && !searching ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                accessibilityLabel="Clear search"
                style={webCursor}
              >
                <Ionicons name="close-circle" size={18} color={muted} />
              </Pressable>
            ) : null}
            {searching ? <ActivityIndicator size="small" color={accent} /> : null}
          </Animated.View>

          <Pressable
            {...userSweep('btn-plum')}
            onPress={cycleSort}
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${currentSortLabel}`}
            style={({ pressed }) => [styles.sortBtn, webCursor, pressed && styles.pressed]}
          >
            <Ionicons name="swap-vertical-outline" size={15} color={accent} />
            <Text style={styles.sortBtnText}>{currentSortLabel}</Text>
          </Pressable>
        </View>

        {activeTab === 'student' ? (
          <View style={styles.filterBlock}>
            <View style={styles.filterHeader}>
              <Text style={styles.filterHeading}>Filters</Text>
              {selectedClassId || selectedSectionId ? (
                <Pressable
                  {...userSweep('btn-gold')}
                  onPress={clearFilters}
                  hitSlop={8}
                  style={[styles.clearFiltersBtn, webCursor]}
                >
                  <Ionicons name="close-circle-outline" size={14} color={accent} />
                  <Text style={styles.clearFiltersText}>Clear</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterDropdownRow}>
              <FilterDropdown
                label="Class"
                value={selectedClassId}
                options={classes.map((c) => ({ id: c.id, name: c.name }))}
                allLabel="All classes"
                onChange={setSelectedClassId}
                isDark={isDark}
                sweepVariant="btn-purple"
              />
              <FilterDropdown
                label="Section"
                value={selectedSectionId}
                options={sections.map((s) => ({ id: s.id, name: s.name }))}
                allLabel="All sections"
                onChange={setSelectedSectionId}
                isDark={isDark}
                sweepVariant="btn-violet"
              />
            </View>

            {classes.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickClassRow}
              >
                <Pressable
                  {...(selectedClassId !== null ? userSweep('chip-0') : {})}
                  onPress={() => setSelectedClassId(null)}
                  style={[
                    styles.quickChip,
                    selectedClassId === null && styles.quickChipSelected,
                    webCursor,
                  ]}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      selectedClassId === null && styles.quickChipTextSelected,
                    ]}
                  >
                    All classes
                  </Text>
                </Pressable>
                {classes.map((c, idx) => {
                  const active = selectedClassId === c.id;
                  const chipSweep = CLASS_CHIP_SWEEPS[idx % CLASS_CHIP_SWEEPS.length];
                  return (
                    <Pressable
                      key={c.id}
                      {...(!active ? userSweep(chipSweep) : {})}
                      onPress={() => setSelectedClassId(active ? null : c.id)}
                      style={[
                        styles.quickChip,
                        active && styles.quickChipSelected,
                        webCursor,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          active && styles.quickChipTextSelected,
                        ]}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {selectedClassName || selectedSectionName ? (
              <Text style={styles.filterSummary}>
                Showing
                {selectedClassName ? ` class ${selectedClassName}` : ''}
                {selectedSectionName ? ` · section ${selectedSectionName}` : ''}
              </Text>
            ) : null}
          </View>
        ) : null}

        {!loading ? (
          <View style={styles.listMeta}>
            <Text style={styles.listMetaText}>{resultLabel}</Text>
            {hasActiveFilters ? (
              <Pressable
                {...userSweep('btn-gold')}
                onPress={clearFilters}
                style={[styles.filteredChip, webCursor]}
              >
                <Text style={styles.filteredChipText}>Reset filters</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <TourTarget id="screen.accounts-manage-users.overview" native>
      <View style={styles.container}>
        <ManageUsersHoverStyles />
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        {!shellActive && (
          <AdminHeader
            title="Users & Clients"
            showBackButton
            showMenuButton
            onMenuPress={openMobileNav}
          />
        )}

        <FlatList
          style={styles.listFlex}
          data={loading ? [] : sortedUsers}
          renderItem={renderItem}
          renderScrollComponent={renderUsersScroll}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={listHeader}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            loading ? (
              <UsersSkeleton isDark={isDark} wide={wide} />
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name={hasActiveFilters ? 'search-outline' : 'people-outline'}
                    size={28}
                    color={accent}
                  />
                </View>
                <Text style={styles.emptyTitle}>{emptyCopy.title}</Text>
                <Text style={styles.emptySubtitle}>{emptyCopy.subtitle}</Text>
                {hasActiveFilters ? (
                  <Pressable
                    {...userSweep('btn-gold')}
                    style={[styles.emptyAction, webCursor]}
                    onPress={clearFilters}
                  >
                    <Text style={styles.emptyActionText}>Clear filters</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    {...userSweep('btn-ink')}
                    style={[styles.emptyActionFilled, webCursor]}
                    onPress={handleAdd}
                  >
                    <Ionicons name="add-circle" size={17} color={accountsPalette.ink} />
                    <Text style={styles.emptyActionFilledText}>
                      {activeTab === 'student' ? 'Add student' : 'Add staff'}
                    </Text>
                  </Pressable>
                )}
              </View>
            )
          }
        />

        {!IS_WEB && !shellActive ? (
          <TouchableOpacity
            style={styles.fab}
            onPress={handleAdd}
            accessibilityLabel={activeTab === 'student' ? 'Add student' : 'Add staff'}
          >
            <Ionicons name="add" size={28} color="#FFFFFF" />
          </TouchableOpacity>
        ) : null}

        <HardDeleteStudentModal
          visible={!!deleteTarget}
          studentId={deleteTarget?.id ?? null}
          studentName={deleteTarget?.name ?? ''}
          studentSubtitle={deleteTarget?.subtitle}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => {
            const nm = deleteTarget?.name;
            setDeleteTarget(null);
            loadUsers(activeTab, searchQuery);
            alertCompat(
              'Deleted',
              `${nm ?? 'Student'} and all associated data were permanently deleted.`,
            );
          }}
        />
      </View>
    </TourTarget>
  );
}

const getStyles = (isDark: boolean, isNarrow: boolean) => {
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
    listFlex: {
      flex: 1,
      minHeight: 0,
    },
    list: {
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 96,
      width: '100%',
      maxWidth: 1440,
      alignSelf: 'center',
      flexGrow: 1,
    },
    headerStack: {
      gap: 10,
      marginBottom: 12,
    },
    heroBanner: {
      borderRadius: 18,
      borderTopWidth: 2,
      borderTopColor: SCHOOL_CONFIG.theme.accent,
      paddingHorizontal: 15,
      paddingVertical: 13,
      gap: 12,
    },
    heroBannerWide: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
    },
    heroIntro: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
      minWidth: 250,
    },
    heroOrb: {
      width: 42,
      height: 42,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.24)',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    heroCopy: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    heroTitleRow: {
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
      fontWeight: '600',
      color: 'rgba(255,255,255,0.84)',
    },
    heroActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 0,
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
    heroPrimaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: 11,
      backgroundColor: accountsPalette.gold,
      borderWidth: 1,
      borderColor: SCHOOL_CONFIG.theme.accent,
    },
    heroPrimaryText: {
      fontSize: 13,
      fontWeight: '800',
      color: accountsPalette.ink,
    },
    tabs: {
      flexDirection: 'row',
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      padding: 5,
      borderRadius: 14,
      gap: 6,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      gap: 7,
      minHeight: 42,
      paddingVertical: 8,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
    },
    activeTab: {
      backgroundColor: accountsPalette.plum,
      borderColor: accountsPalette.plum,
    },
    tabText: {
      color: muted,
      fontWeight: '700',
      fontSize: 14,
    },
    activeTabText: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    tabBadge: {
      paddingHorizontal: 7,
      paddingVertical: 1,
      borderRadius: 999,
      backgroundColor: accountsPalette.gold,
    },
    tabBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: accountsPalette.ink,
      fontVariant: ['tabular-nums'],
    },
    toolbarCard: {
      backgroundColor: surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: border,
      padding: 12,
      gap: 10,
    },
    searchRow: {
      flexDirection: isNarrow ? 'column' : 'row',
      alignItems: isNarrow ? 'stretch' : 'center',
      gap: 8,
    },
    searchContainer: {
      flex: isNarrow ? undefined : 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: canvas,
      paddingHorizontal: 12,
      borderRadius: 12,
      minHeight: 44,
      borderWidth: 1.5,
      gap: 8,
      minWidth: 0,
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
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 13,
      borderRadius: 12,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      flexShrink: 0,
    },
    sortBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: accent,
    },
    filterBlock: {
      gap: 9,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: border,
    },
    filterHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    filterHeading: {
      fontSize: 11,
      fontWeight: '800',
      color: muted,
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    clearFiltersBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
    },
    clearFiltersText: {
      fontSize: 12,
      fontWeight: '800',
      color: accent,
    },
    filterDropdownRow: {
      flexDirection: isNarrow ? 'column' : 'row',
      gap: 10,
      alignItems: 'stretch',
    },
    quickClassRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingTop: 2,
    },
    quickChip: {
      minHeight: 30,
      justifyContent: 'center',
      paddingHorizontal: 10,
      borderRadius: 9,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
    },
    quickChipSelected: {
      backgroundColor: accountsPalette.plum,
      borderColor: accountsPalette.plum,
    },
    quickChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: muted,
    },
    quickChipTextSelected: {
      color: '#FFFFFF',
    },
    filterSummary: {
      fontSize: 12,
      fontWeight: '600',
      color: accent,
    },
    listMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: border,
    },
    listMetaText: {
      fontSize: 13,
      fontWeight: '800',
      color: textStrong,
      fontVariant: ['tabular-nums'],
    },
    filteredChip: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: selected,
      borderWidth: 1,
      borderColor: border,
    },
    filteredChipText: {
      fontSize: 11,
      fontWeight: '800',
      color: accent,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 42,
      paddingHorizontal: 24,
      borderRadius: 18,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      gap: 8,
      marginTop: 4,
    },
    emptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 20,
      backgroundColor: selected,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: textStrong,
      textAlign: 'center',
    },
    emptySubtitle: {
      fontSize: 13,
      fontWeight: '500',
      color: muted,
      textAlign: 'center',
      lineHeight: 19,
      maxWidth: 360,
    },
    emptyAction: {
      marginTop: 10,
      minHeight: 42,
      justifyContent: 'center',
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: selected,
      borderWidth: 1,
      borderColor: accent,
    },
    emptyActionText: {
      fontWeight: '800',
      fontSize: 13,
      color: accent,
    },
    emptyActionFilled: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 12,
      backgroundColor: accountsPalette.gold,
      borderWidth: 1,
      borderColor: SCHOOL_CONFIG.theme.accent,
    },
    emptyActionFilledText: {
      color: accountsPalette.ink,
      fontWeight: '800',
      fontSize: 13,
    },
    fab: {
      position: 'absolute',
      bottom: 25,
      right: 25,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: accountsPalette.plum,
      justifyContent: 'center',
      alignItems: 'center',
      ...Elevation.level2,
    },
    pressed: {
      opacity: 0.74,
    },
  });
};
