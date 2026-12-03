import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AdminHeader from '../../components/AdminHeader';
import { SCHOOL_CONFIG, schoolColorWithAlpha } from '../../constants/schoolConfig';
import { useAccountsWebChrome } from '../../contexts/AccountsWebChromeContext';
import { useAuth } from '../../hooks/useAuth';
import { useRequireRole } from '../../hooks/useRequireRole';
import { useTheme } from '../../hooks/useTheme';
import { accountsPalette } from '../../styles/clayTokens';
import { DASHBOARD_SIDEBAR_COLLAPSED, DASHBOARD_SIDEBAR_EXPANDED } from '../../components/DashboardWebSidebar';
import { alertCompat } from '../../utils/crossPlatformAlert';
import { useStaffQrStyles } from '../library/useStaffQrStyles';
import {
  QR_CARD_SWEEP_CYCLE,
  qrSweep,
  StudentQrHoverStyles,
  type QrControlSweepVariant,
} from './StudentQrHoverStyles';
import { StudentQrPreviewModal } from './StudentQrPreviewModal';
import { StudentQrRowCard } from './StudentQrRowCard';
import { StudentQrSkeleton } from './StudentQrSkeleton';
import {
  brandedLoginQrSchool,
  computeQrPageCounts,
  filterStudentsByStatus,
  uniqPickerOptions,
  type PickerOption,
  type QrStatusFilter,
} from './studentQrPresentation';
import { LOGIN_QR_CARDS_PER_PAGE, saveStudentQrPdf } from './qrPdfGenerator';
import { fetchAllLoginQrStudents, StudentLoginQrApi } from './studentQrApi';
import type { IssuedLoginQr, LoginQrMetadata, LoginQrStudent } from './types';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;
const PAGE_SIZE = 50;

interface FilterPickerProps {
  label: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  sweepVariant: QrControlSweepVariant;
  isDark: boolean;
  embedded: boolean;
  primaryAccent: string;
  narrow?: boolean;
  styles: typeof baseStyles | typeof managementStyles;
}

