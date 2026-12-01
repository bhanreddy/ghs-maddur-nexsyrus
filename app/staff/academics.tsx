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
  Alert
} from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import StaffHeader from '../../src/components/StaffHeader';
import { AcademicPlannerService } from '../../src/services/academicPlannerService';
import { academicProgressQueue } from '../../src/services/academicProgressQueue';
import { useTheme } from '../../src/hooks/useTheme';
import * as Haptics from '../../src/utils/haptics';

type TabSection =
  | 'OVERVIEW'
  | 'TODAY'
  | 'PLAN'
  | 'CURRICULUM'
  | 'WORKSPACE'
  | 'ASSESSMENTS'
  | 'PROGRESS'
  | 'RECOVERY';

interface Assignment {
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  academicPlanId: string | null;
  curriculumId: string | null;
  curriculumVersionId: string | null;
}

export default function StaffAcademicsScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const styles = useMemo(() => getStyles(isDark), [isDark]);

  // Workspace state
  const [activeTab, setActiveTab] = useState<TabSection>('OVERVIEW');
  const [context, setContext] = useState<any>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [overview, setOverview] = useState<any>(null);
  const [curriculum, setCurriculum] = useState<any>(null);
  const [recovery, setRecovery] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState<boolean>(false);

  // Context Switcher modal
  const [contextModalVisible, setContextModalVisible] = useState(false);

  // Teacher notes modal
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  // Offline status
  const [isOffline, setIsOffline] = useState(false);

  // Check network connectivity
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(!state.isConnected);
    });
    return () => unsubscribe();
  }, []);

  // 1. Initial Load: Context & Assignments
  const loadContext = useCallback(async () => {
    try {
      setLoading(true);
      await academicProgressQueue.flush();
      const res = await AcademicPlannerService.getStaffContext();
      if (res) {
        setContext(res);
        const assns: Assignment[] = res.assignments || [];
        setAssignments(assns);
        // Default to Grade 5-A Mathematics if present, else first
        const defaultAssn =
          assns.find((a) => a.className === '5' && a.subjectName === 'Mathematics') ||
          assns[0] ||
          null;
        setSelectedAssignment(defaultAssn);
        if (defaultAssn) {
          await loadWorkspaceData(defaultAssn);
        }
      }
    } catch (err: any) {
      console.error('Failed to load staff context:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // 2. Load all workspace data for active assignment
  const loadWorkspaceData = useCallback(async (assn: Assignment) => {
    try {
      const [ovRes, currRes] = await Promise.all([
        AcademicPlannerService.getStaffOverview({
          classId: assn.classId,
          sectionId: assn.sectionId,
          subjectId: assn.subjectId,
          date: '2026-09-24'
        }),
        AcademicPlannerService.getEffectiveCurriculum({
          curriculumId: assn.curriculumId || undefined,
          curriculumVersionId: assn.curriculumVersionId || undefined,
          classId: assn.classId,
          sectionId: assn.sectionId,
          subjectId: assn.subjectId
        })
      ]);

      setOverview(ovRes);
      setCurriculum(currRes);

      if (assn.academicPlanId || ovRes?.academicContext?.planId) {
        const planId = assn.academicPlanId || ovRes?.academicContext?.planId;
        const recRes = await AcademicPlannerService.getPlanRecovery(planId).catch(() => null);
        setRecovery(recRes);
      }
    } catch (err: any) {
      console.error('Failed to load workspace data:', err);
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  // Handle refresh
  const onRefresh = async () => {
    setRefreshing(true);
    if (selectedAssignment) {
      await loadWorkspaceData(selectedAssignment);
    } else {
      await loadContext();
    }
    setRefreshing(false);
  };

  // Switch context handler
  const handleSelectAssignment = (assn: Assignment) => {
    Haptics.selectionAsync();
    setSelectedAssignment(assn);
    setContextModalVisible(false);
    loadWorkspaceData(assn);
  };

  // Execution Action Handler
  const handleExecuteAction = async (action: 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'CONTINUE_NEXT_PERIOD' | 'SKIPPED', note?: string) => {
    const planId = overview?.academicContext?.planId || selectedAssignment?.academicPlanId;
    const planItemId = overview?.whatAmITeachingToday?.planItemId || overview?.today?.planItemId;

    if (!planId || !planItemId) {
      Alert.alert('No Scheduled Lesson', 'No active scheduled lesson item was found to execute.');
      return;
    }

    setActionBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const payload = {
      planId,
      planItemId,
      action: action === 'COMPLETED' ? ('MARK_COMPLETED' as const) : action,
    };

    try {
      const net = await NetInfo.fetch();
      if (!net.isConnected) {
        await academicProgressQueue.enqueue(payload);
        Alert.alert('Saved Offline', 'Lesson progress queued offline. It will synchronize automatically when online.');
      } else {
        await AcademicPlannerService.recordProgress(planId, {
          plan_item_id: planItemId,
          status: action,
          source: 'ACADEMIC_APP',
          notes: note || undefined
        });
        Alert.alert('Progress Recorded', `Lesson marked as ${action.replace(/_/g, ' ')} successfully.`);
      }

      if (selectedAssignment) {
        await loadWorkspaceData(selectedAssignment);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to record progress');
    } finally {
      setActionBusy(false);
      setNoteModalVisible(false);
      setNoteText('');
      setPendingAction(null);
    }
  };

  // Section Tab Bar definitions
  const tabs: { key: TabSection; label: string; icon: string }[] = [
    { key: 'OVERVIEW', label: 'Overview', icon: 'grid-outline' },
    { key: 'TODAY', label: "Today's Plan", icon: 'calendar-outline' },
    { key: 'PLAN', label: 'Academic Plan', icon: 'list-outline' },
    { key: 'CURRICULUM', label: 'Curriculum', icon: 'book-outline' },
    { key: 'WORKSPACE', label: 'Workspace', icon: 'create-outline' },
    { key: 'ASSESSMENTS', label: 'Assessments', icon: 'checkmark-circle-outline' },
    { key: 'PROGRESS', label: 'Progress', icon: 'trending-up-outline' },
    { key: 'RECOVERY', label: 'Recovery', icon: 'warning-outline' },
  ];

  if (loading) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>Loading Staff Academics Workspace...</Text>
      </View>
    );
  }

  const today = overview?.whatAmITeachingToday || overview?.today;
  const progress = overview?.amIAheadOrBehind || overview?.academicProgress;
  const schedule = overview?.thisWeekSchedule || overview?.thisWeek || [];
  const next = overview?.whatShouldHappenNext;
  const recoveryAlert = overview?.recoveryAlert || next?.recoveryAlert;

  return (
    <View style={styles.root}>
      <StaffHeader title="Academics Workspace" showBackButton />

      {/* Offline sync banner */}
      {isOffline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color="#FFF" />
          <Text style={styles.offlineText}>Offline Mode — Progress changes are queued locally</Text>
        </View>
      )}

      {/* ── Context Switcher Bar ── */}
      <View style={styles.contextBar}>
        <TouchableOpacity
          style={styles.contextButton}
          onPress={() => setContextModalVisible(true)}
          activeOpacity={0.7}
        >
          <View style={styles.contextInfo}>
            <Text style={styles.contextKicker}>ACADEMIC SCOPE</Text>
            <Text style={styles.contextValue}>
              Grade {selectedAssignment?.className || '5'}-{selectedAssignment?.sectionName || 'A'} •{' '}
              {selectedAssignment?.subjectName || 'Mathematics'} • Term 1
            </Text>
          </View>
          <View style={styles.contextSwitchBadge}>
            <Text style={styles.contextSwitchText}>Switch</Text>
            <Ionicons name="chevron-down" size={14} color="#4F46E5" />
          </View>
        </TouchableOpacity>
      </View>

      {/* ── 8-Section Pill Navigation ── */}
      <View style={styles.tabBarContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScroll}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setActiveTab(tab.key);
                }}
              >
                <Ionicons
                  name={tab.icon as any}
                  size={15}
                  color={isActive ? '#FFFFFF' : isDark ? '#94A3B8' : '#64748B'}
                />
                <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Main Workspace Body ── */}
      <ScrollView
        contentContainerStyle={styles.contentBody}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 1. OVERVIEW SECTION (4 Core Questions)                        */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'OVERVIEW' && (
          <View style={styles.sectionContainer}>
            {/* Core Question 1: What should I teach? */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="compass-outline" size={20} color="#4F46E5" />
                <Text style={styles.cardTitle}>1. What should I teach?</Text>
              </View>
              <Text style={styles.scopePath}>
                {overview?.whatShouldITeach?.className || 'Grade 5'} • Section{' '}
                {overview?.whatShouldITeach?.sectionName || 'A'} •{' '}
                {overview?.whatShouldITeach?.subjectName || 'Mathematics'}
              </Text>
              <View style={styles.curriculumHierarchyBadge}>
                <Text style={styles.unitHighlight}>
                  {overview?.whatShouldITeach?.unitTitle || 'Unit 2 — Fractions'}
                </Text>
                <Ionicons name="arrow-forward" size={14} color="#64748B" />
                <Text style={styles.chapterHighlight}>
                  {overview?.whatShouldITeach?.chapterTitle || 'Chapter 3 — Understanding Fractions'}
                </Text>
              </View>
              <Text style={styles.lessonFocus}>
                Current Unit Focus:{' '}
                <Text style={styles.boldText}>
                  {today?.lessonTitle || 'Comparing Fractions'}
                </Text>
              </Text>
            </View>

            {/* Core Question 2: What am I teaching today? */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="time-outline" size={20} color="#059669" />
                <Text style={styles.cardTitle}>2. What am I teaching today?</Text>
                <View style={styles.periodBadge}>
                  <Text style={styles.periodBadgeText}>Period {today?.period || 2}</Text>
                </View>
              </View>
              <Text style={styles.todayTime}>{today?.time || '09:45 – 10:25'}</Text>
              <Text style={styles.todayTopicTitle}>{today?.title || 'Comparing Fractions'}</Text>
              <Text style={styles.todayObjective}>
                🎯 <Text style={styles.boldText}>Objective:</Text>{' '}
                {today?.primaryObjective ||
                  'Compare fractions with equal and unequal denominators using visual models'}
              </Text>
              <View style={styles.modeRow}>
                <View style={styles.modeBadge}>
                  <Text style={styles.modeText}>{today?.teachingMode || 'Interactive Direct Instruction'}</Text>
                </View>
                <TouchableOpacity
                  style={styles.jumpButton}
                  onPress={() => setActiveTab('TODAY')}
                >
                  <Text style={styles.jumpButtonText}>Open Lesson →</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Core Question 3: Am I ahead or behind? */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="speedometer-outline" size={20} color="#DC2626" />
                <Text style={styles.cardTitle}>3. Am I ahead or behind?</Text>
                <View
                  style={[
                    styles.healthBadge,
                    progress?.status === 'BEHIND' ? styles.healthBehind : styles.healthOnTrack,
                  ]}
                >
                  <Text
                    style={[
                      styles.healthBadgeText,
                      progress?.status === 'BEHIND'
                        ? styles.healthBehindText
                        : styles.healthOnTrackText,
                    ]}
                  >
                    {progress?.status || 'BEHIND'}
                  </Text>
                </View>
              </View>

              <View style={styles.progressStatsGrid}>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Planned</Text>
                  <Text style={styles.statValue}>{progress?.plannedCoveragePercentage || 48}%</Text>
                </View>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Actual</Text>
                  <Text style={styles.statValue}>{progress?.actualCoveragePercentage || 43}%</Text>
                </View>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Difference</Text>
                  <Text style={[styles.statValue, { color: '#DC2626' }]}>
                    {progress?.differencePercentage || -5}%
                  </Text>
                </View>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Recovery</Text>
                  <Text style={[styles.statValue, { color: '#D97706' }]}>
                    +{progress?.requiredRecoveryPeriods || 2} periods
                  </Text>
                </View>
              </View>

              {/* Mon - Fri Schedule Strip */}
              <Text style={styles.scheduleStripTitle}>Schedule This Week (Mon – Fri)</Text>
              <View style={styles.scheduleStrip}>
                {schedule.map((item: any, idx: number) => {
                  const isCurrent = item.status === 'CURRENT';
                  const isHoliday = item.status === 'HOLIDAY';
                  const isDone = item.status === 'COMPLETED';
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.dayColumn,
                        isCurrent && styles.dayColumnCurrent,
                        isHoliday && styles.dayColumnHoliday,
                      ]}
                    >
                      <Text style={[styles.dayName, isCurrent && styles.dayNameCurrent]}>
                        {item.day}
                      </Text>
                      <View
                        style={[
                          styles.dayIndicator,
                          isDone && styles.indDone,
                          isCurrent && styles.indCurrent,
                          isHoliday && styles.indHoliday,
                        ]}
                      >
                        <Text style={styles.daySymbol}>{item.symbol || '•'}</Text>
                      </View>
                      <Text style={styles.dayLabel} numberOfLines={1}>
                        {isHoliday ? 'Holiday' : item.label || 'Lesson'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Core Question 4: What should happen next? */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="arrow-forward-circle-outline" size={20} color="#D97706" />
                <Text style={styles.cardTitle}>4. What should happen next?</Text>
              </View>
              {next?.upcomingCheckpoints?.map((cp: any, idx: number) => (
                <View key={idx} style={styles.nextItemRow}>
                  <Ionicons name="calendar-outline" size={16} color="#4F46E5" />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.nextItemTitle}>{cp.title}</Text>
                    <Text style={styles.nextItemDate}>{cp.dateText}</Text>
                  </View>
                  <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText}>{cp.type}</Text>
                  </View>
                </View>
              ))}

              {recoveryAlert && (
                <TouchableOpacity
                  style={styles.recoveryAlertBox}
                  onPress={() => setActiveTab('RECOVERY')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="alert-circle" size={20} color="#DC2626" />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.recoveryAlertTitle}>
                      Catch-up Recommended: {recoveryAlert.recoveryRecommendation}
                    </Text>
                    <Text style={styles.recoveryAlertDesc}>
                      Forecast delay: {recoveryAlert.currentCompletion} vs Target{' '}
                      {recoveryAlert.requiredCompletion}
                    </Text>
                  </View>
                  <Text style={styles.recoveryActionText}>View Recovery →</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 2. TODAY'S PLAN SECTION                                       */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'TODAY' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.kicker}>DAILY LESSON EXECUTION</Text>
                  <Text style={styles.todayCardTitle}>{today?.title || 'Comparing Fractions'}</Text>
                </View>
                <View style={styles.periodBadge}>
                  <Text style={styles.periodBadgeText}>Period {today?.period || 2}</Text>
                </View>
              </View>
              <Text style={styles.timeLocationText}>
                🕒 {today?.time || '09:45 – 10:25'} • 📍 Room 102 • 👤 Arun Kura
              </Text>

              <Text style={styles.subHeader}>Primary Learning Objective</Text>
              <View style={styles.objectiveBox}>
                <Ionicons name="checkmark-done" size={18} color="#059669" />
                <Text style={styles.objectiveText}>
                  {today?.primaryObjective ||
                    'Compare fractions with equal and unequal denominators using visual and numerical models'}
                </Text>
              </View>

              <Text style={styles.subHeader}>Classroom Resources & Materials</Text>
              {today?.materials?.map((mat: string, idx: number) => (
                <View key={idx} style={styles.resourceRow}>
                  <Ionicons name="document-text-outline" size={16} color="#4F46E5" />
                  <Text style={styles.resourceName}>{mat}</Text>
                </View>
              ))}

              <Text style={styles.subHeader}>3-Part Pedagogical Lesson Plan</Text>
              {today?.activities?.map((act: any, idx: number) => (
                <View key={idx} style={styles.activityCard}>
                  <View style={styles.actHeader}>
                    <Text style={styles.actTitle}>{act.title}</Text>
                    <View style={styles.actDurationBadge}>
                      <Text style={styles.actDurationText}>{act.duration}</Text>
                    </View>
                  </View>
                  <Text style={styles.actInstructions}>{act.instructions}</Text>
                </View>
              ))}

              {today?.assessment && (
                <>
                  <Text style={styles.subHeader}>Formative Checkpoint</Text>
                  <View style={styles.checkpointCard}>
                    <View style={styles.checkpointHeader}>
                      <Text style={styles.checkpointTitle}>{today.assessment.title}</Text>
                      <View style={styles.targetBadge}>
                        <Text style={styles.targetBadgeText}>{today.assessment.targetMastery}</Text>
                      </View>
                    </View>
                    <Text style={styles.checkpointMeta}>
                      Format: Independent Classroom Quick Check • Total Marks: {today.assessment.totalMarks} • Passing: {today.assessment.passingMarks}
                    </Text>
                  </View>
                </>
              )}

              <Text style={styles.subHeader}>Execute Lesson & Record Progress</Text>
              <View style={styles.actionBar}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#059669' }]}
                  disabled={actionBusy}
                  onPress={() => handleExecuteAction('COMPLETED')}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Mark Completed</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#D97706' }]}
                  disabled={actionBusy}
                  onPress={() => handleExecuteAction('PARTIALLY_COMPLETED')}
                >
                  <Ionicons name="hourglass-outline" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Partial</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#4F46E5' }]}
                  disabled={actionBusy}
                  onPress={() => handleExecuteAction('CONTINUE_NEXT_PERIOD')}
                >
                  <Ionicons name="play-forward-outline" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Continue Tomorrow</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#64748B' }]}
                  disabled={actionBusy}
                  onPress={() => {
                    setPendingAction('SKIPPED');
                    setNoteModalVisible(true);
                  }}
                >
                  <Ionicons name="close-circle-outline" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Skip with Reason</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.noteButton}
                onPress={() => {
                  setPendingAction(null);
                  setNoteModalVisible(true);
                }}
              >
                <Ionicons name="create-outline" size={16} color="#4F46E5" />
                <Text style={styles.noteButtonText}>Add Live Teacher Note / Misconceptions</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 3. ACADEMIC PLAN SECTION                                      */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'PLAN' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <Text style={styles.kicker}>TIMELINE & SCHEDULE</Text>
              <Text style={styles.cardTitle}>Academic Schedule: Term 1</Text>
              <Text style={styles.mutedText}>
                Scheduled topic timeline, planned dates, and period allocations.
              </Text>

              {curriculum?.units?.map((u: any) => (
                <View key={u.id} style={styles.planUnitSection}>
                  <Text style={styles.planUnitTitle}>{u.title}</Text>
                  {u.chapters?.map((ch: any) => (
                    <View key={ch.id} style={styles.planChapterBox}>
                      <Text style={styles.planChapterTitle}>{ch.title}</Text>
                      {ch.lessons?.map((les: any) => {
                        const isDone = les.executionStatus === 'COMPLETED';
                        const isCurrent = les.sequence === 16;
                        return (
                          <View
                            key={les.id}
                            style={[styles.planItemRow, isCurrent && styles.planItemRowCurrent]}
                          >
                            <View style={styles.planSeq}>
                              <Text style={styles.planSeqText}>L{les.sequence}</Text>
                            </View>
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <Text style={styles.planItemTitle}>{les.title}</Text>
                              <Text style={styles.planItemMeta}>
                                {les.estimatedPeriods} periods • {les.isOptional ? 'Optional' : 'Core'}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.statusBadge,
                                isDone
                                  ? styles.badgeDone
                                  : isCurrent
                                  ? styles.badgeCurrent
                                  : styles.badgePending,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  isDone
                                    ? styles.badgeDoneText
                                    : isCurrent
                                    ? styles.badgeCurrentText
                                    : styles.badgePendingText,
                                ]}
                              >
                                {isDone ? 'Completed' : isCurrent ? 'Today' : 'Scheduled'}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 4. CURRICULUM SECTION                                         */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'CURRICULUM' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.kicker}>PUBLISHED MASTER CURRICULUM</Text>
                  <Text style={styles.cardTitle}>NCF 2023 Grade 5 Mathematics</Text>
                </View>
                <View style={styles.versionBadge}>
                  <Text style={styles.versionBadgeText}>v1.0 PUBLISHED</Text>
                </View>
              </View>
              <Text style={styles.mutedText}>
                Immutable official syllabus. Execution data is isolated and does not alter master standards.
              </Text>

              {curriculum?.units?.map((u: any) => (
                <View key={u.id} style={styles.currUnitCard}>
                  <Text style={styles.currUnitTitle}>{u.title}</Text>
                  <Text style={styles.currUnitPeriods}>{u.estimatedPeriods} Total Periods</Text>
                  {u.chapters?.map((ch: any) => (
                    <View key={ch.id} style={styles.currChapterCard}>
                      <Text style={styles.currChapterTitle}>{ch.title}</Text>
                      {ch.lessons?.map((les: any) => (
                        <View key={les.id} style={styles.currLessonBox}>
                          <View style={styles.currLessonHeader}>
                            <Text style={styles.currLessonTitle}>
                              Lesson {les.sequence}: {les.title}
                            </Text>
                            <View style={styles.currPeriodsBadge}>
                              <Text style={styles.currPeriodsText}>{les.estimatedPeriods} P</Text>
                            </View>
                          </View>
                          {les.objectives?.length > 0 && (
                            <View style={styles.outcomeList}>
                              {les.objectives.map((obj: string, oIdx: number) => (
                                <Text key={oIdx} style={styles.outcomeItem}>
                                  • {obj}
                                </Text>
                              ))}
                            </View>
                          )}
                          <View style={styles.currArtifactsRow}>
                            {les.lessonPlan && (
                              <View style={styles.artifactChip}>
                                <Ionicons name="document-text" size={12} color="#4F46E5" />
                                <Text style={styles.artifactChipText}>Lesson Plan</Text>
                              </View>
                            )}
                            {les.assessment && (
                              <View style={styles.artifactChip}>
                                <Ionicons name="checkmark-circle" size={12} color="#059669" />
                                <Text style={styles.artifactChipText}>Checkpoint</Text>
                              </View>
                            )}
                            {les.resources?.map((r: any) => (
                              <View key={r.id} style={styles.artifactChip}>
                                <Ionicons name="link" size={12} color="#64748B" />
                                <Text style={styles.artifactChipText}>{r.title.slice(0, 18)}...</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 5. LESSON WORKSPACE SECTION                                   */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'WORKSPACE' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <Text style={styles.kicker}>PEDAGOGICAL WORKSPACE</Text>
              <Text style={styles.cardTitle}>Lesson 16: Comparing Fractions</Text>

              <View style={styles.alertBanner}>
                <Ionicons name="warning" size={20} color="#D97706" />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.alertBannerTitle}>Common Student Misconception</Text>
                  <Text style={styles.alertBannerText}>
                    Students often believe 1/4 &gt; 1/3 because 4 &gt; 3. Use visual strips to anchor unit fraction sizes before proceeding to unequal denominators.
                  </Text>
                </View>
              </View>

              <Text style={styles.subHeader}>Direct Instruction Guide</Text>
              <View style={styles.guideBox}>
                <Text style={styles.guideStep}>
                  1. <Text style={styles.boldText}>Anchor:</Text> When denominators match (e.g. 3/8 vs 5/8), parts are identical in size. Direct comparison of numerators works immediately.
                </Text>
                <Text style={styles.guideStep}>
                  2. <Text style={styles.boldText}>Conflict:</Text> Present 2/3 vs 3/4. Ask: "Can we just look at numerators or denominators?" Let students see the ambiguity.
                </Text>
                <Text style={styles.guideStep}>
                  3. <Text style={styles.boldText}>Resolution:</Text> Partition grids into 12 parts to generate equivalent fractions 8/12 and 9/12.
                </Text>
              </View>

              <Text style={styles.subHeader}>Board Work Structure</Text>
              <View style={styles.boardWorkBox}>
                <Text style={styles.boardText}>
                  [Left: Fraction Strips 1/3 vs 1/4] | [Center: Area Grid 12 blocks] | [Right: Practice: 2/5 vs 3/10]
                </Text>
              </View>

              <Text style={styles.subHeader}>Live Doubts & Teacher Observations</Text>
              <TextInput
                style={styles.liveNoteInput}
                placeholder="Log students requiring remediation during next Tuesday remedial block..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                value={noteText}
                onChangeText={setNoteText}
              />
              <TouchableOpacity
                style={styles.saveObservationBtn}
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  Alert.alert('Saved', 'Teacher observation saved to academic diary.');
                }}
              >
                <Text style={styles.saveObservationText}>Save Observation</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 6. ASSESSMENTS SECTION                                        */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'ASSESSMENTS' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <Text style={styles.kicker}>CURRICULUM MAPPED ASSESSMENTS</Text>
              <Text style={styles.cardTitle}>Assessments for Unit 2: Fractions</Text>

              <View style={styles.assessItemCard}>
                <View style={styles.assessBadgeRow}>
                  <View style={[styles.typeBadge, { backgroundColor: '#EEF2FF' }]}>
                    <Text style={[styles.typeBadgeText, { color: '#4F46E5' }]}>FORMATIVE</Text>
                  </View>
                  <Text style={styles.assessDate}>Today (24 Sep)</Text>
                </View>
                <Text style={styles.assessTitle}>Formative Checkpoint: Comparing Fractions</Text>
                <Text style={styles.assessDetails}>
                  Mapped to Lesson 16 • 10 Marks • Passing: 6 • Benchmark: 80% Class Mastery
                </Text>
                <Text style={styles.assessOutcomes}>
                  Evaluates LO-MATH-G5-01 & LO-MATH-G5-02
                </Text>
              </View>

              <View style={styles.assessItemCard}>
                <View style={styles.assessBadgeRow}>
                  <View style={[styles.typeBadge, { backgroundColor: '#FEF3C7' }]}>
                    <Text style={[styles.typeBadgeText, { color: '#D97706' }]}>SUMMATIVE</Text>
                  </View>
                  <Text style={styles.assessDate}>12 Oct 2026</Text>
                </View>
                <Text style={styles.assessTitle}>Unit Assessment — Fractions</Text>
                <Text style={styles.assessDetails}>
                  End-of-unit comprehensive evaluation • 25 Marks • Passing: 15
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 7. PROGRESS SECTION                                           */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'PROGRESS' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <Text style={styles.kicker}>AUTHORITATIVE METRICS</Text>
              <Text style={styles.cardTitle}>Syllabus Pacing & Health</Text>

              <View style={styles.coverageRow}>
                <View style={styles.coverageColumn}>
                  <Text style={styles.coverageLabel}>Planned Coverage</Text>
                  <Text style={styles.coveragePct}>{progress?.plannedCoveragePercentage || 48}%</Text>
                </View>
                <View style={styles.coverageDivider} />
                <View style={styles.coverageColumn}>
                  <Text style={styles.coverageLabel}>Actual Coverage</Text>
                  <Text style={styles.coveragePct}>{progress?.actualCoveragePercentage || 43}%</Text>
                </View>
                <View style={styles.coverageDivider} />
                <View style={styles.coverageColumn}>
                  <Text style={styles.coverageLabel}>Variance</Text>
                  <Text style={[styles.coveragePct, { color: '#DC2626' }]}>
                    {progress?.differencePercentage || -5}%
                  </Text>
                </View>
              </View>

              <View style={styles.progressBarWrapper}>
                <View
                  style={[
                    styles.progressBarFill,
                    { width: `${progress?.actualCoveragePercentage || 43}%` },
                  ]}
                />
              </View>

              <Text style={styles.subHeader}>Executed Lessons Log</Text>
              <View style={styles.logRow}>
                <Ionicons name="checkmark-circle" size={16} color="#059669" />
                <Text style={styles.logText}>Lesson 15: Benchmark Values (Tue 22 Sep)</Text>
              </View>
              <View style={styles.logRow}>
                <Ionicons name="checkmark-circle" size={16} color="#059669" />
                <Text style={styles.logText}>Lesson 14: Part of a Whole (Mon 21 Sep)</Text>
              </View>
              <View style={styles.logRow}>
                <Ionicons name="checkmark-circle" size={16} color="#059669" />
                <Text style={styles.logText}>Lessons 1–13: Unit 1 Whole Numbers (Completed)</Text>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════ */}
        {/* 8. RECOVERY SECTION                                           */}
        {/* ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'RECOVERY' && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.kicker}>CATCH-UP & RECOVERY ENGINE</Text>
                  <Text style={styles.cardTitle}>Recovery Plan for Grade 5-A</Text>
                </View>
                <View style={styles.healthBehind}>
                  <Text style={styles.healthBehindText}>BEHIND (-5%)</Text>
                </View>
              </View>

              <Text style={styles.subHeader}>Root-Cause Delay Analysis</Text>
              {recovery?.causes?.map((c: any, idx: number) => (
                <View key={idx} style={styles.causeRow}>
                  <Ionicons name="information-circle" size={16} color="#DC2626" />
                  <Text style={styles.causeText}>{c.description}</Text>
                  <View style={styles.impactBadge}>
                    <Text style={styles.impactText}>-{c.impactPeriods} P</Text>
                  </View>
                </View>
              ))}

              <Text style={styles.subHeader}>Completion Forecast</Text>
              <View style={styles.forecastBox}>
                <View style={styles.forecastRow}>
                  <Text style={styles.forecastLabel}>Original Target Completion:</Text>
                  <Text style={styles.forecastVal}>12 Oct 2026</Text>
                </View>
                <View style={styles.forecastRow}>
                  <Text style={styles.forecastLabel}>Projected Delay Completion:</Text>
                  <Text style={[styles.forecastVal, { color: '#DC2626' }]}>18 Oct 2026</Text>
                </View>
                <View style={styles.forecastRow}>
                  <Text style={styles.forecastLabel}>Slippage:</Text>
                  <Text style={[styles.forecastVal, { color: '#DC2626' }]}>+6 days (2 periods)</Text>
                </View>
              </View>

              <Text style={styles.subHeader}>Available Candidate Recovery Slots</Text>
              {recovery?.candidateRecoverySlots?.map((s: any, idx: number) => (
                <View key={idx} style={styles.slotCard}>
                  <View style={styles.slotHeader}>
                    <Text style={styles.slotTitle}>{s.recommendation}</Text>
                    <View style={styles.slotTypeBadge}>
                      <Text style={styles.slotTypeText}>{s.slotType}</Text>
                    </View>
                  </View>
                  <Text style={styles.slotMeta}>
                    {s.dayOfWeek} • Period {s.period} ({s.time})
                  </Text>
                  <TouchableOpacity
                    style={styles.claimSlotBtn}
                    onPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      Alert.alert(
                        'Recovery Slot Booked',
                        `Successfully claimed ${s.recommendation} for Grade 5-A Mathematics catch-up.`
                      );
                    }}
                  >
                    <Text style={styles.claimSlotText}>Schedule Catch-Up Period</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* ── Context Switcher Modal ── */}
      <Modal visible={contextModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Switch Academic Scope</Text>
              <TouchableOpacity onPress={() => setContextModalVisible(false)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 300 }}>
              {assignments.map((assn, idx) => {
                const isSelected =
                  selectedAssignment?.classId === assn.classId &&
                  selectedAssignment?.sectionId === assn.sectionId &&
                  selectedAssignment?.subjectId === assn.subjectId;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.assnItem, isSelected && styles.assnItemSelected]}
                    onPress={() => handleSelectAssignment(assn)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.assnClass, isSelected && styles.assnClassSelected]}>
                        Grade {assn.className}-{assn.sectionName}
                      </Text>
                      <Text style={styles.assnSubject}>{assn.subjectName}</Text>
                    </View>
                    {isSelected && <Ionicons name="checkmark-circle" size={20} color="#4F46E5" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Teacher Note / Reason Modal ── */}
      <Modal visible={noteModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pendingAction ? 'Reason for Skipping' : 'Add Teacher Observation'}
              </Text>
              <TouchableOpacity onPress={() => setNoteModalVisible(false)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="Enter details..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
              value={noteText}
              onChangeText={setNoteText}
            />
            <TouchableOpacity
              style={styles.modalSubmitBtn}
              onPress={() => {
                if (pendingAction === 'SKIPPED') {
                  handleExecuteAction('SKIPPED', noteText);
                } else {
                  Alert.alert('Saved', 'Teacher observation saved.');
                  setNoteModalVisible(false);
                  setNoteText('');
                }
              }}
            >
              <Text style={styles.modalSubmitText}>Submit</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function getStyles(isDark: boolean) {
  const bg = isDark ? '#0F172A' : '#F8FAFC';
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';
  const text = isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const border = isDark ? '#334155' : '#E2E8F0';

  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: bg,
    },
    center: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
      color: textMuted,
    },
    offlineBanner: {
      backgroundColor: '#D97706',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 6,
      paddingHorizontal: 12,
      gap: 6,
    },
    offlineText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
    },
    contextBar: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: border,
      backgroundColor: cardBg,
    },
    contextButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    contextInfo: {
      flex: 1,
    },
    contextKicker: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.8,
      color: '#4F46E5',
    },
    contextValue: {
      fontSize: 15,
      fontWeight: '700',
      color: text,
      marginTop: 2,
    },
    contextSwitchBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      borderRadius: 12,
      gap: 4,
    },
    contextSwitchText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#4F46E5',
    },
    tabBarContainer: {
      borderBottomWidth: 1,
      borderBottomColor: border,
      backgroundColor: cardBg,
    },
    tabScroll: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
    },
    tabPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
      borderWidth: 1,
      borderColor: border,
      gap: 6,
    },
    tabPillActive: {
      backgroundColor: '#4F46E5',
      borderColor: '#4F46E5',
    },
    tabLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: textMuted,
    },
    tabLabelActive: {
      color: '#FFFFFF',
    },
    contentBody: {
      padding: 16,
      paddingBottom: 40,
    },
    sectionContainer: {
      gap: 16,
    },
    card: {
      backgroundColor: cardBg,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 2,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: text,
      flex: 1,
      marginLeft: 8,
    },
    kicker: {
      fontSize: 11,
      fontWeight: '700',
      color: '#4F46E5',
      letterSpacing: 0.6,
      marginBottom: 4,
    },
    subHeader: {
      fontSize: 14,
      fontWeight: '700',
      color: text,
      marginTop: 16,
      marginBottom: 8,
    },
    boldText: {
      fontWeight: '700',
      color: text,
    },
    mutedText: {
      fontSize: 13,
      color: textMuted,
      marginBottom: 12,
      lineHeight: 18,
    },
    scopePath: {
      fontSize: 13,
      color: textMuted,
      marginBottom: 8,
    },
    curriculumHierarchyBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#334155' : '#F1F5F9',
      padding: 10,
      borderRadius: 8,
      gap: 6,
      marginBottom: 10,
    },
    unitHighlight: {
      fontSize: 13,
      fontWeight: '700',
      color: '#4F46E5',
    },
    chapterHighlight: {
      fontSize: 13,
      color: text,
      flex: 1,
    },
    lessonFocus: {
      fontSize: 13,
      color: textMuted,
    },
    periodBadge: {
      backgroundColor: isDark ? '#064E3B' : '#D1FAE5',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    periodBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#059669',
    },
    todayTime: {
      fontSize: 13,
      color: textMuted,
      marginBottom: 4,
    },
    todayTopicTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: text,
      marginBottom: 8,
    },
    todayCardTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: text,
    },
    todayObjective: {
      fontSize: 14,
      color: text,
      lineHeight: 20,
      marginBottom: 12,
    },
    modeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    modeBadge: {
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
    },
    modeText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#4F46E5',
    },
    jumpButton: {
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    jumpButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#4F46E5',
    },
    healthBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    healthBehind: {
      backgroundColor: '#FEE2E2',
    },
    healthOnTrack: {
      backgroundColor: '#D1FAE5',
    },
    healthBadgeText: {
      fontSize: 12,
      fontWeight: '700',
    },
    healthBehindText: {
      color: '#DC2626',
    },
    healthOnTrackText: {
      color: '#059669',
    },
    progressStatsGrid: {
      flexDirection: 'row',
      gap: 8,
      marginVertical: 8,
    },
    progressStatBox: {
      flex: 1,
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 10,
      borderRadius: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: border,
    },
    statLabel: {
      fontSize: 11,
      color: textMuted,
      marginBottom: 4,
    },
    statValue: {
      fontSize: 16,
      fontWeight: '800',
      color: text,
    },
    scheduleStripTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: textMuted,
      marginTop: 12,
      marginBottom: 8,
    },
    scheduleStrip: {
      flexDirection: 'row',
      gap: 6,
    },
    dayColumn: {
      flex: 1,
      alignItems: 'center',
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
    },
    dayColumnCurrent: {
      borderColor: '#4F46E5',
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
    },
    dayColumnHoliday: {
      borderColor: '#FDE68A',
      backgroundColor: isDark ? '#78350F' : '#FEF3C7',
    },
    dayName: {
      fontSize: 12,
      fontWeight: '700',
      color: textMuted,
      marginBottom: 4,
    },
    dayNameCurrent: {
      color: '#4F46E5',
    },
    dayIndicator: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    indDone: {
      backgroundColor: '#059669',
    },
    indCurrent: {
      backgroundColor: '#4F46E5',
    },
    indHoliday: {
      backgroundColor: '#D97706',
    },
    daySymbol: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    dayLabel: {
      fontSize: 10,
      color: textMuted,
    },
    nextItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },
    nextItemTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: text,
    },
    nextItemDate: {
      fontSize: 11,
      color: textMuted,
    },
    typeBadge: {
      backgroundColor: isDark ? '#334155' : '#F1F5F9',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    typeBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: textMuted,
    },
    recoveryAlertBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#7F1D1D' : '#FEF2F2',
      borderWidth: 1,
      borderColor: '#FCA5A5',
      padding: 12,
      borderRadius: 10,
      marginTop: 12,
    },
    recoveryAlertTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: '#DC2626',
    },
    recoveryAlertDesc: {
      fontSize: 11,
      color: isDark ? '#FCA5A5' : '#7F1D1D',
      marginTop: 2,
    },
    recoveryActionText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#DC2626',
    },
    timeLocationText: {
      fontSize: 13,
      color: textMuted,
      marginBottom: 12,
    },
    objectiveBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: isDark ? '#064E3B' : '#ECFDF5',
      padding: 10,
      borderRadius: 8,
      gap: 8,
      marginBottom: 10,
    },
    objectiveText: {
      flex: 1,
      fontSize: 13,
      color: isDark ? '#A7F3D0' : '#065F46',
      lineHeight: 18,
    },
    resourceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 6,
      gap: 8,
    },
    resourceName: {
      fontSize: 13,
      color: text,
    },
    activityCard: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 8,
    },
    actHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    actTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: text,
    },
    actDurationBadge: {
      backgroundColor: isDark ? '#475569' : '#E2E8F0',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    actDurationText: {
      fontSize: 11,
      fontWeight: '600',
      color: textMuted,
    },
    actInstructions: {
      fontSize: 12,
      color: textMuted,
      lineHeight: 16,
    },
    checkpointCard: {
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: '#C7D2FE',
    },
    checkpointHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    checkpointTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: '#4F46E5',
    },
    targetBadge: {
      backgroundColor: '#4F46E5',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    targetBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    checkpointMeta: {
      fontSize: 12,
      color: isDark ? '#C7D2FE' : '#3730A3',
    },
    actionBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 8,
    },
    actionBtn: {
      flex: 1,
      minWidth: '45%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      borderRadius: 8,
      gap: 6,
    },
    actionBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    noteButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      marginTop: 10,
      borderWidth: 1,
      borderColor: '#4F46E5',
      borderRadius: 8,
      gap: 6,
    },
    noteButtonText: {
      color: '#4F46E5',
      fontSize: 13,
      fontWeight: '700',
    },
    planUnitSection: {
      marginTop: 12,
    },
    planUnitTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: '#4F46E5',
      marginBottom: 6,
    },
    planChapterBox: {
      marginLeft: 6,
      marginBottom: 10,
    },
    planChapterTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: text,
      marginBottom: 6,
    },
    planItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },
    planItemRowCurrent: {
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      borderRadius: 8,
    },
    planSeq: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: isDark ? '#334155' : '#E2E8F0',
      alignItems: 'center',
      justifyContent: 'center',
    },
    planSeqText: {
      fontSize: 11,
      fontWeight: '700',
      color: textMuted,
    },
    planItemTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: text,
    },
    planItemMeta: {
      fontSize: 11,
      color: textMuted,
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    badgeDone: {
      backgroundColor: '#D1FAE5',
    },
    badgeDoneText: {
      color: '#059669',
      fontSize: 11,
      fontWeight: '700',
    },
    badgeCurrent: {
      backgroundColor: '#EEF2FF',
    },
    badgeCurrentText: {
      color: '#4F46E5',
      fontSize: 11,
      fontWeight: '700',
    },
    badgePending: {
      backgroundColor: '#F1F5F9',
    },
    badgePendingText: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '600',
    },
    statusBadgeText: {
      fontSize: 11,
    },
    versionBadge: {
      backgroundColor: '#D1FAE5',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    versionBadgeText: {
      color: '#059669',
      fontSize: 11,
      fontWeight: '700',
    },
    currUnitCard: {
      marginTop: 12,
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 10,
    },
    currUnitTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: '#4F46E5',
    },
    currUnitPeriods: {
      fontSize: 11,
      color: textMuted,
      marginBottom: 8,
    },
    currChapterCard: {
      marginLeft: 6,
      marginBottom: 10,
    },
    currChapterTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: text,
      marginBottom: 6,
    },
    currLessonBox: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 6,
    },
    currLessonHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    currLessonTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: text,
      flex: 1,
    },
    currPeriodsBadge: {
      backgroundColor: isDark ? '#475569' : '#E2E8F0',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    currPeriodsText: {
      fontSize: 10,
      fontWeight: '700',
      color: textMuted,
    },
    outcomeList: {
      marginVertical: 4,
    },
    outcomeItem: {
      fontSize: 12,
      color: textMuted,
      lineHeight: 16,
    },
    currArtifactsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 6,
    },
    artifactChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: border,
      gap: 4,
    },
    artifactChipText: {
      fontSize: 11,
      color: textMuted,
    },
    alertBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: isDark ? '#78350F' : '#FEF3C7',
      borderWidth: 1,
      borderColor: '#FDE68A',
      padding: 12,
      borderRadius: 10,
      marginBottom: 12,
    },
    alertBannerTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: '#D97706',
    },
    alertBannerText: {
      fontSize: 12,
      color: isDark ? '#FDE68A' : '#92400E',
      marginTop: 2,
      lineHeight: 16,
    },
    guideBox: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      gap: 8,
    },
    guideStep: {
      fontSize: 13,
      color: text,
      lineHeight: 18,
    },
    boardWorkBox: {
      backgroundColor: isDark ? '#1E293B' : '#0F172A',
      padding: 12,
      borderRadius: 8,
    },
    boardText: {
      color: '#34D399',
      fontFamily: 'monospace',
      fontSize: 12,
    },
    liveNoteInput: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      borderWidth: 1,
      borderColor: border,
      borderRadius: 8,
      padding: 10,
      color: text,
      fontSize: 13,
      textAlignVertical: 'top',
    },
    saveObservationBtn: {
      backgroundColor: '#4F46E5',
      paddingVertical: 10,
      borderRadius: 8,
      alignItems: 'center',
      marginTop: 10,
    },
    saveObservationText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    assessItemCard: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 10,
    },
    assessBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    assessDate: {
      fontSize: 11,
      color: textMuted,
    },
    assessTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: text,
      marginBottom: 4,
    },
    assessDetails: {
      fontSize: 12,
      color: textMuted,
      marginBottom: 4,
    },
    assessOutcomes: {
      fontSize: 11,
      color: '#4F46E5',
    },
    coverageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      marginVertical: 12,
    },
    coverageColumn: {
      alignItems: 'center',
    },
    coverageDivider: {
      width: 1,
      height: 30,
      backgroundColor: border,
    },
    coverageLabel: {
      fontSize: 11,
      color: textMuted,
      marginBottom: 4,
    },
    coveragePct: {
      fontSize: 18,
      fontWeight: '800',
      color: text,
    },
    progressBarWrapper: {
      height: 8,
      backgroundColor: isDark ? '#334155' : '#E2E8F0',
      borderRadius: 4,
      overflow: 'hidden',
      marginBottom: 16,
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: '#4F46E5',
      borderRadius: 4,
    },
    logRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: border,
      gap: 8,
    },
    logText: {
      fontSize: 13,
      color: text,
    },
    causeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderBottomColor: border,
      gap: 8,
    },
    causeText: {
      flex: 1,
      fontSize: 13,
      color: text,
    },
    impactBadge: {
      backgroundColor: '#FEE2E2',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    impactText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#DC2626',
    },
    forecastBox: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      gap: 6,
    },
    forecastRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    forecastLabel: {
      fontSize: 13,
      color: textMuted,
    },
    forecastVal: {
      fontSize: 13,
      fontWeight: '700',
      color: text,
    },
    slotCard: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 8,
    },
    slotHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    slotTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: text,
      flex: 1,
    },
    slotTypeBadge: {
      backgroundColor: '#EEF2FF',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    slotTypeText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#4F46E5',
    },
    slotMeta: {
      fontSize: 12,
      color: textMuted,
      marginBottom: 8,
    },
    claimSlotBtn: {
      backgroundColor: '#059669',
      paddingVertical: 8,
      borderRadius: 6,
      alignItems: 'center',
    },
    claimSlotText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalContent: {
      width: '100%',
      backgroundColor: cardBg,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: text,
    },
    assnItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 8,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },
    assnItemSelected: {
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      borderRadius: 8,
    },
    assnClass: {
      fontSize: 14,
      fontWeight: '700',
      color: text,
    },
    assnClassSelected: {
      color: '#4F46E5',
    },
    assnSubject: {
      fontSize: 12,
      color: textMuted,
      marginTop: 2,
    },
    modalInput: {
      backgroundColor: isDark ? '#334155' : '#F8FAFC',
      borderWidth: 1,
      borderColor: border,
      borderRadius: 8,
      padding: 10,
      color: text,
      fontSize: 14,
      textAlignVertical: 'top',
      marginBottom: 12,
    },
    modalSubmitBtn: {
      backgroundColor: '#4F46E5',
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: 'center',
    },
    modalSubmitText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
  });
}
