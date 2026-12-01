import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminHeader from '../../src/components/AdminHeader';
import { useTheme } from '../../src/hooks/useTheme';
import {
  curriculumCommandCenterService,
  CommandFilterOptions,
  ExecutiveOverview,
  TeacherExecutionData,
  MatrixEngineData,
  AcademicExceptionItem,
  PilotRecommendationItem,
  DrilldownNode,
} from '../../src/services/curriculumCommandCenterService';

type TabKey = 'overview' | 'matrix' | 'teachers' | 'exceptions' | 'pilot' | 'drilldown';

const STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  ON_TRACK: { bg: 'rgba(16, 185, 129, 0.12)', text: '#10B981', border: '#10B981' },
  WATCH: { bg: 'rgba(245, 158, 11, 0.12)', text: '#F59E0B', border: '#F59E0B' },
  DELAYED: { bg: 'rgba(249, 115, 22, 0.12)', text: '#F97316', border: '#F97316' },
  CRITICAL: { bg: 'rgba(239, 68, 68, 0.12)', text: '#EF4444', border: '#EF4444' },
  MASTERED: { bg: 'rgba(16, 185, 129, 0.12)', text: '#10B981', border: '#10B981' },
  DEVELOPING: { bg: 'rgba(59, 130, 246, 0.12)', text: '#3B82F6', border: '#3B82F6' },
  NEEDS_INTERVENTION: { bg: 'rgba(245, 158, 11, 0.12)', text: '#F59E0B', border: '#F59E0B' },
  NO_DATA: { bg: 'rgba(148, 163, 184, 0.12)', text: '#94A3B8', border: '#94A3B8' },
  ACTIVE: { bg: 'rgba(239, 68, 68, 0.12)', text: '#EF4444', border: '#EF4444' },
  ACKNOWLEDGED: { bg: 'rgba(59, 130, 246, 0.12)', text: '#3B82F6', border: '#3B82F6' },
  SNOOZED: { bg: 'rgba(148, 163, 184, 0.12)', text: '#94A3B8', border: '#94A3B8' },
  RESOLVED: { bg: 'rgba(16, 185, 129, 0.12)', text: '#10B981', border: '#10B981' },
  PROPOSED: { bg: 'rgba(139, 92, 246, 0.12)', text: '#8B5CF6', border: '#8B5CF6' },
  APPROVED: { bg: 'rgba(16, 185, 129, 0.12)', text: '#10B981', border: '#10B981' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.12)', text: '#EF4444', border: '#EF4444' },
};