function FilterPicker({
  label,
  value,
  options,
  onChange,
  sweepVariant,
  isDark,
  embedded,
  primaryAccent,
  narrow,
  styles,
}: FilterPickerProps) {
  const [open, setOpen] = useState(false);
  const { height } = useWindowDimensions();
  const selected = options.find((option) => option.value === value);

  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const fieldBg = isDark ? 'rgba(255,255,255,0.05)' : '#FBF9FD';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8FAFC' : '#1E142B';
  const selectedBg = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  const headerColors = embedded
    ? ([primaryAccent, primaryAccent] as const)
    : ([accountsPalette.ink, accountsPalette.plum, accountsPalette.primary] as const);

  return (
    <>
      <Pressable
        {...qrSweep(sweepVariant, isDark)}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Filter by ${label}: ${selected?.label || 'All'}`}
        style={[
          styles.filterField,
          narrow && { minWidth: sweepVariant === 'filter-year' ? 92 : 55 },
          !embedded && { backgroundColor: fieldBg, borderColor: value ? primaryAccent : border },
          value ? { borderWidth: 1.5 } : null,
          webCursor,
        ]}
      >
        <Text style={[styles.filterLabel, { color: muted }]}>{label}</Text>
        <View style={styles.filterValueRow}>
          <Text numberOfLines={1} style={[styles.filterValue, { color: value ? primaryAccent : textStrong }]}>
            {selected?.label || 'All'}
          </Text>
          <Ionicons name="chevron-down" size={15} color={value ? primaryAccent : muted} />
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
            accessibilityLabel={`Close ${label} selector`}
          />
          <View
            style={[
              styles.pickerCard,
              !embedded && { backgroundColor: surface, borderColor: border, borderWidth: 1 },
              { maxHeight: Math.min(height * 0.72, height - 36) },
            ]}
          >
            <LinearGradient
              colors={headerColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.pickerHeader}
            >
              <Text style={styles.pickerHeaderTitle}>Select {label}</Text>
              <Pressable
                {...qrSweep('btn-modal-close')}
                onPress={() => setOpen(false)}
                hitSlop={8}
                accessibilityLabel={`Close ${label} modal`}
                style={[styles.pickerCloseBtn, webCursor]}
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </Pressable>
            </LinearGradient>

            <ScrollView
              style={styles.pickerList}
              contentContainerStyle={styles.pickerListContent}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              {[{ value: '', label: 'All' }, ...options].map((item, idx) => {
                const active = item.value === value;
                return (
                  <Pressable
                    key={item.value || 'all'}
                    {...qrSweep(QR_CARD_SWEEP_CYCLE[idx % QR_CARD_SWEEP_CYCLE.length], isDark)}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.pickerOption,
                      { borderBottomColor: border },
                      active && (embedded ? styles.pickerOptionActive : { backgroundColor: selectedBg }),
                      webCursor,
                    ]}
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.pickerOptionText,
                          { color: active ? primaryAccent : textStrong },
                          active && { fontWeight: '800' },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </View>
                    {active ? (
                      <Ionicons name="checkmark-circle" size={20} color={primaryAccent} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function StudentQrManagementScreen({ embedded = false }: { embedded?: boolean }) {
  const themedStyles = useStaffQrStyles(baseStyles, embedded);
  const styles = embedded ? themedStyles : managementStyles;
  useRequireRole('admin', 'principal', 'accountant', 'accounts', 'librarian');
  const { width } = useWindowDimensions();
  const { theme, isDark } = useTheme();
  const { role } = useAuth();
  const router = useRouter();
  const { shellActive: accountsShell, sidebarCollapsed, openMobileNav } = useAccountsWebChrome();

  const [metadata, setMetadata] = useState<LoginQrMetadata | null>(null);
  const [students, setStudents] = useState<LoginQrStudent[]>([]);
  const [academicYearId, setAcademicYearId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [statusFilter, setStatusFilter] = useState<QrStatusFilter>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [issued, setIssued] = useState<Map<string, IssuedLoginQr>>(new Map());
  const [preview, setPreview] = useState<IssuedLoginQr | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const sidebarWidth = sidebarCollapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_EXPANDED;
  const contentWidth = accountsShell ? width - sidebarWidth : width;
  const isWide = contentWidth >= (embedded ? 820 : 880);
  const stackStats = embedded ? !isWide : contentWidth < 600;
  const narrow = !embedded && contentWidth < 480;
  const selectedSheetPages = Math.ceil(selected.size / LOGIN_QR_CARDS_PER_PAGE);
  const primaryAccent = embedded
    ? theme.colors.primary
    : isDark
      ? '#C084FC'
      : accountsPalette.primary;
  const selectedChipBg = isDark ? accountsPalette.plum : primaryAccent;
  const canvasBg = embedded
    ? theme.colors.background
    : isDark
      ? accountsPalette.nightCanvas
      : accountsPalette.canvas;
  const panelBg = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const borderCol = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const mutedCol = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const strongCol = isDark ? '#F8FAFC' : '#1E142B';

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let live = true;
    StudentLoginQrApi.metadata()
      .then((data) => {
        if (!live) return;
        setMetadata(data);
        setAcademicYearId(
          data.academicYears.find((year) => year.is_current)?.id || data.academicYears[0]?.id || '',
        );
      })
      .catch((caught) => {
        if (live) setError(caught instanceof Error ? caught.message : 'Could not load QR management.');
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);

  const currentFilters = useMemo(
    () => ({
      academicYearId: academicYearId || undefined,
      classId: classId || undefined,
      sectionId: sectionId || undefined,
      search: search.trim() || undefined,
      status: 'active' as const,
    }),
    [academicYearId, classId, sectionId, search],
  );

  const loadStudents = useCallback(
    async (nextPage = 1) => {
      if (!metadata) return;
      setLoading(true);
      setError('');
      try {
        const result = await StudentLoginQrApi.students({
          ...currentFilters,
          page: nextPage,
          limit: PAGE_SIZE,
        });
        setStudents(result.rows);
        setPage(result.page);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setSelected((current) => {
          const visible = new Set(result.rows.map((student) => student.id));
          return new Set(
            [...current].filter((id) => {
              if (!visible.has(id)) return true;
              return result.rows.some((student) => student.id === id && student.login_configured);
            }),
          );
        });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not load students.');
      } finally {
        setLoading(false);
      }
    },
    [metadata, currentFilters],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadStudents(1);
    }, search ? 320 : 0);
    return () => clearTimeout(timer);
  }, [loadStudents, search]);

  const classSections = useMemo(
    () =>
      (metadata?.classSections || []).filter(
        (row) => !academicYearId || row.academic_year_id === academicYearId,
      ),
    [metadata, academicYearId],
  );
  const classOptions = useMemo(
    () => uniqPickerOptions(classSections.map((row) => ({ value: row.class_id, label: row.class_name }))),
    [classSections],
  );
  const sectionOptions = useMemo(
    () =>
      uniqPickerOptions(
        classSections
          .filter((row) => !classId || row.class_id === classId)
          .map((row) => ({ value: row.section_id, label: row.section_name })),
      ),
    [classSections, classId],
  );

  const pageCounts = useMemo(() => computeQrPageCounts(students, issued), [students, issued]);
  const visibleStudents = useMemo(
    () => filterStudentsByStatus(students, issued, statusFilter),
    [students, issued, statusFilter],
  );

  const selectable = useMemo(
    () => visibleStudents.filter((student) => student.login_configured),
    [visibleStudents],
  );
  const allSelected =
    selectable.length > 0 && selectable.every((student) => selected.has(student.id));
  const canPrintSheet = selected.size > 0 || Boolean(classId && sectionId);
  const hasActiveFilters = Boolean(
    classId || sectionId || search.trim() || statusFilter !== 'all',
  );
  const brandedSchool = useMemo(
    () => brandedLoginQrSchool(metadata?.school || null),
    [metadata],
  );

  const toggle = useCallback((id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelected(
      allSelected ? new Set() : new Set(selectable.map((student) => student.id)),
    );
  }, [allSelected, selectable]);

  const storeIssued = useCallback((credentials: IssuedLoginQr[]) => {
    setIssued((current) => {
      const next = new Map(current);
      credentials.forEach((credential) => next.set(credential.student.id, credential));
      return next;
    });
  }, []);

  const issueForStudents = async (targets: LoginQrStudent[]): Promise<IssuedLoginQr[]> => {
    const ready = targets.filter((student) => student.login_configured);
    if (!ready.length) throw new Error('Select at least one student with a configured login.');
    const collected: IssuedLoginQr[] = [];
    let failed = 0;
    for (let index = 0; index < ready.length; index += 200) {
      const result = await StudentLoginQrApi.bulk(
        ready.slice(index, index + 200).map((student) => student.id),
      );
      const serviceFailure = result.failures.find(
        (failure) => !['LOGIN_NOT_CONFIGURED', 'STUDENT_NOT_FOUND'].includes(failure.code),
      );
      if (serviceFailure) {
        throw new Error(
          serviceFailure.code === 'LOGIN_QR_NOT_CONFIGURED'
            ? 'Login QR generation is not configured on the server. Contact your system administrator.'
            : serviceFailure.code === 'LOGIN_QR_KEY_ROTATED'
              ? 'The school QR key changed. Open View QR for the affected student to replace their QR.'
              : 'The server could not generate the QR cards. Please try again.',
        );
      }
      storeIssued(result.credentials);
      collected.push(...result.credentials);
      failed += result.failures.length;
    }
    if (failed) {
      alertCompat(
        'Some QR codes were skipped',
        `${failed} student login${failed === 1 ? ' is' : 's are'} not configured or no longer active.`,
      );
    }
    if (!collected.length) {
      throw new Error('No QR codes were generated. Check that the selected students have active logins.');
    }
    return collected;
  };

  const resolvePrintableStudents = async (): Promise<LoginQrStudent[]> => {
    if (selected.size) {
      const pool = [...selected].some((id) => !students.some((student) => student.id === id))
        ? await fetchAllLoginQrStudents(currentFilters)
        : students;
      return pool.filter((student) => selected.has(student.id) && student.login_configured);
    }
    if (classId && sectionId) {
      return (await fetchAllLoginQrStudents(currentFilters)).filter(
        (student) => student.login_configured,
      );
    }
    throw new Error('Select students, or choose both a class and a section, to print QR cards.');
  };

  const configureLogin = useCallback(
    (student: LoginQrStudent) => {
      if (role === 'librarian') {
        alertCompat(
          'Login setup needed',
          'Ask an administrator or the Accounts department to configure this student login.',
        );
        return;
      }
      const accountsPortal = role === 'accountant' || role === 'accounts';
      router.push({
        pathname: accountsPortal ? '/accounts/addStudent' : '/admin/addStudent',
        params: { id: student.id },
      } as never);
    },
    [role, router],
  );

  const generateOne = useCallback(
    async (student: LoginQrStudent) => {
      setOpeningId(student.id);
      try {
        const credential = await StudentLoginQrApi.generate(student.id);
        storeIssued([credential]);
        setPreview(credential);
      } catch (caught) {
        if ((caught as { code?: string })?.code === 'LOGIN_QR_KEY_ROTATED') {
          alertCompat(
            'Replace this login QR?',
            'The school QR key changed. Replace this QR so it works with the current server. Previously printed copies will stop working.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Replace QR',
                style: 'destructive',
                onPress: async () => {
                  setOpeningId(student.id);
                  try {
                    const credential = await StudentLoginQrApi.regenerate(student.id);
                    storeIssued([credential]);
                    setPreview(credential);
                  } catch (innerError) {
                    alertCompat(
                      'QR unavailable',
                      innerError instanceof Error ? innerError.message : 'Could not replace this QR.',
                    );
                  } finally {
                    setOpeningId(null);
                  }
                },
              },
            ],
          );
        } else {
          alertCompat(
            'QR unavailable',
            caught instanceof Error ? caught.message : 'Could not generate this QR.',
          );
        }
      } finally {
        setOpeningId(null);
      }
    },
    [storeIssued],
  );

  const handleRowAction = useCallback(
    (student: LoginQrStudent) => {
      if (student.login_configured) {
        void generateOne(student);
      } else {
        configureLogin(student);
      }
    },
    [configureLogin, generateOne],
  );

  const bulkGenerate = async () => {
    setWorking(true);
    try {
      const targets = await resolvePrintableStudents();
      const credentials = await issueForStudents(targets);
      showToast(
        `${credentials.length} login QR card${credentials.length === 1 ? '' : 's'} issued and ready.`,
      );
      alertCompat(
        'QR codes are ready',
        `${credentials.length} login QR ${credentials.length === 1 ? 'card is' : 'cards are'} ready. Download a printable sheet, or open View QR for one student.`,
      );
    } catch (caught) {
      alertCompat(
        'Could not issue QR codes',
        caught instanceof Error ? caught.message : 'Try again.',
      );
    } finally {
      setWorking(false);
    }
  };

  const downloadA4 = () => {
    const run = async () => {
      setWorking(true);
      try {
        const targets = await resolvePrintableStudents();
        const pages = Math.ceil(targets.length / LOGIN_QR_CARDS_PER_PAGE);
        const credentials = await issueForStudents(targets);
        if (!credentials.length) throw new Error('No printable QR codes were generated.');
        const cName = classOptions.find((option) => option.value === classId)?.label || 'Selected';
        const sName = sectionOptions.find((option) => option.value === sectionId)?.label || 'Students';
        const aYear =
          metadata?.academicYears.find((year) => year.id === academicYearId)?.code || 'Current Year';
        await saveStudentQrPdf({
          school: brandedSchool,
          academicYear: aYear,
          className: cName,
          sectionName: sName,
          credentials,
        });
        await StudentLoginQrApi.auditExport({
          exportType: 'a4_pdf',
          studentIds: credentials.map((item) => item.student.id),
          classId: classId || undefined,
          sectionId: sectionId || undefined,
        });
        showToast(`Printable PDF created (${credentials.length} cards, ${pages} page${pages === 1 ? '' : 's'}).`);
        alertCompat(
          'Printable sheet ready',
          `${credentials.length} cards · ${pages} page${pages === 1 ? '' : 's'} · ${LOGIN_QR_CARDS_PER_PAGE} cards per page.`,
        );
      } catch (caught) {
        alertCompat(
          'Could not create the sheet',
          caught instanceof Error ? caught.message : 'Could not generate the PDF.',
        );
      } finally {
        setWorking(false);
      }
    };

    const estimated = selected.size || total;
    const pages = Math.max(1, Math.ceil(estimated / LOGIN_QR_CARDS_PER_PAGE));
    const cLabel = classOptions.find((option) => option.value === classId)?.label;
    const sLabel = sectionOptions.find((option) => option.value === sectionId)?.label;
    const who = selected.size
      ? `${selected.size} selected student${selected.size === 1 ? '' : 's'}`
      : `every ready student in Class ${cLabel || ''} ${sLabel || ''}`.trim();
    alertCompat(
      'Download printable sheet?',
      `${who}\n${LOGIN_QR_CARDS_PER_PAGE} cards per A4 page · about ${pages} page${pages === 1 ? '' : 's'}\n\nEach card includes the student name, class, and a private login QR.`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Download sheet', onPress: () => { void run(); } }],
    );
  };

  const selectAllMatching = async () => {
    setWorking(true);
    try {
      const all = await fetchAllLoginQrStudents(currentFilters);
      const ids = all.filter((student) => student.login_configured).map((student) => student.id);
      setSelected(new Set(ids));
      showToast(`Selected all ${ids.length} ready students matching your filters.`);
    } catch (caught) {
      alertCompat(
        'Could not select students',
        caught instanceof Error ? caught.message : 'Try again.',
      );
    } finally {
      setWorking(false);
    }
  };

  const clearFilters = useCallback(() => {
    setSearch('');
    setClassId('');
    setSectionId('');
    setStatusFilter('all');
  }, []);

  const academicYearLabel =
    metadata?.academicYears.find((year) => year.id === academicYearId)?.code || 'Current Year';
  const isAccountsPortal = role === 'accountant' || role === 'accounts';
  const classLabel = classOptions.find((option) => option.value === classId)?.label;
  const sectionLabel = sectionOptions.find((option) => option.value === sectionId)?.label;

  const pageHeader = (
    <AdminHeader
      title="Student Login QR Codes"
      showBackButton
      hideAppSearch
      showMenuButton={isAccountsPortal && !accountsShell}
      onMenuPress={isAccountsPortal ? openMobileNav : undefined}
    />
  );

  const renderItem = useCallback(
    ({ item, index }: { item: LoginQrStudent; index: number }) => (
      <StudentQrRowCard
        student={item}
        index={index}
        selected={selected.has(item.id)}
        issuedCredential={issued.get(item.id)}
        opening={openingId === item.id}
        isDark={isDark}
        wide={isWide}
        embedded={embedded}
        primaryAccent={primaryAccent}
        onToggle={toggle}
        onAction={handleRowAction}
      />
    ),
    [embedded, handleRowAction, isDark, isWide, issued, openingId, primaryAccent, selected, toggle],
  );

  if (!metadata && loading) {
    return (
      <View style={[styles.screen, { backgroundColor: canvasBg }]}>
        {!accountsShell && !embedded ? pageHeader : null}
        <View style={styles.content}>
          <StudentQrSkeleton isDark={isDark} wide={isWide} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: canvasBg }]}>
      <StudentQrHoverStyles />
      {!accountsShell && !embedded ? pageHeader : null}

      <FlatList
        data={loading && students.length === 0 ? [] : visibleStudents}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.content,
          !isWide && selected.size > 0 && styles.contentWithBottomBar,
        ]}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={7}
        maxToRenderPerBatch={10}
        removeClippedSubviews={Platform.OS === 'android'}
        ListHeaderComponent={
          <>
            {/* Hero Banner — School Ribbon in Accounts/Admin, flat theme in Library */}
            {embedded ? (
              <View style={[styles.hero, isDark && styles.darkCard]}>
                <View style={styles.heroIcon}>
                  <Ionicons name="qr-code" size={28} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroTitle, isDark && styles.darkText]}>
                    Print private student login cards
                  </Text>
                  <Text style={styles.heroCopy}>
                    Each student scans their card in SchoolIMS to sign in. Passwords are never shown on screen or on the card.
                  </Text>
                </View>
                <View style={styles.securityBadge}>
                  <Ionicons name="eye-off" size={14} color="#166534" />
                  <Text style={styles.securityBadgeText}>Passwords hidden</Text>
                </View>
              </View>
            ) : (
              <LinearGradient
                colors={SCHOOL_CONFIG.theme.ribbonGradient}
                locations={SCHOOL_CONFIG.theme.ribbonGradientLocations}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.schoolHero, isWide && styles.schoolHeroWide]}
                {...qrSweep('hero')}
              >
                <View style={styles.schoolHeroMain}>
                  <View style={styles.schoolHeroBadge}>
                    <Ionicons name="qr-code" size={20} color={SCHOOL_CONFIG.theme.ribbonTagline} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.schoolHeroEyebrow}>
                      {academicYearLabel}
                    </Text>
                    <Text style={styles.schoolHeroTitle}>Print student login cards</Text>
                    <Text style={styles.schoolHeroSubtitle}>
                      Students scan their cards in SchoolIMS to sign in.
                    </Text>
                  </View>
                </View>

                <View style={styles.schoolHeroRight}>
                  <View {...qrSweep('privacy')} style={styles.heroPrivacyChip}>
                    <Ionicons name="shield-checkmark" size={14} color="#059669" />
                    <Text style={styles.heroPrivacyChipText}>Passwords hidden</Text>
                  </View>
                  <View {...qrSweep('total')} style={styles.heroCountChip}>
                    <Ionicons name="people" size={14} color={SCHOOL_CONFIG.theme.ribbonTagline} />
                    <Text style={styles.heroCountChipText}>{total} active students</Text>
                  </View>
                </View>
              </LinearGradient>
            )}

            {/* 4 Interactive Status Triage Stat Cards — each sweeps with a distinct School Colour */}
            <View style={styles.statsGrid}>
              {(
                [
                  {
                    key: 'all' as const,
                    label: 'On this page',
                    count: pageCounts.onPage,
                    sub: 'Show all rows',
                    icon: 'layers-outline' as const,
                    sweep: 'stat-ink' as const,
                    accent: primaryAccent,
                  },
                  {
                    key: 'ready' as const,
                    label: 'QR issued',
                    count: pageCounts.ready,
                    sub: 'Cards active',
                    icon: 'checkmark-circle-outline' as const,
                    sweep: 'stat-emerald' as const,
                    accent: isDark ? '#6EE7B7' : '#007D57',
                  },
                  {
                    key: 'idle' as const,
                    label: 'Ready to issue',
                    count: pageCounts.idle,
                    sub: 'Login set up',
                    icon: 'sparkles-outline' as const,
                    sweep: 'stat-violet' as const,
                    accent: isDark ? '#D8B4FE' : SCHOOL_CONFIG.theme.ribbonGradient[2],
                  },
                  {
                    key: 'warn' as const,
                    label: 'Needs login',
                    count: pageCounts.warn,
                    sub: 'Setup required',
                    icon: 'key-outline' as const,
                    sweep: 'stat-gold' as const,
                    accent: isDark ? '#FCD34D' : '#A95010',
                  },
                ] as const
              ).map((stat) => {
                const active = statusFilter === stat.key;
                return (
                  <Pressable
                    key={stat.key}
                    {...qrSweep(stat.sweep, isDark)}
                    onPress={() =>
                      setStatusFilter((prev) =>
                        stat.key === 'all' ? 'all' : prev === stat.key ? 'all' : stat.key,
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Filter ${stat.label}: ${stat.count}`}
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.statCard,
                      stackStats && styles.statCardHalf,
                      {
                        backgroundColor: panelBg,
                        borderColor: active ? stat.accent : borderCol,
                        borderLeftColor: stat.accent,
                      },
                      active && { borderWidth: 1.5, borderLeftWidth: 4 },
                      webCursor,
                    ]}
                  >
                    <View style={styles.statTopRow}>
                      <View
                        style={[
                          styles.statIconWrap,
                          { backgroundColor: schoolColorWithAlpha(stat.accent, isDark ? 0.22 : 0.1) },
                        ]}
                      >
                        <Ionicons name={stat.icon} size={17} color={stat.accent} />
                      </View>
                      <Text style={[styles.statCount, { color: strongCol }]}>{stat.count}</Text>
                    </View>
                    <Text style={[styles.statLabel, { color: strongCol }]} numberOfLines={1}>
                      {stat.label}
                    </Text>
                    <Text style={[styles.statSub, { color: mutedCol }]} numberOfLines={1}>
                      {active && stat.key !== 'all' ? 'Filtering list · Tap to reset' : stat.sub}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Search + Dropdown Filter Dock + Quick-Jump Class Chips */}
            <View
              style={[
                styles.filters,
                embedded && isDark && styles.darkCard,
                !embedded && { backgroundColor: panelBg, borderColor: borderCol },
              ]}
            >
              <View style={[isWide && styles.filtersTopWide]}>
                <View
                  {...qrSweep('search')}
                  style={[
                    styles.searchBox,
                    !embedded && {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FBF9FD',
                      borderColor: searchFocused ? primaryAccent : borderCol,
                      borderWidth: searchFocused ? 1.5 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="search"
                    size={18}
                    color={searchFocused ? primaryAccent : mutedCol}
                  />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                    accessibilityLabel="Search students by name, admission number, or login email"
                    placeholder={narrow ? 'Name, admission no. or email' : 'Search name, admission no., or login email'}
                    placeholderTextColor={mutedCol}
                    style={[styles.searchInput, !embedded && { color: strongCol }]}
                    autoCapitalize="none"
                  />
                  {search.length > 0 ? (
                    <Pressable
                      {...qrSweep('btn-clear', isDark)}
                      accessibilityRole="button"
                      onPress={() => setSearch('')}
                      hitSlop={8}
                      accessibilityLabel="Clear search"
                      style={[styles.clearInputBtn, webCursor]}
                    >
                      <Ionicons name="close-circle" size={18} color={mutedCol} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={[styles.filterRow, isWide && { marginTop: 0 }]}>
                  <FilterPicker
                    label={narrow ? 'Year' : 'Academic Year'}
                    value={academicYearId}
                    options={(metadata?.academicYears || []).map((year) => ({
                      value: year.id,
                      label: year.code,
                    }))}
                    onChange={(value) => {
                      setAcademicYearId(value);
                      setClassId('');
                      setSectionId('');
                    }}
                    sweepVariant="filter-year"
                    isDark={isDark}
                    embedded={embedded}
                    primaryAccent={primaryAccent}
                    narrow={narrow}
                    styles={styles}
                  />
                  <FilterPicker
                    label="Class"
                    value={classId}
                    options={classOptions}
                    onChange={(value) => {
                      setClassId(value);
                      setSectionId('');
                    }}
                    sweepVariant="filter-class"
                    isDark={isDark}
                    embedded={embedded}
                    primaryAccent={primaryAccent}
                    narrow={narrow}
                    styles={styles}
                  />
                  <FilterPicker
                    label="Section"
                    value={sectionId}
                    options={sectionOptions}
                    onChange={setSectionId}
                    sweepVariant="filter-section"
                    isDark={isDark}
                    embedded={embedded}
                    primaryAccent={primaryAccent}
                    narrow={narrow}
                    styles={styles}
                  />
                  <Pressable
                    {...qrSweep('status-active', isDark)}
                    onPress={() => {
                      void loadStudents(page);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Refresh active students"
                    style={[
                      styles.statusFilterChip,
                      isDark && {
                        backgroundColor: 'rgba(16,185,129,0.14)',
                        borderColor: 'rgba(16,185,129,0.34)',
                      },
                      webCursor,
                    ]}
                  >
                    {!narrow ? <View style={styles.activeDot} /> : null}
                    <Text
                      style={[
                        styles.statusFilterText,
                        isDark && { color: '#6EE7B7' },
                      ]}
                    >
                      {narrow ? 'Active' : 'Active students'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Quick-Jump Horizontal Class Chips */}
              {classOptions.length > 0 ? (
                <View style={[styles.quickChipsBar, { borderTopColor: borderCol }]}>
                  <Text style={[styles.quickChipsCaption, { color: mutedCol }]} numberOfLines={1}>
                    {narrow ? 'Class' : 'Quick class'}
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickChipsScroll}
                  >
                    <Pressable
                      {...qrSweep(classId ? 'chip-0' : 'chip-selected', isDark)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: !classId }}
                      onPress={() => {
                        setClassId('');
                        setSectionId('');
                      }}
                      style={[
                        styles.quickChip,
                        {
                          backgroundColor: !classId
                            ? selectedChipBg
                            : isDark
                              ? 'rgba(255,255,255,0.06)'
                              : '#F5EFFA',
                          borderColor: !classId ? primaryAccent : borderCol,
                        },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          { color: !classId ? '#FFFFFF' : strongCol },
                        ]}
                      >
                        All classes
                      </Text>
                    </Pressable>

                    {classOptions.map((cls, idx) => {
                      const active = classId === cls.value;
                      const chipVariant = (
                        idx % 3 === 0 ? 'chip-1' : idx % 3 === 1 ? 'chip-2' : 'chip-0'
                      ) as QrControlSweepVariant;
                      return (
                        <Pressable
                          key={cls.value}
                          {...qrSweep(active ? 'chip-selected' : chipVariant, isDark)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            setClassId(active ? '' : cls.value);
                            setSectionId('');
                          }}
                          style={[
                            styles.quickChip,
                            {
                              backgroundColor: active
                                ? selectedChipBg
                                : isDark
                                  ? 'rgba(255,255,255,0.06)'
                                  : '#FFFFFF',
                              borderColor: active ? primaryAccent : borderCol,
                            },
                            webCursor,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickChipText,
                              { color: active ? '#FFFFFF' : strongCol },
                            ]}
                          >
                            Class {cls.label}
                          </Text>
                        </Pressable>
                      );
                    })}

                    {hasActiveFilters ? (
                      <Pressable
                        {...qrSweep('btn-clear', isDark)}
                        onPress={clearFilters}
                        style={[
                          styles.quickChip,
                          {
                            backgroundColor: isDark ? 'rgba(220,38,38,0.16)' : '#FEF2F2',
                            borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA',
                          },
                          webCursor,
                        ]}
                      >
                        <Ionicons
                          name="close-circle-outline"
                          size={14}
                          color={isDark ? '#FCA5A5' : '#B91C1C'}
                        />
                        <Text
                          style={[
                            styles.quickChipText,
                            { color: isDark ? '#FCA5A5' : '#B91C1C' },
                          ]}
                        >
                          Reset filters
                        </Text>
                      </Pressable>
                    ) : null}
                  </ScrollView>
                </View>
              ) : null}
            </View>

            {/* Selection & Bulk Print Action Toolbar */}
            <View
              style={[
                styles.toolbarCard,
                { backgroundColor: panelBg, borderColor: borderCol },
              ]}
            >
              <View style={styles.toolbar}>
                <Pressable
                  {...qrSweep('btn-select-page', isDark)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: allSelected }}
                  onPress={selectAll}
                  style={[
                    styles.selectPillBtn,
                    {
                      backgroundColor: allSelected
                        ? schoolColorWithAlpha(primaryAccent, isDark ? 0.25 : 0.12)
                        : isDark
                          ? 'rgba(255,255,255,0.05)'
                          : '#FBF9FD',
                      borderColor: allSelected ? primaryAccent : borderCol,
                    },
                    webCursor,
                  ]}
                >
                  <Ionicons
                    name={allSelected ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={primaryAccent}
                  />
                  <Text style={[styles.selectAllText, { color: strongCol }]}>
                    Select page ({selectable.length})
                  </Text>
                </Pressable>

                {total > students.length ? (
                  <Pressable
                    {...qrSweep('btn-select-all', isDark)}
                    onPress={() => {
                      void selectAllMatching();
                    }}
                    style={[
                      styles.selectPillBtn,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FBF9FD',
                        borderColor: borderCol,
                      },
                      webCursor,
                    ]}
                  >
                    <Ionicons name="checkmark-done-outline" size={20} color={primaryAccent} />
                    <Text style={[styles.selectAllText, { color: strongCol }]}>
                      Select all ({total})
                    </Text>
                  </Pressable>
                ) : null}

                {selected.size > 0 ? (
                  <Pressable
                    {...qrSweep('btn-clear', isDark)}
                    onPress={() => setSelected(new Set())}
                    style={[
                      styles.selectPillBtn,
                      {
                        backgroundColor: isDark ? 'rgba(220,38,38,0.14)' : '#FEF2F2',
                        borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA',
                      },
                      webCursor,
                    ]}
                  >
                    <Ionicons
                      name="close-outline"
                      size={18}
                      color={isDark ? '#FCA5A5' : '#B91C1C'}
                    />
                    <Text
                      style={[
                        styles.selectAllText,
                        { color: isDark ? '#FCA5A5' : '#B91C1C' },
                      ]}
                    >
                      Clear ({selected.size})
                    </Text>
                  </Pressable>
                ) : null}

                <View style={styles.toolbarActions}>
                  <Pressable
                    {...qrSweep('btn-refresh', isDark)}
                    disabled={working}
                    onPress={() => {
                      void loadStudents(page);
                    }}
                    style={[
                      styles.iconToolbarButton,
                      !embedded && {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FBF9FD',
                        borderColor: borderCol,
                      },
                      webCursor,
                    ]}
                    accessibilityLabel="Refresh student list"
                  >
                    <Ionicons name="refresh-outline" size={19} color={primaryAccent} />
                  </Pressable>

                  <Pressable
                    {...qrSweep('btn-issue', isDark)}
                    accessibilityRole="button"
                    accessibilityLabel="Issue QR codes"
                    disabled={working || !canPrintSheet}
                    onPress={() => {
                      void bulkGenerate();
                    }}
                    style={[
                      styles.outlineButton,
                      !embedded && {
                        backgroundColor: isDark ? 'rgba(249,168,37,0.14)' : '#FFFBEB',
                        borderColor: canPrintSheet ? SCHOOL_CONFIG.theme.accent : borderCol,
                      },
                      !canPrintSheet && styles.disabledAction,
                      webCursor,
                    ]}
                  >
                    <Ionicons
                      name="qr-code-outline"
                      size={17}
                      color={
                        embedded
                          ? primaryAccent
                          : isDark
                            ? '#FDE68A'
                            : accountsPalette.ink
                      }
                    />
                    <Text
                      style={[
                        styles.outlineButtonText,
                        !embedded && {
                          color: isDark ? '#FDE68A' : accountsPalette.ink,
                        },
                      ]}
                    >
                      {narrow
                        ? 'Issue QR'
                        : selected.size
                          ? `Issue selected (${selected.size})`
                          : classId && sectionId
                            ? 'Issue this class'
                            : 'Issue QR codes'}
                    </Text>
                  </Pressable>

                  <Pressable
                    {...qrSweep('btn-download')}
                    accessibilityRole="button"
                    disabled={working || !canPrintSheet}
                    onPress={downloadA4}
                    style={[
                      styles.primaryAction,
                      !embedded && {
                        backgroundColor: accountsPalette.primary,
                        borderWidth: 1,
                        borderColor: SCHOOL_CONFIG.theme.accent,
                      },
                      !canPrintSheet && styles.disabledAction,
                      webCursor,
                    ]}
                  >
                    <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryActionText}>{narrow ? 'Download A4' : 'Download printable sheet'}</Text>
                  </Pressable>
                </View>
              </View>

              <View
                style={[
                  styles.readinessStrip,
                  {
                    backgroundColor: canPrintSheet
                      ? schoolColorWithAlpha(
                          SCHOOL_CONFIG.theme.accent,
                          isDark ? 0.14 : 0.12,
                        )
                      : isDark
                        ? 'rgba(255,255,255,0.04)'
                        : '#F8F5FC',
                    borderColor: canPrintSheet
                      ? schoolColorWithAlpha(SCHOOL_CONFIG.theme.accent, 0.45)
                      : borderCol,
                  },
                ]}
              >
                <Ionicons
                  name={canPrintSheet ? 'print-outline' : 'information-circle-outline'}
                  size={16}
                  color={
                    canPrintSheet
                      ? isDark
                        ? '#FDE68A'
                        : accountsPalette.ink
                      : mutedCol
                  }
                />
                <Text
                  style={[
                    styles.toolbarHint,
                    {
                      color: canPrintSheet
                        ? isDark
                          ? '#FDE68A'
                          : accountsPalette.ink
                        : mutedCol,
                      fontWeight: canPrintSheet ? '700' : '500',
                    },
                  ]}
                >
                  {selected.size
                    ? `${selected.size} selected · ${LOGIN_QR_CARDS_PER_PAGE} cards per A4 page`
                    : classId && sectionId
                      ? `Print cards for configured students in Class ${classLabel || ''} · ${sectionLabel || ''}`
                      : `${visibleStudents.length} of ${total} shown · Select students or pick a class and section.`}
                </Text>
              </View>
            </View>

            {toastMessage ? (
              <View
                style={[
                  styles.toastBanner,
                  {
                    backgroundColor: isDark ? 'rgba(16,185,129,0.18)' : '#ECFDF5',
                    borderColor: isDark ? 'rgba(16,185,129,0.4)' : '#A7F3D0',
                  },
                ]}
              >
                <Ionicons name="checkmark-circle" size={18} color="#059669" />
                <Text
                  style={[
                    styles.toastBannerText,
                    { color: isDark ? '#6EE7B7' : '#065F46' },
                  ]}
                >
                  {toastMessage}
                </Text>
                <Pressable onPress={() => setToastMessage('')} hitSlop={8} style={webCursor}>
                  <Ionicons name="close" size={16} color={isDark ? '#6EE7B7' : '#065F46'} />
                </Pressable>
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color="#B91C1C" />
                <Text style={styles.errorBannerText}>{error}</Text>
                <Pressable
                  onPress={() => {
                    void loadStudents(page);
                  }}
                  style={webCursor}
                >
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              </View>
            ) : null}

            {working ? (
              <View style={styles.workingBanner}>
                <ActivityIndicator size="small" color={primaryAccent} />
                <Text style={[styles.workingText, { color: primaryAccent }]}>
                  Preparing login QR cards…
                </Text>
              </View>
            ) : null}

            {isWide && visibleStudents.length > 0 ? (
              <View
                style={[
                  styles.tableHeader,
                  !embedded && {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#EFEAF5',
                    borderColor: borderCol,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text style={[styles.headerCell, { width: 42, color: mutedCol }]}>PICK</Text>
                <Text style={[styles.headerCell, { flex: 2.1, color: mutedCol }]}>STUDENT</Text>
                <Text style={[styles.headerCell, { flex: 1.7, color: mutedCol }]}>
                  CLASS & QR STATUS
                </Text>
                <Text style={[styles.headerCell, { width: 132, textAlign: 'right', color: mutedCol }]}>
                  ACTION
                </Text>
              </View>
            ) : null}

            {loading ? <StudentQrSkeleton isDark={isDark} wide={isWide} /> : null}
          </>
        }
        ListEmptyComponent={
          !loading ? (
            <View
              style={[
                styles.empty,
                { backgroundColor: panelBg, borderColor: borderCol },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: schoolColorWithAlpha(primaryAccent, isDark ? 0.2 : 0.1) },
                ]}
              >
                <Ionicons name="qr-code-outline" size={30} color={primaryAccent} />
              </View>
              <Text style={[styles.emptyTitle, { color: strongCol }]}>
                {statusFilter !== 'all'
                  ? 'No students match this QR status'
                  : 'No active students found'}
              </Text>
              <Text style={[styles.muted, { color: mutedCol }]}>
                {statusFilter !== 'all'
                  ? 'Try switching back to All or pick another page/filter.'
                  : 'Try adjusting your class, section, academic year, or search text.'}
              </Text>
              {hasActiveFilters ? (
                <Pressable
                  {...qrSweep('btn-clear', isDark)}
                  onPress={clearFilters}
                  style={[styles.emptyResetBtn, webCursor]}
                >
                  <Ionicons name="refresh-outline" size={16} color={primaryAccent} />
                  <Text style={[styles.emptyResetText, { color: primaryAccent }]}>
                    Clear filters & show all
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null
        }
        ListFooterComponent={
          !loading ? (
            <View style={styles.pagination}>
              <Text style={[styles.footerNote, { color: mutedCol }]}>
                {total} active students · Page {page} of {totalPages} · {academicYearLabel}
              </Text>
              {totalPages > 1 ? (
                <View style={styles.pagerRow}>
                  <Pressable
                    {...qrSweep('btn-pager-prev', isDark)}
                    disabled={page <= 1 || working}
                    onPress={() => {
                      void loadStudents(page - 1);
                    }}
                    style={[
                      styles.pagerButton,
                      !embedded && { backgroundColor: panelBg, borderColor: borderCol, borderWidth: 1 },
                      page <= 1 && styles.pagerDisabled,
                      webCursor,
                    ]}
                  >
                    <Ionicons name="chevron-back" size={16} color={primaryAccent} />
                    <Text style={[styles.pagerText, { color: primaryAccent }]}>Previous</Text>
                  </Pressable>
                  <Pressable
                    {...qrSweep('btn-pager-next', isDark)}
                    disabled={page >= totalPages || working}
                    onPress={() => {
                      void loadStudents(page + 1);
                    }}
                    style={[
                      styles.pagerButton,
                      !embedded && { backgroundColor: panelBg, borderColor: borderCol, borderWidth: 1 },
                      page >= totalPages && styles.pagerDisabled,
                      webCursor,
                    ]}
                  >
                    <Text style={[styles.pagerText, { color: primaryAccent }]}>Next</Text>
                    <Ionicons name="chevron-forward" size={16} color={primaryAccent} />
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null
        }
      />

      {/* Sticky Thumb-Zone Bar on Narrow Screens when students are selected */}
      {!isWide && selected.size > 0 ? (
        <View
          style={[
            styles.mobileBottomBar,
            {
              backgroundColor: isDark ? 'rgba(36,29,44,0.96)' : 'rgba(255,255,255,0.96)',
              borderColor: SCHOOL_CONFIG.theme.accent,
            },
          ]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.mobileBarCount, { color: strongCol }]} numberOfLines={1}>
              {selected.size} selected
            </Text>
            <Text style={[styles.mobileBarSub, { color: mutedCol }]} numberOfLines={1}>
              {selectedSheetPages} A4 {selectedSheetPages === 1 ? 'page' : 'pages'}
            </Text>
          </View>
          <Pressable
            {...qrSweep('btn-issue', isDark)}
            disabled={working}
            onPress={() => {
              void bulkGenerate();
            }}
            style={[
              styles.mobileBarBtnSecondary,
              { borderColor: SCHOOL_CONFIG.theme.accent },
            ]}
          >
            <Text style={[styles.mobileBarBtnText, { color: isDark ? '#FDE68A' : accountsPalette.ink }]}>
              Issue
            </Text>
          </Pressable>
          <Pressable
            {...qrSweep('btn-download')}
            disabled={working}
            onPress={downloadA4}
            style={[
              styles.mobileBarBtnPrimary,
              { backgroundColor: accountsPalette.primary },
            ]}
          >
            <Ionicons name="download-outline" size={16} color="#FFFFFF" />
            <Text style={styles.mobileBarBtnPrimaryText}>{embedded ? 'Print A4' : 'Download A4'}</Text>
          </Pressable>
        </View>
      ) : null}

      <StudentQrPreviewModal
        credential={preview}
        school={brandedSchool}
        academicYear={academicYearLabel}
        isDark={isDark}
        embedded={embedded}
        primaryAccent={primaryAccent}
        onClose={() => setPreview(null)}
        onRegenerated={(next) => {
          storeIssued([next]);
          setPreview(next);
          void loadStudents(page);
        }}
        onToast={showToast}
      />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: 18,
    paddingBottom: 48,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
  },
  contentWithBottomBar: {
    paddingBottom: 110,
  },
  center: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  muted: { color: '#64748B', fontSize: 13, textAlign: 'center' },
  darkText: { color: '#F8FAFC' },
  darkCard: { backgroundColor: '#121827', borderColor: '#263044' },

  /* Preserved hero classes for Library (embedded) & useStaffQrStyles */
  hero: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: '#6D28D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { color: '#0F172A', fontSize: 19, fontWeight: '800' },
  heroCopy: { color: '#64748B', fontSize: 13, lineHeight: 19, marginTop: 3 },
  securityBadge: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  securityBadgeText: { color: '#166534', fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },

  /* School Ribbon Hero (Accounts / Admin) */
  schoolHero: {
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    gap: 14,
    borderBottomWidth: 3,
    borderBottomColor: SCHOOL_CONFIG.theme.accent,
  },
  schoolHeroWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 20,
  },
  schoolHeroMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  schoolHeroBadge: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  schoolHeroEyebrow: {
    color: SCHOOL_CONFIG.theme.ribbonTagline,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  schoolHeroTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  schoolHeroSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 3,
  },
  schoolHeroRight: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  heroPrivacyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
  },
  heroPrivacyChipText: {
    color: '#065F46',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  heroCountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(61,18,102,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,224,130,0.4)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  heroCountChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  /* Status KPI Cards */
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    minWidth: 150,
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: 13,
    gap: 4,
  },
  statCardHalf: {
    minWidth: '47%',
  },
  statTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statCount: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  statSub: {
    fontSize: 11,
    fontWeight: '500',
  },

  /* Filters */
  filters: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
  },
  filtersTopWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  searchBox: {
    flex: 1.3,
    minWidth: 230,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    paddingHorizontal: 13,
  },
  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    minHeight: 44,
    outlineStyle: 'none',
  } as never,
  clearInputBtn: {
    padding: 4,
  },
  filterRow: {
    flex: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginTop: 10,
  },
  filterField: {
    minWidth: 120,
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    justifyContent: 'center',
  },
  filterLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  filterValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  filterValue: {
    flex: 1,
    color: '#1E293B',
    fontWeight: '700',
    fontSize: 13,
  },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10B981' },
  statusFilterChip: {
    minWidth: 138,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  statusFilterText: { color: '#065F46', fontSize: 12, fontWeight: '800' },

  quickChipsBar: {
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickChipsCaption: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  quickChipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickChip: {
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
  },

  /* Toolbar */
  toolbarCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    marginBottom: 14,
    gap: 10,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectPillBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  selectAllText: { fontWeight: '700', fontSize: 13 },
  toolbarActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconToolbarButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  outlineButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
  },
  outlineButtonText: { color: '#5B21B6', fontSize: 13, fontWeight: '800' },
  primaryAction: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#6D28D9',
  },
  primaryActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  disabledAction: { opacity: 0.45 },
  readinessStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  toolbarHint: { flex: 1, fontSize: 12, lineHeight: 17 },

  toastBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 10,
  },
  toastBannerText: { flex: 1, fontSize: 13, fontWeight: '700' },

  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    marginBottom: 10,
  },
  headerCell: { color: '#64748B', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },

  /* Compatibility keys retained for useStaffQrStyles */
  studentRow: {
    minHeight: 72,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  studentCard: { borderRadius: 16, marginBottom: 10, flexWrap: 'wrap' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#6D28D9', fontWeight: '900' },
  rowAction: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: '#F5F3FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },

  errorBanner: {
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  errorBannerText: { color: '#991B1B', flex: 1, fontSize: 13 },
  retryText: { color: '#B91C1C', fontWeight: '900' },
  workingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: '#F5F3FF',
  },
  workingText: { color: '#5B21B6', fontWeight: '700', fontSize: 13 },

  empty: {
    minHeight: 230,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: '#1E293B', fontSize: 17, fontWeight: '800' },
  emptyResetBtn: {
    marginTop: 4,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  emptyResetText: {
    fontSize: 13,
    fontWeight: '700',
  },

  footerNote: { textAlign: 'center', color: '#94A3B8', fontSize: 12, marginTop: 14 },
  pagination: { alignItems: 'center', gap: 10, marginTop: 6 },
  pagerRow: { flexDirection: 'row', gap: 10 },
  pagerButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#F5F3FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pagerDisabled: { opacity: 0.45 },
  pagerText: { color: '#5B21B6', fontWeight: '800', fontSize: 13 },

  /* Picker Modal */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 24, 0.58)',
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 2,
    borderBottomColor: SCHOOL_CONFIG.theme.accent,
  },
  pickerHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  pickerCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerTitle: { color: '#0F172A', fontSize: 18, fontWeight: '800', marginBottom: 10 },
  pickerList: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  pickerListContent: { padding: 10, gap: 4 },
  pickerOption: {
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderBottomWidth: 1,
  },
  pickerOptionActive: { backgroundColor: '#F5F3FF' },
  pickerOptionText: { color: '#475569', fontSize: 14, fontWeight: '600' },
  pickerOptionTextActive: { color: '#5B21B6', fontWeight: '800' },

  /* Additional compatibility keys for useStaffQrStyles */
  previewCard: { borderRadius: 24, backgroundColor: '#FFFFFF' },
  qrPreviewWrap: { backgroundColor: '#FFFFFF' },
  previewSchool: { color: '#0F172A' },
  previewScanHint: { color: '#6D28D9' },
  previewLogo: { width: 50, height: 50 },
  secondaryButton: { borderRadius: 14, backgroundColor: '#FAF9FF' },
  iconButton: { borderRadius: 14, backgroundColor: '#F1F5F9' },
  primaryPreviewButton: { borderRadius: 14, backgroundColor: '#6D28D9' },
  busyOverlay: { backgroundColor: 'rgba(255,255,255,0.85)' },

  /* Mobile thumb-zone bottom bar */
  mobileBottomBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...Platform.select({
      web: { boxShadow: '0 14px 36px rgba(61,18,102,0.22)' } as object,
      default: { elevation: 6 },
    }),
  },
  mobileBarCount: { fontSize: 13, fontWeight: '800' },
  mobileBarSub: { fontSize: 11, fontWeight: '500' },
  mobileBarBtnSecondary: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileBarBtnText: { fontSize: 13, fontWeight: '800' },
  mobileBarBtnPrimary: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mobileBarBtnPrimaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});

const managementStyles = {
  ...baseStyles,
  ...StyleSheet.create({
    content: { ...baseStyles.content, paddingHorizontal: 14, paddingTop: 9, maxWidth: 1440 },
    schoolHero: { ...baseStyles.schoolHero, borderRadius: 14, padding: 9, marginBottom: 7, gap: 7 },
    schoolHeroWide: { ...baseStyles.schoolHeroWide, paddingHorizontal: 11, paddingVertical: 9 },
    schoolHeroMain: { ...baseStyles.schoolHeroMain, gap: 8 },
    schoolHeroBadge: { ...baseStyles.schoolHeroBadge, width: 38, height: 38, borderRadius: 10 },
    schoolHeroTitle: { ...baseStyles.schoolHeroTitle, fontSize: 17, marginTop: 1 },
    schoolHeroEyebrow: { ...baseStyles.schoolHeroEyebrow, letterSpacing: 0.25 },
    schoolHeroSubtitle: { ...baseStyles.schoolHeroSubtitle, fontSize: 12, lineHeight: 16, marginTop: 2 },
    schoolHeroRight: { ...baseStyles.schoolHeroRight, gap: 5 },
    heroPrivacyChip: { ...baseStyles.heroPrivacyChip, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4 },
    heroPrivacyChipText: { ...baseStyles.heroPrivacyChipText, fontWeight: '700', letterSpacing: 0.1 },
    heroCountChip: { ...baseStyles.heroCountChip, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4 },
    heroCountChipText: { ...baseStyles.heroCountChipText, fontSize: 11 },

    statsGrid: { ...baseStyles.statsGrid, gap: 6, marginBottom: 7 },
    statCard: { ...baseStyles.statCard, minWidth: 120, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 5, gap: 1 },
    statCardHalf: { minWidth: '47%' },
    statTopRow: { ...baseStyles.statTopRow, marginBottom: 2 },
    statIconWrap: { ...baseStyles.statIconWrap, width: 24, height: 24, borderRadius: 6 },
    statCount: { ...baseStyles.statCount, fontSize: 18 },
    statLabel: { ...baseStyles.statLabel, fontSize: 12 },
    statSub: { ...baseStyles.statSub, fontSize: 10 },

    filters: { ...baseStyles.filters, borderRadius: 12, padding: 7, marginBottom: 7 },
    filtersTopWide: { ...baseStyles.filtersTopWide, gap: 7 },
    searchBox: { ...baseStyles.searchBox, minWidth: 0, minHeight: 40, borderRadius: 8, gap: 6, paddingHorizontal: 8 },
    searchInput: { flex: 1, color: '#0F172A', minWidth: 0, minHeight: 38, fontSize: 13, outlineStyle: 'none' } as never,
    filterRow: { ...baseStyles.filterRow, gap: 5, marginTop: 5 },
    filterField: { ...baseStyles.filterField, minWidth: 70, minHeight: 40, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
    filterLabel: { ...baseStyles.filterLabel, fontSize: 9, letterSpacing: 0.2 },
    filterValue: { ...baseStyles.filterValue, fontSize: 12 },
    statusFilterChip: { ...baseStyles.statusFilterChip, minWidth: 0, minHeight: 40, paddingHorizontal: 6, gap: 4, borderRadius: 8 },
    statusFilterText: { ...baseStyles.statusFilterText, fontSize: 11 },
    quickChipsBar: { ...baseStyles.quickChipsBar, gap: 6, marginTop: 6, paddingTop: 5 },
    quickChipsScroll: { ...baseStyles.quickChipsScroll, gap: 5 },
    quickChip: { ...baseStyles.quickChip, minHeight: 32, borderRadius: 8, paddingHorizontal: 7 },

    toolbarCard: { ...baseStyles.toolbarCard, borderRadius: 12, padding: 7, marginBottom: 7, gap: 6 },
    toolbar: { ...baseStyles.toolbar, gap: 5 },
    toolbarActions: { ...baseStyles.toolbarActions, maxWidth: '100%', justifyContent: 'flex-end', gap: 5 },
    iconToolbarButton: { ...baseStyles.iconToolbarButton, width: 40, height: 40, borderRadius: 8 },
    selectPillBtn: { ...baseStyles.selectPillBtn, minHeight: 40, paddingHorizontal: 8, borderRadius: 8, gap: 5 },
    outlineButton: { ...baseStyles.outlineButton, minHeight: 40, paddingHorizontal: 8, borderRadius: 8, gap: 5 },
    primaryAction: { ...baseStyles.primaryAction, minHeight: 40, paddingHorizontal: 8, borderRadius: 8, gap: 5 },
    outlineButtonText: { ...baseStyles.outlineButtonText, fontSize: 12 },
    primaryActionText: { ...baseStyles.primaryActionText, fontSize: 12 },
    readinessStrip: { ...baseStyles.readinessStrip, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 5, gap: 6 },
    tableHeader: { ...baseStyles.tableHeader, paddingVertical: 6, borderRadius: 8, marginBottom: 5 },
    mobileBottomBar: {
      ...baseStyles.mobileBottomBar,
      left: 10,
      right: 10,
      bottom: 10,
      borderRadius: 12,
      paddingHorizontal: 9,
      paddingVertical: 7,
      gap: 6,
    },
    mobileBarBtnSecondary: { ...baseStyles.mobileBarBtnSecondary, borderRadius: 8, paddingHorizontal: 9 },
    mobileBarBtnPrimary: { ...baseStyles.mobileBarBtnPrimary, borderRadius: 8, paddingHorizontal: 10 },
  }),
};