export default function ManagementCurriculumCommandCenter() {
  const router = useRouter();
  const { isDark } = useTheme();

  // State
  const [filterOptions, setFilterOptions] = useState<CommandFilterOptions | null>(null);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedTeacher, setSelectedTeacher] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tab Data
  const [overview, setOverview] = useState<ExecutiveOverview | null>(null);
  const [teacherData, setTeacherData] = useState<TeacherExecutionData | null>(null);
  const [matrixData, setMatrixData] = useState<MatrixEngineData | null>(null);
  const [exceptions, setExceptions] = useState<AcademicExceptionItem[]>([]);
  const [exceptionFilter, setExceptionFilter] = useState<string>('ACTIVE');
  const [recommendations, setRecommendations] = useState<PilotRecommendationItem[]>([]);
  const [drilldownNodes, setDrilldownNodes] = useState<DrilldownNode[]>([]);
  const [selectedDrillNode, setSelectedDrillNode] = useState<DrilldownNode | null>(null);

  // Resolution Modal State
  const [resolvingExceptionId, setResolvingExceptionId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolving, setResolving] = useState(false);

  // Recommendation Review Modal
  const [reviewingRec, setReviewingRec] = useState<PilotRecommendationItem | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVED' | 'REJECTED' | 'SNOOZED' | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Tooltip Dialog
  const [activeTooltip, setActiveTooltip] = useState<{ title: string; content: string } | null>(null);

  const styles = useMemo(() => getStyles(isDark), [isDark]);

  // Load Filters on Mount
  useEffect(() => {
    async function initFilters() {
      try {
        const opts = await curriculumCommandCenterService.getFilterOptions();
        setFilterOptions(opts);
        setSelectedYear(opts.defaults.academic_year_id);
        setSelectedTerm(opts.defaults.term_id);
      } catch (err: any) {
        console.error('Failed to load filter options:', err);
      }
    }
    initFilters();
  }, []);

  // Filter Payload Builder
  const currentFilters = useMemo(() => ({
    academic_year_id: selectedYear || undefined,
    term_id: selectedTerm || undefined,
    class_id: selectedClass || undefined,
    section_id: selectedSection || undefined,
    subject_id: selectedSubject || undefined,
    teacher_id: selectedTeacher || undefined,
  }), [selectedYear, selectedTerm, selectedClass, selectedSection, selectedSubject, selectedTeacher]);

  // Load Dashboard Data
  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, tea, mat, exc, rec, drill] = await Promise.all([
        curriculumCommandCenterService.getExecutiveOverview(currentFilters),
        curriculumCommandCenterService.getTeachers(currentFilters),
        curriculumCommandCenterService.getMatrix(currentFilters),
        curriculumCommandCenterService.getExceptions({ ...currentFilters, status: exceptionFilter === 'ALL' ? undefined : exceptionFilter }),
        curriculumCommandCenterService.getRecommendations({ ...currentFilters }),
        curriculumCommandCenterService.getDrilldown(currentFilters),
      ]);

      setOverview(ov);
      setTeacherData(tea);
      setMatrixData(mat);
      setExceptions(exc.items || []);
      setRecommendations(rec.recommendations || []);
      setDrilldownNodes(drill || []);
    } catch (err: any) {
      console.error('Failed loading curriculum command center data:', err);
      setErrorMsg(err.message || 'Error loading dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [currentFilters, exceptionFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Exception Lifecycle Actions
  const handleExceptionAction = async (id: string, action: 'ACKNOWLEDGE' | 'SNOOZE' | 'RESOLVE', notes?: string) => {
    try {
      await curriculumCommandCenterService.takeExceptionAction(id, action, notes);
      Alert.alert('Success', `Exception marked as ${action.toLowerCase()}d.`);
      setResolvingExceptionId(null);
      setResolutionNote('');
      loadData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update exception.');
    }
  };

  // Handle Pilot Recommendation Review
  const handleRecommendationReview = async () => {
    if (!reviewingRec || !reviewAction) return;
    setSubmittingReview(true);
    try {
      await curriculumCommandCenterService.reviewRecommendation(
        reviewingRec.id,
        reviewAction,
        reviewFeedback
      );
      Alert.alert('Decision Recorded', `Recommendation marked as ${reviewAction}.`);
      setReviewingRec(null);
      setReviewAction(null);
      setReviewFeedback('');
      loadData();
    } catch (err: any) {
      Alert.alert('Review Error', err.message || 'Failed to record decision.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <View style={styles.root}>
      <AdminHeader
        title="Curriculum Command Center"
        showBackButton
        rightAction={{
          icon: 'refresh-outline',
          onPress: loadData,
        }}
      />

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadData();
              setRefreshing(false);
            }}
          />
        }
      >
        {/* HERO TITLE & SUBTITLE */}
        <View style={styles.heroSection}>
          <View style={styles.heroBadge}>
            <Ionicons name="shield-checkmark" size={14} color="#6366F1" />
            <Text style={styles.heroBadgeText}>NEXMAXX ACADEMIC COMMAND & OPERATIONS</Text>
          </View>
          <Text style={styles.heroTitle}>Academic Operations Command Center</Text>
          <Text style={styles.heroSubtitle}>
            Single operational source of truth: weighted coverage, capacity-aware pacing, teacher execution, student mastery, and deterministic intervention.
          </Text>
        </View>

        {/* CASCADING FILTER BAR */}
        <View style={styles.filterCard}>
          <View style={styles.filterHeaderRow}>
            <View style={styles.filterHeaderLeft}>
              <Ionicons name="filter" size={18} color="#6366F1" />
              <Text style={styles.filterCardTitle}>Scope & Taxonomy Filters</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setSelectedClass(null);
                setSelectedSection(null);
                setSelectedSubject(null);
                setSelectedTeacher(null);
              }}
              style={styles.resetFilterButton}
            >
              <Text style={styles.resetFilterText}>Reset Scope</Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {/* Year selector */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Year</Text>
              <View style={styles.pillContainer}>
                {filterOptions?.academic_years.map((y) => (
                  <TouchableOpacity
                    key={y.id}
                    style={[styles.filterPill, selectedYear === y.id && styles.filterPillActive]}
                    onPress={() => setSelectedYear(y.id)}
                  >
                    <Text style={[styles.filterPillText, selectedYear === y.id && styles.filterPillTextActive]}>
                      {y.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Term selector */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Term</Text>
              <View style={styles.pillContainer}>
                {filterOptions?.terms.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.filterPill, selectedTerm === t.id && styles.filterPillActive]}
                    onPress={() => setSelectedTerm(t.id)}
                  >
                    <Text style={[styles.filterPillText, selectedTerm === t.id && styles.filterPillTextActive]}>
                      {t.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Class selector */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Grade / Class</Text>
              <View style={styles.pillContainer}>
                <TouchableOpacity
                  style={[styles.filterPill, !selectedClass && styles.filterPillActive]}
                  onPress={() => { setSelectedClass(null); setSelectedSection(null); }}
                >
                  <Text style={[styles.filterPillText, !selectedClass && styles.filterPillTextActive]}>All Classes</Text>
                </TouchableOpacity>
                {filterOptions?.classes.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.filterPill, selectedClass === c.id && styles.filterPillActive]}
                    onPress={() => { setSelectedClass(c.id); setSelectedSection(null); }}
                  >
                    <Text style={[styles.filterPillText, selectedClass === c.id && styles.filterPillTextActive]}>
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Subject selector */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Subject</Text>
              <View style={styles.pillContainer}>
                <TouchableOpacity
                  style={[styles.filterPill, !selectedSubject && styles.filterPillActive]}
                  onPress={() => setSelectedSubject(null)}
                >
                  <Text style={[styles.filterPillText, !selectedSubject && styles.filterPillTextActive]}>All Subjects</Text>
                </TouchableOpacity>
                {filterOptions?.subjects.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.filterPill, selectedSubject === s.id && styles.filterPillActive]}
                    onPress={() => setSelectedSubject(s.id)}
                  >
                    <Text style={[styles.filterPillText, selectedSubject === s.id && styles.filterPillTextActive]}>
                      {s.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>

        {/* LOADING INDICATOR */}
        {loading && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator size="small" color="#6366F1" />
            <Text style={styles.loadingText}>Synchronizing Academic Telemetry & Matrix...</Text>
          </View>
        )}

        {/* ERROR STATE */}
        {errorMsg && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={24} color="#EF4444" />
            <Text style={styles.errorText}>{errorMsg}</Text>
            <TouchableOpacity onPress={loadData} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* EXECUTIVE 4-KPI STRIP */}
        <View style={styles.kpiGrid}>
          {/* 1. CURRICULUM COVERAGE */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiHeaderRow}>
              <Text style={styles.kpiTitle}>Curriculum Coverage</Text>
              <TouchableOpacity
                onPress={() =>
                  setActiveTooltip({
                    title: 'Curriculum Coverage Weighting',
                    content: overview?.coverage.tooltip || 'Weighted completion of objectives, lessons, and chapters.',
                  })
                }
              >
                <Ionicons name="information-circle-outline" size={18} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={styles.kpiValueRow}>
              <Text style={styles.kpiMainNumber}>{overview?.coverage.actual ?? 0}%</Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: STATUS_COLORS[overview?.coverage.status || 'NO_DATA']?.bg },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: STATUS_COLORS[overview?.coverage.status || 'NO_DATA']?.text },
                  ]}
                >
                  {overview?.coverage.status?.replace('_', ' ')}
                </Text>
              </View>
            </View>

            <Text style={styles.kpiSub}>
              Expected {overview?.coverage.expected ?? 0}% ·{' '}
              <Text
                style={{
                  color: (overview?.coverage.variance ?? 0) < 0 ? '#EF4444' : '#10B981',
                  fontWeight: '600',
                }}
              >
                {(overview?.coverage.variance ?? 0) >= 0 ? '+' : ''}
                {overview?.coverage.variance ?? 0}% variance
              </Text>
            </Text>

            <View style={styles.kpiDetailRow}>
              <Text style={styles.kpiDetailItem}>
                Lessons: {overview?.coverage.completed_lessons}/{overview?.coverage.total_lessons}
              </Text>
              <Text style={styles.kpiDetailItem}>
                Objectives: {overview?.coverage.completed_objectives}/{overview?.coverage.total_objectives}
              </Text>
            </View>
          </View>

          {/* 2. PACING HEALTH */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiHeaderRow}>
              <Text style={styles.kpiTitle}>Pacing Health</Text>
              <TouchableOpacity
                onPress={() =>
                  setActiveTooltip({
                    title: 'Pacing Health Velocity',
                    content: overview?.pacing.tooltip || 'Teaching capacity adjusted vs holiday calendar.',
                  })
                }
              >
                <Ionicons name="information-circle-outline" size={18} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={styles.kpiValueRow}>
              <Text style={styles.kpiMainNumber}>{overview?.pacing.health_score ?? 0}</Text>
              <Text style={styles.kpiUnit}>/100</Text>
            </View>

            <Text style={styles.kpiSub}>
              {overview?.pacing.classes_behind ?? 0} classes behind target pacing
            </Text>

            <View style={styles.kpiDistributionRow}>
              <View style={styles.distPill}>
                <View style={[styles.distDot, { backgroundColor: '#10B981' }]} />
                <Text style={styles.distText}>{overview?.pacing.distribution.on_track ?? 0} On Track</Text>
              </View>
              <View style={styles.distPill}>
                <View style={[styles.distDot, { backgroundColor: '#F59E0B' }]} />
                <Text style={styles.distText}>{overview?.pacing.distribution.watch ?? 0} Watch</Text>
              </View>
              <View style={styles.distPill}>
                <View style={[styles.distDot, { backgroundColor: '#EF4444' }]} />
                <Text style={styles.distText}>{overview?.pacing.distribution.critical ?? 0} Critical</Text>
              </View>
            </View>
          </View>

          {/* 3. TEACHER EXECUTION SCORE */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiHeaderRow}>
              <Text style={styles.kpiTitle}>Teacher Execution</Text>
              <TouchableOpacity
                onPress={() =>
                  setActiveTooltip({
                    title: 'Explainable Execution Score Breakdown',
                    content: overview?.teacher_execution.tooltip || 'Weighted sum of 7 operational components.',
                  })
                }
              >
                <Ionicons name="information-circle-outline" size={18} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={styles.kpiValueRow}>
              <Text style={styles.kpiMainNumber}>
                {overview?.teacher_execution.completion_score ?? 0}%
              </Text>
              <View style={styles.activeTeacherChip}>
                <Ionicons name="people-outline" size={14} color="#6366F1" />
                <Text style={styles.activeTeacherText}>
                  {overview?.teacher_execution.total_teachers ?? 0} Staff
                </Text>
              </View>
            </View>

            <Text style={styles.kpiSub}>School-wide execution composite</Text>

            <View style={styles.kpiDetailRow}>
              <View style={styles.warningItem}>
                <Ionicons name="alert-circle-outline" size={14} color="#EF4444" />
                <Text style={styles.warningText}>
                  {overview?.teacher_execution.overdue_lessons ?? 0} Overdue Lessons
                </Text>
              </View>
              <View style={styles.warningItem}>
                <Ionicons name="time-outline" size={14} color="#F59E0B" />
                <Text style={styles.warningText}>
                  {overview?.teacher_execution.pending_evaluations ?? 0} Pending Evals
                </Text>
              </View>
            </View>
          </View>

          {/* 4. STUDENT MASTERY INTELLIGENCE */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiHeaderRow}>
              <Text style={styles.kpiTitle}>Student Mastery Intelligence</Text>
              <TouchableOpacity
                onPress={() =>
                  setActiveTooltip({
                    title: 'NEXMAXX Mastery Engine',
                    content: overview?.mastery.tooltip || 'Multi-signal student competency evaluation.',
                  })
                }
              >
                <Ionicons name="information-circle-outline" size={18} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={styles.kpiValueRow}>
              <Text style={styles.kpiMainNumber}>
                {overview?.mastery.overall !== null ? `${overview?.mastery.overall}%` : 'NO DATA'}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: STATUS_COLORS[overview?.mastery.band || 'NO_DATA']?.bg },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: STATUS_COLORS[overview?.mastery.band || 'NO_DATA']?.text },
                  ]}
                >
                  {overview?.mastery.band?.replace('_', ' ')}
                </Text>
              </View>
            </View>

            <Text style={styles.kpiSub}>
              {overview?.mastery.critical_gaps ?? 0} critical competency gaps identified
            </Text>

            <View style={styles.kpiDistributionRow}>
              <Text style={styles.distText}>
                Mastered: {overview?.mastery.distribution.mastered ?? 0} · Dev:{' '}
                {overview?.mastery.distribution.developing ?? 0} · Crit:{' '}
                {overview?.mastery.distribution.critical ?? 0}
              </Text>
            </View>
          </View>
        </View>

        {/* OPERATIONAL NAVIGATION TABS */}
        <View style={styles.tabBar}>
          {[
            { key: 'overview', label: 'Overview & Matrix', icon: 'grid-outline' },
            { key: 'teachers', label: 'Teacher Leaderboard', icon: 'ribbon-outline' },
            { key: 'exceptions', label: `Exceptions (${overview?.exceptions.total_active ?? 0})`, icon: 'warning-outline' },
            { key: 'pilot', label: 'NEXMAXX Pilot', icon: 'sparkles-outline' },
            { key: 'drilldown', label: 'Drilldown', icon: 'git-branch-outline' },
          ].map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabButton, activeTab === tab.key && styles.tabButtonActive]}
              onPress={() => setActiveTab(tab.key as TabKey)}
            >
              <Ionicons
                name={tab.icon as any}
                size={16}
                color={activeTab === tab.key ? '#6366F1' : isDark ? '#94A3B8' : '#64748B'}
              />
              <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* TAB 1: OVERVIEW & 2x2 OPERATIONAL MATRIX */}
        {activeTab === 'overview' && (
          <View style={styles.tabContent}>
            {/* 2x2 COVERAGE X MASTERY MATRIX */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View>
                  <Text style={styles.sectionTitle}>Coverage × Mastery Operational Matrix</Text>
                  <Text style={styles.sectionSubtitle}>
                    2×2 decision quadrant correlating curriculum pacing against student learning outcomes
                  </Text>
                </View>
                <View style={styles.matrixLegend}>
                  <Text style={styles.matrixThresholdText}>Threshold: Coverage 80% · Mastery 65%</Text>
                </View>
              </View>

              <View style={styles.matrixGrid}>
                {/* QUADRANT 1: HEALTHY */}
                <View style={[styles.matrixQuadrant, { borderColor: '#10B981' }]}>
                  <View style={styles.quadrantHeader}>
                    <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                    <Text style={[styles.quadrantTitle, { color: '#10B981' }]}>Healthy</Text>
                    <Text style={styles.quadrantCount}>
                      {matrixData?.quadrants.HEALTHY.count ?? 0}
                    </Text>
                  </View>
                  <Text style={styles.quadrantDesc}>
                    {matrixData?.quadrants.HEALTHY.description}
                  </Text>
                  <Text style={styles.quadrantAction}>
                    Action: {matrixData?.quadrants.HEALTHY.recommended_action}
                  </Text>
                  <View style={styles.quadrantItemsList}>
                    {matrixData?.quadrants.HEALTHY.items.slice(0, 3).map((it, idx) => (
                      <Text key={idx} style={styles.quadrantItemText}>
                        • {it.class_name} ({it.subject_name}): Cov {it.coverage_percentage}% / Mas {it.mastery_score !== null ? `${it.mastery_score}%` : '—'}
                      </Text>
                    ))}
                  </View>
                </View>

                {/* QUADRANT 2: LEARNING EFFECTIVENESS ISSUE */}
                <View style={[styles.matrixQuadrant, { borderColor: '#F59E0B' }]}>
                  <View style={styles.quadrantHeader}>
                    <Ionicons name="alert-circle" size={18} color="#F59E0B" />
                    <Text style={[styles.quadrantTitle, { color: '#F59E0B' }]}>
                      Learning Effectiveness Issue
                    </Text>
                    <Text style={styles.quadrantCount}>
                      {matrixData?.quadrants.LEARNING_EFFECTIVENESS_ISSUE.count ?? 0}
                    </Text>
                  </View>
                  <Text style={styles.quadrantDesc}>
                    High coverage, low comprehension. Fast delivery without retention.
                  </Text>
                  <Text style={styles.quadrantAction}>
                    Action: Slow pacing, deploy remediation workshops & formative checks.
                  </Text>
                  <View style={styles.quadrantItemsList}>
                    {matrixData?.quadrants.LEARNING_EFFECTIVENESS_ISSUE.items.slice(0, 3).map((it, idx) => (
                      <Text key={idx} style={styles.quadrantItemText}>
                        • {it.class_name} ({it.subject_name}): Cov {it.coverage_percentage}% / Mas {it.mastery_score !== null ? `${it.mastery_score}%` : '—'}
                      </Text>
                    ))}
                  </View>
                </View>

                {/* QUADRANT 3: PACING ISSUE */}
                <View style={[styles.matrixQuadrant, { borderColor: '#3B82F6' }]}>
                  <View style={styles.quadrantHeader}>
                    <Ionicons name="time" size={18} color="#3B82F6" />
                    <Text style={[styles.quadrantTitle, { color: '#3B82F6' }]}>Pacing Issue</Text>
                    <Text style={styles.quadrantCount}>
                      {matrixData?.quadrants.PACING_ISSUE.count ?? 0}
                    </Text>
                  </View>
                  <Text style={styles.quadrantDesc}>
                    Behind schedule, but students grasp delivered content well.
                  </Text>
                  <Text style={styles.quadrantAction}>
                    Action: Accelerate lesson delivery, allocate extra instructional periods.
                  </Text>
                  <View style={styles.quadrantItemsList}>
                    {matrixData?.quadrants.PACING_ISSUE.items.slice(0, 3).map((it, idx) => (
                      <Text key={idx} style={styles.quadrantItemText}>
                        • {it.class_name} ({it.subject_name}): Cov {it.coverage_percentage}% / Mas {it.mastery_score !== null ? `${it.mastery_score}%` : '—'}
                      </Text>
                    ))}
                  </View>
                </View>

                {/* QUADRANT 4: CRITICAL INTERVENTION */}
                <View style={[styles.matrixQuadrant, { borderColor: '#EF4444' }]}>
                  <View style={styles.quadrantHeader}>
                    <Ionicons name="warning" size={18} color="#EF4444" />
                    <Text style={[styles.quadrantTitle, { color: '#EF4444' }]}>Critical Intervention</Text>
                    <Text style={styles.quadrantCount}>
                      {matrixData?.quadrants.CRITICAL_INTERVENTION.count ?? 0}
                    </Text>
                  </View>
                  <Text style={styles.quadrantDesc}>
                    Severely behind schedule AND poor student retention. High operational risk.
                  </Text>
                  <Text style={styles.quadrantAction}>
                    Action: Immediate principal review, syllabus condensation & academic support.
                  </Text>
                  <View style={styles.quadrantItemsList}>
                    {matrixData?.quadrants.CRITICAL_INTERVENTION.items.slice(0, 3).map((it, idx) => (
                      <Text key={idx} style={styles.quadrantItemText}>
                        • {it.class_name} ({it.subject_name}): Cov {it.coverage_percentage}% / Mas {it.mastery_score !== null ? `${it.mastery_score}%` : '—'}
                      </Text>
                    ))}
                  </View>
                </View>
              </View>
            </View>

            {/* GRADE X SUBJECT HEATMAP */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Grade × Subject Academic Matrix</Text>
              <Text style={styles.sectionSubtitle}>
                Cross-sectional breakdown of classes, subjects, and instructional progress
              </Text>

              <View style={styles.heatmapTable}>
                <View style={styles.heatmapHeaderRow}>
                  <Text style={[styles.heatmapHeaderCell, { flex: 2 }]}>Class & Subject</Text>
                  <Text style={[styles.heatmapHeaderCell, { flex: 1.5 }]}>Teacher</Text>
                  <Text style={[styles.heatmapHeaderCell, { flex: 1 }]}>Coverage</Text>
                  <Text style={[styles.heatmapHeaderCell, { flex: 1 }]}>Mastery</Text>
                  <Text style={[styles.heatmapHeaderCell, { flex: 1.2 }]}>Status</Text>
                </View>

                {matrixData?.matrix_items.map((row, idx) => (
                  <View key={idx} style={styles.heatmapDataRow}>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.heatmapClassText}>{row.class_name}</Text>
                      <Text style={styles.heatmapSubjectText}>{row.subject_name}</Text>
                    </View>
                    <Text style={[styles.heatmapCellText, { flex: 1.5 }]}>
                      {row.teacher_name || 'Unassigned'}
                    </Text>
                    <Text style={[styles.heatmapCellText, { flex: 1, fontWeight: '700' }]}>
                      {row.coverage_percentage}%
                    </Text>
                    <Text style={[styles.heatmapCellText, { flex: 1, fontWeight: '700' }]}>
                      {row.mastery_score !== null ? `${row.mastery_score}%` : '—'}
                    </Text>
                    <View style={{ flex: 1.2 }}>
                      <View
                        style={[
                          styles.statusBadgeSmall,
                          { backgroundColor: STATUS_COLORS[row.quadrant]?.bg || 'rgba(148, 163, 184, 0.12)' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeSmallText,
                            { color: STATUS_COLORS[row.quadrant]?.text || '#94A3B8' },
                          ]}
                        >
                          {row.quadrant.replace(/_/g, ' ')}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* TAB 2: TEACHER EXECUTION LEADERBOARD */}
        {activeTab === 'teachers' && (
          <View style={styles.tabContent}>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View>
                  <Text style={styles.sectionTitle}>Teacher Academic Execution Leaderboard</Text>
                  <Text style={styles.sectionSubtitle}>
                    100% explainable metric: Completion 30% · On-time 20% · Objectives 15% · Assessments 10% · Evaluations 10% · Freshness 5% · Remediation 10%
                  </Text>
                </View>
              </View>

              <View style={styles.teacherCardsContainer}>
                {teacherData?.teachers.map((t, idx) => (
                  <View key={t.teacher_id} style={styles.teacherCard}>
                    <View style={styles.teacherCardHeader}>
                      <View style={styles.teacherAvatarRow}>
                        <View style={styles.teacherRankBadge}>
                          <Text style={styles.teacherRankText}>#{idx + 1}</Text>
                        </View>
                        <View>
                          <Text style={styles.teacherNameText}>{t.teacher_name}</Text>
                          <Text style={styles.teacherEmailText}>
                            {t.email || (t.employee_id ? `ID: ${t.employee_id}` : 'Staff')}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.teacherScoreBox}>
                        <Text style={styles.teacherScoreNumber}>{t.execution_score}%</Text>
                        <Text style={styles.teacherScoreLabel}>EXECUTION</Text>
                      </View>
                    </View>

                    {/* SCORE BREAKDOWN BARS */}
                    <View style={styles.teacherBreakdownGrid}>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>Lesson Completion (30%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.lesson_completion}%</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>On-Time Completion (20%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.on_time}%</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>Objective Coverage (15%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.objective_coverage}%</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>Assessment Execution (10%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.assessment}%</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>Evaluation Completion (10%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.evaluation}%</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>Progress Freshness (5%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.freshness}%</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.metricLabel}>Remediation Completion (10%)</Text>
                        <Text style={styles.metricVal}>{t.score_breakdown.remediation}%</Text>
                      </View>
                    </View>

                    {/* OPERATIONAL ALERTS ROW */}
                    <View style={styles.teacherAlertRow}>
                      <View style={styles.teacherAlertPill}>
                        <Ionicons name="book-outline" size={14} color="#6366F1" />
                        <Text style={styles.teacherAlertText}>
                          {t.completed_lessons}/{t.planned_lessons} Lessons
                        </Text>
                      </View>
                      {t.overdue_lessons > 0 && (
                        <View style={[styles.teacherAlertPill, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
                          <Ionicons name="alert-circle" size={14} color="#EF4444" />
                          <Text style={[styles.teacherAlertText, { color: '#EF4444' }]}>
                            {t.overdue_lessons} Overdue
                          </Text>
                        </View>
                      )}
                      {t.pending_evaluations > 0 && (
                        <View style={[styles.teacherAlertPill, { backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}>
                          <Ionicons name="time" size={14} color="#F59E0B" />
                          <Text style={[styles.teacherAlertText, { color: '#F59E0B' }]}>
                            {t.pending_evaluations} Pending Evals
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* TAB 3: ACADEMIC EXCEPTION CENTER */}
        {activeTab === 'exceptions' && (
          <View style={styles.tabContent}>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View>
                  <Text style={styles.sectionTitle}>Deterministic Academic Exception Center</Text>
                  <Text style={styles.sectionSubtitle}>
                    12 operational exception rules continuously scanned and audited
                  </Text>
                </View>

                {/* Filter Status Selector */}
                <View style={styles.exceptionStatusTabs}>
                  {['ACTIVE', 'ACKNOWLEDGED', 'SNOOZED', 'RESOLVED', 'ALL'].map((st) => (
                    <TouchableOpacity
                      key={st}
                      style={[styles.statusFilterBtn, exceptionFilter === st && styles.statusFilterBtnActive]}
                      onPress={() => setExceptionFilter(st)}
                    >
                      <Text
                        style={[
                          styles.statusFilterBtnText,
                          exceptionFilter === st && styles.statusFilterBtnTextActive,
                        ]}
                      >
                        {st}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {exceptions.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="checkmark-done-circle" size={48} color="#10B981" />
                  <Text style={styles.emptyTitle}>Zero Operational Exceptions</Text>
                  <Text style={styles.emptyDesc}>
                    All academic plans, lessons, assessments, and teacher workflows are currently adhering to operational guidelines.
                  </Text>
                </View>
              ) : (
                <View style={styles.exceptionList}>
                  {exceptions.map((ex) => (
                    <View key={ex.id} style={styles.exceptionCard}>
                      <View style={styles.exceptionTopRow}>
                        <View style={styles.exceptionRuleBadge}>
                          <Text style={styles.exceptionRuleText}>
                            {ex.exception_type.replace(/_/g, ' ')}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.severityBadge,
                            { backgroundColor: STATUS_COLORS[ex.severity]?.bg || 'rgba(239, 68, 68, 0.12)' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.severityBadgeText,
                              { color: STATUS_COLORS[ex.severity]?.text || '#EF4444' },
                            ]}
                          >
                            {ex.severity}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.exceptionTitle}>{ex.title}</Text>
                      <Text style={styles.exceptionSummary}>{ex.description}</Text>

                      <View style={styles.exceptionMetaRow}>
                        {ex.class_name && (
                          <Text style={styles.exceptionMetaItem}>Class: {ex.class_name}</Text>
                        )}
                        {ex.subject_name && (
                          <Text style={styles.exceptionMetaItem}>Subject: {ex.subject_name}</Text>
                        )}
                        {ex.teacher_name && (
                          <Text style={styles.exceptionMetaItem}>Teacher: {ex.teacher_name}</Text>
                        )}
                        <Text style={styles.exceptionMetaItem}>
                          Detected: {new Date(ex.detected_at).toLocaleDateString()}
                        </Text>
                      </View>

                      {/* Exception Lifecycle Actions */}
                      {ex.status === 'ACTIVE' && (
                        <View style={styles.actionButtonsRow}>
                          <TouchableOpacity
                            style={[styles.actionBtn, styles.actionBtnOutline]}
                            onPress={() => handleExceptionAction(ex.id, 'ACKNOWLEDGE')}
                          >
                            <Ionicons name="eye-outline" size={14} color="#6366F1" />
                            <Text style={styles.actionBtnOutlineText}>Acknowledge</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.actionBtn, styles.actionBtnOutline]}
                            onPress={() => handleExceptionAction(ex.id, 'SNOOZE')}
                          >
                            <Ionicons name="time-outline" size={14} color="#64748B" />
                            <Text style={styles.actionBtnOutlineText}>Snooze 7d</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.actionBtn, styles.actionBtnSolid]}
                            onPress={() => setResolvingExceptionId(ex.id)}
                          >
                            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            <Text style={styles.actionBtnSolidText}>Resolve</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        )}

        {/* TAB 4: NEXMAXX ACADEMIC PILOT (AI RECOMMENDATIONS) */}
        {activeTab === 'pilot' && (
          <View style={styles.tabContent}>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View>
                  <View style={styles.pilotHeaderBadge}>
                    <Ionicons name="sparkles" size={14} color="#6366F1" />
                    <Text style={styles.pilotHeaderText}>HUMAN-IN-THE-LOOP INTERVENTIONS</Text>
                  </View>
                  <Text style={styles.sectionTitle}>NEXMAXX Academic Pilot Recommendations</Text>
                  <Text style={styles.sectionSubtitle}>
                    Operational recommendations generated from real-time curriculum pacing & mastery signals. Requires human management review.
                  </Text>
                </View>
              </View>

              <View style={styles.recommendationList}>
                {recommendations.map((rec) => (
                  <View key={rec.id} style={styles.recommendationCard}>
                    <View style={styles.recHeaderRow}>
                      <View style={styles.recBadge}>
                        <Text style={styles.recBadgeText}>{rec.recommendation_type.replace(/_/g, ' ')}</Text>
                      </View>
                      <View
                        style={[
                          styles.recStatusBadge,
                          { backgroundColor: STATUS_COLORS[rec.status]?.bg || 'rgba(139, 92, 246, 0.12)' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.recStatusBadgeText,
                            { color: STATUS_COLORS[rec.status]?.text || '#8B5CF6' },
                          ]}
                        >
                          {rec.status}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.recTitle}>{rec.title}</Text>
                    <Text style={styles.recRationale}>{rec.summary}</Text>

                    {/* PROPOSED ACTION & IMPACT */}
                    <View style={styles.recImpactBox}>
                      <View style={styles.recActionHeader}>
                        <Ionicons name="flash-outline" size={14} color="#6366F1" />
                        <Text style={styles.recActionTitle}>Proposed Intervention Action</Text>
                      </View>
                      <Text style={styles.recActionText}>
                        {rec.proposed_actions?.map(a => a.description).join('; ') || rec.summary}
                      </Text>
                      <Text style={styles.recImpactText}>
                        Severity: <Text style={{ fontWeight: '700' }}>{rec.severity}</Text>
                      </Text>
                    </View>

                    {/* HUMAN APPROVAL CONTROLS */}
                    {rec.status === 'PROPOSED' && (
                      <View style={styles.recApprovalRow}>
                        <TouchableOpacity
                          style={[styles.recBtn, { backgroundColor: '#10B981' }]}
                          onPress={() => {
                            setReviewingRec(rec);
                            setReviewAction('APPROVED');
                          }}
                        >
                          <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                          <Text style={styles.recBtnText}>Approve Intervention</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.recBtn, { backgroundColor: '#EF4444' }]}
                          onPress={() => {
                            setReviewingRec(rec);
                            setReviewAction('REJECTED');
                          }}
                        >
                          <Ionicons name="close-circle" size={16} color="#FFFFFF" />
                          <Text style={styles.recBtnText}>Reject</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.recBtn, { backgroundColor: '#64748B' }]}
                          onPress={() => {
                            setReviewingRec(rec);
                            setReviewAction('SNOOZED');
                          }}
                        >
                          <Ionicons name="time" size={16} color="#FFFFFF" />
                          <Text style={styles.recBtnText}>Snooze 7d</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* TAB 5: MULTI-TIER DRILLDOWN */}
        {activeTab === 'drilldown' && (
          <View style={styles.tabContent}>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View>
                  <Text style={styles.sectionTitle}>Curriculum Hierarchy & Delivery Audit</Text>
                  <Text style={styles.sectionSubtitle}>
                    Drill down from School → Grade → Section → Subject → Teacher → Lesson → Learning Objective
                  </Text>
                </View>
              </View>

              <View style={styles.drilldownContainer}>
                {drilldownNodes.map((node) => (
                  <TouchableOpacity
                    key={node.plan_id}
                    style={styles.drillNodeCard}
                    onPress={() => setSelectedDrillNode(node)}
                  >
                    <View style={styles.drillNodeHeader}>
                      <View style={styles.nodeTypeBadge}>
                        <Text style={styles.nodeTypeText}>PLAN</Text>
                      </View>
                      <Text style={styles.drillNodeTitle}>
                        {node.class_name} · {node.subject_name}
                      </Text>
                      <View
                        style={[
                          styles.statusBadgeSmall,
                          {
                            backgroundColor:
                              node.coverage_percentage >= 80
                                ? STATUS_COLORS.ON_TRACK.bg
                                : node.coverage_percentage >= 60
                                ? STATUS_COLORS.WATCH.bg
                                : STATUS_COLORS.CRITICAL.bg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeSmallText,
                            {
                              color:
                                node.coverage_percentage >= 80
                                ? STATUS_COLORS.ON_TRACK.text
                                : node.coverage_percentage >= 60
                                ? STATUS_COLORS.WATCH.text
                                : STATUS_COLORS.CRITICAL.text,
                            },
                          ]}
                        >
                          {node.coverage_percentage}% COVERAGE
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.drillNodeScope}>
                      Section: {node.section_name} · Teacher: {node.teacher_name || 'Unassigned'} · Mastery: {node.mastery_score !== null ? `${node.mastery_score}%` : '—'}
                    </Text>

                    <View style={styles.drillNodeProgressRow}>
                      <Text style={styles.drillProgressText}>
                        Completed Topics: {node.completed_topics}/{node.total_topics} ({node.remaining_topics} remaining)
                      </Text>
                      <Text style={styles.drillProgressText}>
                        Exceptions: {node.exception_count}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* RESOLUTION MODAL */}
      <Modal
        visible={!!resolvingExceptionId}
        transparent
        animationType="fade"
        onRequestClose={() => setResolvingExceptionId(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Resolve Academic Exception</Text>
            <Text style={styles.modalSubtitle}>
              Please describe the corrective intervention taken or syllabus adjustment:
            </Text>
            <TextInput
              style={styles.modalInput}
              multiline
              numberOfLines={4}
              placeholder="e.g., Scheduled 2 remediation blocks; assigned substitute teacher; reviewed curriculum pacing."
              placeholderTextColor="#94A3B8"
              value={resolutionNote}
              onChangeText={setResolutionNote}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => {
                  setResolvingExceptionId(null);
                  setResolutionNote('');
                }}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSubmit]}
                onPress={() => {
                  if (resolvingExceptionId) {
                    handleExceptionAction(resolvingExceptionId, 'RESOLVE', resolutionNote);
                  }
                }}
              >
                <Text style={styles.modalBtnSubmitText}>Confirm Resolution</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* RECOMMENDATION REVIEW MODAL */}
      <Modal
        visible={!!reviewingRec}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewingRec(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Review Intervention Recommendation</Text>
            <Text style={styles.modalSubtitle}>
              Decision: <Text style={{ fontWeight: '700' }}>{reviewAction}</Text> for {reviewingRec?.title}
            </Text>

            <TextInput
              style={styles.modalInput}
              multiline
              numberOfLines={3}
              placeholder="Add optional operational notes or reason for approval / rejection..."
              placeholderTextColor="#94A3B8"
              value={reviewFeedback}
              onChangeText={setReviewFeedback}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setReviewingRec(null)}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSubmit]}
                onPress={handleRecommendationReview}
                disabled={submittingReview}
              >
                {submittingReview ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalBtnSubmitText}>Submit Decision</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* METRIC EXPLANATION TOOLTIP MODAL */}
      <Modal
        visible={!!activeTooltip}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveTooltip(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.tooltipHeader}>
              <Ionicons name="information-circle" size={24} color="#6366F1" />
              <Text style={styles.modalTitle}>{activeTooltip?.title}</Text>
            </View>
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnSubmit, { marginTop: 16 }]}
              onPress={() => setActiveTooltip(null)}
            >
              <Text style={styles.modalBtnSubmitText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* DRILLDOWN NODE DETAIL MODAL */}
      <Modal
        visible={!!selectedDrillNode}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedDrillNode(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.tooltipHeader}>
              <Ionicons name="git-network-outline" size={24} color="#6366F1" />
              <Text style={styles.modalTitle}>
                {selectedDrillNode?.class_name} · {selectedDrillNode?.subject_name}
              </Text>
            </View>
            <Text style={styles.modalSubtitle}>
              Section: {selectedDrillNode?.section_name} · Teacher: {selectedDrillNode?.teacher_name || 'Unassigned'}
            </Text>

            <View style={styles.detailBox}>
              <Text style={styles.detailBoxTitle}>Instructional Completion Details</Text>
              <Text style={styles.detailBoxText}>
                Coverage: <Text style={{ fontWeight: '700' }}>{selectedDrillNode?.coverage_percentage}%</Text> (Expected: {selectedDrillNode?.expected_coverage}%)
              </Text>
              <Text style={styles.detailBoxText}>
                Topics Completed: {selectedDrillNode?.completed_topics} / {selectedDrillNode?.total_topics} ({selectedDrillNode?.remaining_topics} remaining)
              </Text>
              <Text style={styles.detailBoxText}>
                Mastery Score: {selectedDrillNode?.mastery_score !== null ? `${selectedDrillNode?.mastery_score}%` : 'No mastery recorded'}
              </Text>
              <Text style={styles.detailBoxText}>
                Exceptions: {selectedDrillNode?.exception_count ?? 0}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnSubmit, { marginTop: 16 }]}
              onPress={() => setSelectedDrillNode(null)}
            >
              <Text style={styles.modalBtnSubmitText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function getStyles(isDark: boolean) {
  const bg = isDark ? '#0B0F19' : '#F8FAFC';
  const cardBg = isDark ? '#111827' : '#FFFFFF';
  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';
  const border = isDark ? '#1E293B' : '#E2E8F0';

  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: bg,
    },
    scrollBody: {
      padding: 16,
      paddingBottom: 48,
    },
    heroSection: {
      marginBottom: 20,
    },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
      backgroundColor: 'rgba(99, 102, 241, 0.12)',
      alignSelf: 'flex-start',
      marginBottom: 8,
    },
    heroBadgeText: {
      color: '#6366F1',
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.5,
    },
    heroTitle: {
      color: textPrimary,
      fontSize: 26,
      fontWeight: '800',
      letterSpacing: -0.5,
      marginBottom: 6,
    },
    heroSubtitle: {
      color: textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },

    // Filter Card
    filterCard: {
      backgroundColor: cardBg,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 20,
    },
    filterHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    filterHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    filterCardTitle: {
      color: textPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    resetFilterButton: {
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    resetFilterText: {
      color: '#6366F1',
      fontSize: 12,
      fontWeight: '600',
    },
    filterRow: {
      flexDirection: 'row',
      gap: 16,
      alignItems: 'center',
    },
    filterGroup: {
      gap: 6,
    },
    filterLabel: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    pillContainer: {
      flexDirection: 'row',
      gap: 6,
    },
    filterPill: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
      borderWidth: 1,
      borderColor: 'transparent',
    },
    filterPillActive: {
      backgroundColor: 'rgba(99, 102, 241, 0.15)',
      borderColor: '#6366F1',
    },
    filterPillText: {
      color: textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    filterPillTextActive: {
      color: '#6366F1',
      fontWeight: '700',
    },

    // Loading & Error States
    loadingBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      backgroundColor: 'rgba(99, 102, 241, 0.08)',
      borderRadius: 8,
      marginBottom: 16,
    },
    loadingText: {
      color: '#6366F1',
      fontSize: 13,
      fontWeight: '600',
    },
    errorBox: {
      padding: 16,
      backgroundColor: 'rgba(239, 68, 68, 0.1)',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: '#EF4444',
      marginBottom: 16,
      alignItems: 'center',
      gap: 8,
    },
    errorText: {
      color: '#EF4444',
      fontSize: 14,
      textAlign: 'center',
    },
    retryBtn: {
      paddingHorizontal: 16,
      paddingVertical: 6,
      backgroundColor: '#EF4444',
      borderRadius: 6,
    },
    retryBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 12,
    },

    // KPI Grid
    kpiGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      marginBottom: 20,
    },
    kpiCard: {
      flex: 1,
      minWidth: 260,
      backgroundColor: cardBg,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
    },
    kpiHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    kpiTitle: {
      color: textSecondary,
      fontSize: 13,
      fontWeight: '700',
      letterSpacing: 0.2,
    },
    kpiValueRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      marginBottom: 4,
    },
    kpiMainNumber: {
      color: textPrimary,
      fontSize: 32,
      fontWeight: '800',
      letterSpacing: -1,
    },
    kpiUnit: {
      color: textSecondary,
      fontSize: 16,
      fontWeight: '600',
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      alignSelf: 'center',
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    kpiSub: {
      color: textSecondary,
      fontSize: 13,
      marginBottom: 10,
    },
    kpiDetailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 8,
    },
    kpiDetailItem: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '500',
    },
    kpiDistributionRow: {
      flexDirection: 'row',
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 8,
      alignItems: 'center',
    },
    distPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    distDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    distText: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    activeTeacherChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
      backgroundColor: 'rgba(99, 102, 241, 0.1)',
    },
    activeTeacherText: {
      color: '#6366F1',
      fontSize: 11,
      fontWeight: '700',
    },
    warningItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    warningText: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },

    // Tabs
    tabBar: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: cardBg,
      borderRadius: 12,
      padding: 6,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 20,
      flexWrap: 'wrap',
    },
    tabButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
    },
    tabButtonActive: {
      backgroundColor: 'rgba(99, 102, 241, 0.12)',
    },
    tabText: {
      color: textSecondary,
      fontSize: 13,
      fontWeight: '600',
    },
    tabTextActive: {
      color: '#6366F1',
      fontWeight: '700',
    },
    tabContent: {
      gap: 20,
    },

    // Section Cards
    sectionCard: {
      backgroundColor: cardBg,
      borderRadius: 16,
      padding: 20,
      borderWidth: 1,
      borderColor: border,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    sectionTitle: {
      color: textPrimary,
      fontSize: 18,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    sectionSubtitle: {
      color: textSecondary,
      fontSize: 13,
      marginTop: 2,
    },
    matrixLegend: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
    },
    matrixThresholdText: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },

    // 2x2 Matrix
    matrixGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    matrixQuadrant: {
      flex: 1,
      minWidth: 280,
      borderRadius: 12,
      borderWidth: 1.5,
      padding: 16,
      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.3)' : 'rgba(241, 245, 249, 0.4)',
    },
    quadrantHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 6,
    },
    quadrantTitle: {
      fontSize: 15,
      fontWeight: '800',
      flex: 1,
    },
    quadrantCount: {
      fontSize: 18,
      fontWeight: '800',
      color: textPrimary,
    },
    quadrantDesc: {
      color: textSecondary,
      fontSize: 12,
      lineHeight: 16,
      marginBottom: 6,
    },
    quadrantAction: {
      color: textPrimary,
      fontSize: 12,
      fontWeight: '600',
      marginBottom: 8,
    },
    quadrantItemsList: {
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 8,
      gap: 4,
    },
    quadrantItemText: {
      color: textSecondary,
      fontSize: 11,
    },

    // Heatmap Table
    heatmapTable: {
      borderWidth: 1,
      borderColor: border,
      borderRadius: 10,
      overflow: 'hidden',
      marginTop: 10,
    },
    heatmapHeaderRow: {
      flexDirection: 'row',
      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    heatmapHeaderCell: {
      color: textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    heatmapDataRow: {
      flexDirection: 'row',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: border,
      alignItems: 'center',
    },
    heatmapClassText: {
      color: textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    heatmapSubjectText: {
      color: textSecondary,
      fontSize: 11,
    },
    heatmapCellText: {
      color: textPrimary,
      fontSize: 12,
    },
    statusBadgeSmall: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
      alignSelf: 'flex-start',
    },
    statusBadgeSmallText: {
      fontSize: 10,
      fontWeight: '700',
    },

    // Teacher Leaderboard
    teacherCardsContainer: {
      gap: 12,
      marginTop: 8,
    },
    teacherCard: {
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
    },
    teacherCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    teacherAvatarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    teacherRankBadge: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: 'rgba(99, 102, 241, 0.15)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    teacherRankText: {
      color: '#6366F1',
      fontSize: 13,
      fontWeight: '800',
    },
    teacherNameText: {
      color: textPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    teacherEmailText: {
      color: textSecondary,
      fontSize: 12,
    },
    teacherScoreBox: {
      alignItems: 'flex-end',
    },
    teacherScoreNumber: {
      color: '#6366F1',
      fontSize: 22,
      fontWeight: '800',
    },
    teacherScoreLabel: {
      color: textSecondary,
      fontSize: 9,
      fontWeight: '700',
      letterSpacing: 0.5,
    },
    teacherBreakdownGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 10,
      marginBottom: 10,
    },
    metricItem: {
      minWidth: 140,
      flex: 1,
    },
    metricLabel: {
      color: textSecondary,
      fontSize: 10,
      fontWeight: '600',
    },
    metricVal: {
      color: textPrimary,
      fontSize: 12,
      fontWeight: '700',
      marginTop: 2,
    },
    teacherAlertRow: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    teacherAlertPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: isDark ? '#0B0F19' : '#FFFFFF',
    },
    teacherAlertText: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },

    // Exceptions
    exceptionStatusTabs: {
      flexDirection: 'row',
      gap: 4,
      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
      padding: 3,
      borderRadius: 8,
    },
    statusFilterBtn: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    statusFilterBtnActive: {
      backgroundColor: '#6366F1',
    },
    statusFilterBtnText: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    statusFilterBtnTextActive: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    exceptionList: {
      gap: 12,
      marginTop: 10,
    },
    exceptionCard: {
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
    },
    exceptionTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    exceptionRuleBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: 'rgba(99, 102, 241, 0.1)',
    },
    exceptionRuleText: {
      color: '#6366F1',
      fontSize: 11,
      fontWeight: '700',
    },
    severityBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    severityBadgeText: {
      fontSize: 11,
      fontWeight: '800',
    },
    exceptionTitle: {
      color: textPrimary,
      fontSize: 15,
      fontWeight: '700',
      marginBottom: 4,
    },
    exceptionSummary: {
      color: textSecondary,
      fontSize: 13,
      lineHeight: 18,
      marginBottom: 10,
    },
    exceptionMetaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      marginBottom: 12,
    },
    exceptionMetaItem: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '500',
    },
    actionButtonsRow: {
      flexDirection: 'row',
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 10,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
    },
    actionBtnOutline: {
      borderWidth: 1,
      borderColor: border,
      backgroundColor: cardBg,
    },
    actionBtnOutlineText: {
      color: textPrimary,
      fontSize: 12,
      fontWeight: '600',
    },
    actionBtnSolid: {
      backgroundColor: '#10B981',
    },
    actionBtnSolidText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },

    // Pilot Recommendations
    pilotHeaderBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 4,
    },
    pilotHeaderText: {
      color: '#6366F1',
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    recommendationList: {
      gap: 14,
      marginTop: 10,
    },
    recommendationCard: {
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
    },
    recHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    recBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: 'rgba(99, 102, 241, 0.1)',
    },
    recBadgeText: {
      color: '#6366F1',
      fontSize: 11,
      fontWeight: '700',
    },
    recStatusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    recStatusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
    },
    recTitle: {
      color: textPrimary,
      fontSize: 15,
      fontWeight: '700',
      marginBottom: 4,
    },
    recRationale: {
      color: textSecondary,
      fontSize: 13,
      lineHeight: 18,
      marginBottom: 10,
    },
    recImpactBox: {
      backgroundColor: isDark ? '#0B0F19' : '#FFFFFF',
      borderRadius: 10,
      padding: 12,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 12,
      gap: 4,
    },
    recActionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    recActionTitle: {
      color: textPrimary,
      fontSize: 12,
      fontWeight: '700',
    },
    recActionText: {
      color: textSecondary,
      fontSize: 12,
      lineHeight: 16,
    },
    recImpactText: {
      color: '#6366F1',
      fontSize: 11,
      marginTop: 2,
    },
    recApprovalRow: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    recBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
    },
    recBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },

    // Drilldown
    drilldownContainer: {
      gap: 10,
      marginTop: 10,
    },
    drillNodeCard: {
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: border,
    },
    drillNodeHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    nodeTypeBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
      backgroundColor: 'rgba(99, 102, 241, 0.15)',
    },
    nodeTypeText: {
      color: '#6366F1',
      fontSize: 10,
      fontWeight: '700',
    },
    drillNodeTitle: {
      color: textPrimary,
      fontSize: 14,
      fontWeight: '700',
      flex: 1,
    },
    drillNodeScope: {
      color: textSecondary,
      fontSize: 12,
      marginBottom: 6,
    },
    drillNodeProgressRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 6,
    },
    drillProgressText: {
      color: textSecondary,
      fontSize: 11,
      fontWeight: '500',
    },

    // Empty State
    emptyCard: {
      padding: 32,
      alignItems: 'center',
      gap: 12,
    },
    emptyTitle: {
      color: textPrimary,
      fontSize: 17,
      fontWeight: '700',
    },
    emptyDesc: {
      color: textSecondary,
      fontSize: 13,
      textAlign: 'center',
      maxWidth: 380,
      lineHeight: 18,
    },

    // Modals
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    modalContent: {
      width: '100%',
      maxWidth: 480,
      backgroundColor: cardBg,
      borderRadius: 16,
      padding: 20,
      borderWidth: 1,
      borderColor: border,
    },
    modalTitle: {
      color: textPrimary,
      fontSize: 18,
      fontWeight: '800',
      marginBottom: 4,
    },
    modalSubtitle: {
      color: textSecondary,
      fontSize: 13,
      marginBottom: 14,
    },
    modalInput: {
      borderWidth: 1,
      borderColor: border,
      borderRadius: 8,
      padding: 12,
      color: textPrimary,
      fontSize: 13,
      textAlignVertical: 'top',
      marginBottom: 16,
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
    },
    modalActionRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
    },
    modalBtn: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 8,
    },
    modalBtnCancel: {
      borderWidth: 1,
      borderColor: border,
    },
    modalBtnCancelText: {
      color: textSecondary,
      fontSize: 13,
      fontWeight: '600',
    },
    modalBtnSubmit: {
      backgroundColor: '#6366F1',
    },
    modalBtnSubmitText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    tooltipHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
    },
    tooltipBody: {
      color: textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    detailBox: {
      backgroundColor: isDark ? '#0B0F19' : '#FFFFFF',
      borderRadius: 10,
      padding: 12,
      borderWidth: 1,
      borderColor: border,
      marginVertical: 12,
      gap: 4,
    },
    detailBoxTitle: {
      color: textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    detailBoxText: {
      color: textSecondary,
      fontSize: 12,
    },
  });
}
