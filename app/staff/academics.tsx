import { OpenTextbook } from '../../src/features/textbook/OpenTextbook';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useAuth } from '../../src/hooks/useAuth';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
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
  classSectionId: string;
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
  const { user, schoolId, role } = useAuth();
  return <AcademicWorkspace key={`${schoolId}:${user?.userId || user?.id}:${role}`} />;
}

const percent = (value?: number | null) => value == null ? 'No data' : `${value}%`;
function AcademicWorkspace() {
  const request = useRef(0);
  const [loadError, setLoadError] = useState('');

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

  // Offline status
  const [isOffline, setIsOffline] = useState(false);

  // Check network connectivity
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
      if (state.isConnected) void academicProgressQueue.flush().catch(() => {
        setLoadError('Pending progress could not be synced. Reconnect and retry.');
      });
    });
    return () => unsubscribe();
  }, []);

  const loadWorkspaceData = useCallback(async (assn: Assignment) => {
    const token = ++request.current;
    setOverview(null);
    setRecovery(null);
    setCurriculum(null);
    setLoadError('');
    setNoteModalVisible(false);
    setNoteText('');
    const scope = { classId: assn.classId, sectionId: assn.sectionId, subjectId: assn.subjectId };
    const [ov, curr, rec] = await Promise.allSettled([
      AcademicPlannerService.getStaffOverview(scope),
      assn.curriculumId ? AcademicPlannerService.getEffectiveCurriculum({ ...scope, curriculumId: assn.curriculumId }) : null,
      assn.academicPlanId ? AcademicPlannerService.getPlanRecovery(assn.academicPlanId) : null,
    ]);
    if (token !== request.current) return;
    if (ov.status === 'fulfilled') setOverview(ov.value);
    if (curr.status === 'fulfilled') setCurriculum(curr.value);
    if (rec.status === 'fulfilled') setRecovery(rec.value);
    if ([ov, curr, rec].some(r => r.status === 'rejected')) setLoadError('Some records could not be loaded. Pull down to retry.');
  }, []);

  const loadContext = useCallback(async (preferred?: Assignment | null) => {
    const token = ++request.current;
    setLoading(true);
    setContext(null);
    setAssignments([]);
    setSelectedAssignment(null);
    setCurriculum(null);
    setOverview(null);
    setRecovery(null);
    try {
      const network = await NetInfo.fetch?.();
      if (network?.isConnected === false || network?.isInternetReachable === false) {
        setLoadError('Offline. Open a downloaded textbook to continue.');
        return;
      }
      const res = await AcademicPlannerService.getStaffContext();
      if (token !== request.current) return;
      const rows: Assignment[] = res?.assignments ?? [];
      const selection = rows.find(row => row.classSectionId === preferred?.classSectionId && row.subjectId === preferred?.subjectId) ?? rows[0];
      setContext(res);
      setAssignments(rows);
      setSelectedAssignment(selection ?? null);
      if (selection) await loadWorkspaceData(selection);
      else setLoadError('No active teaching assignments.');
    } catch {
      setLoadError('Academic assignments are unavailable. Pull down to retry.');
    } finally {
      setLoading(false);
    }
  }, [loadWorkspaceData]);

  useEffect(() => { void loadContext(); }, [loadContext]);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadContext(selectedAssignment);
    } finally { setRefreshing(false); }
  };

  const handleSelectAssignment = (assn: Assignment) => {
    if (actionBusy) return;
    Haptics.selectionAsync();
    setSelectedAssignment(assn);
    setContextModalVisible(false);
    void loadWorkspaceData(assn);
  };

  // Execution Action Handler
  const handleExecuteAction = async (action: 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'CONTINUE_NEXT_PERIOD' | 'SKIPPED', note?: string) => {
    const planId = overview?.today?.planId;
    const planItemId = overview?.whatAmITeachingToday?.planItemId || overview?.today?.planItemId;

    if (actionBusy || !context?.permissions?.progressRecord || !overview?.today?.canComplete || !planId || !planItemId) {
      Alert.alert('No Scheduled Lesson', 'No active scheduled lesson item was found to execute.');
      return;
    }

    setActionBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const payload = {
      planId,
      planItemId, notes: note,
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
  const canRecord = !!(today?.canComplete && today.planId && today.planItemId && context?.permissions?.progressRecord);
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
              {selectedAssignment ? `${selectedAssignment.className}-${selectedAssignment.sectionName} · ${selectedAssignment.subjectName}` : 'No assignment'}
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
        <OpenTextbook section={selectedAssignment?.classSectionId} subject={selectedAssignment?.subjectId} />
        {!!loadError && <Text accessibilityRole="alert" style={styles.mutedText}>{loadError}</Text>}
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
                {overview?.whatShouldITeach?.className ?? 'No data'} • Section{' '}
                {overview?.whatShouldITeach?.sectionName ?? 'No data'} •{' '}
                {overview?.whatShouldITeach?.subjectName ?? 'No data'}
              </Text>
              <View style={styles.curriculumHierarchyBadge}>
                <Text style={styles.unitHighlight}>
                  {overview?.whatShouldITeach?.unitTitle ?? 'No data'}
                </Text>
                <Ionicons name="arrow-forward" size={14} color="#64748B" />
                <Text style={styles.chapterHighlight}>
                  {overview?.whatShouldITeach?.chapterTitle ?? 'No data'}
                </Text>
              </View>
              <Text style={styles.lessonFocus}>
                Current Unit Focus:{' '}
                <Text style={styles.boldText}>
                  {today?.lessonTitle ?? 'No data'}
                </Text>
              </Text>
            </View>

            {/* Core Question 2: What am I teaching today? */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="time-outline" size={20} color="#059669" />
                <Text style={styles.cardTitle}>2. What am I teaching today?</Text>
                <View style={styles.periodBadge}>
                  <Text style={styles.periodBadgeText}>Period {today?.period ?? '—'}</Text>
                </View>
              </View>
              <Text style={styles.todayTime}>{today?.time ?? 'No data'}</Text>
              <Text style={styles.todayTopicTitle}>{today?.title ?? 'No data'}</Text>
              <Text style={styles.todayObjective}>
                🎯 <Text style={styles.boldText}>Objective:</Text>{' '}
                {today?.primaryObjective ?? 'No data'}
              </Text>
              <View style={styles.modeRow}>
                <View style={styles.modeBadge}>
                  <Text style={styles.modeText}>{today?.teachingMode ?? 'No data'}</Text>
                </View>
                <TouchableOpacity
                  disabled={!today?.planItemId} style={[styles.jumpButton, !today?.planItemId && { opacity: 0.45 }]}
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
                    progress?.status === 'BEHIND' ? styles.healthBehind : progress?.status === 'ON_TRACK' ? styles.healthOnTrack : styles.badgePending,
                  ]}
                >
                  <Text
                    style={[
                      styles.healthBadgeText,
                      progress?.status === 'BEHIND'
                        ? styles.healthBehindText
                        : progress?.status === 'ON_TRACK' ? styles.healthOnTrackText : styles.badgePendingText,
                    ]}
                  >
                    {progress?.status ?? 'UNKNOWN'}
                  </Text>
                </View>
              </View>

              <View style={styles.progressStatsGrid}>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Planned</Text>
                  <Text style={styles.statValue}>{percent(progress?.plannedCoveragePercentage)}</Text>
                </View>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Actual</Text>
                  <Text style={styles.statValue}>{percent(progress?.actualCoveragePercentage)}</Text>
                </View>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Difference</Text>
                  <Text style={[styles.statValue, { color: '#DC2626' }]}>
                    {percent(progress?.differencePercentage)}
                  </Text>
                </View>
                <View style={styles.progressStatBox}>
                  <Text style={styles.statLabel}>Recovery</Text>
                  <Text style={[styles.statValue, { color: '#D97706' }]}>
                    {progress?.requiredRecoveryPeriods == null ? 'No data' : `${progress.requiredRecoveryPeriods} periods`}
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
              {!next?.upcomingCheckpoints?.length && <Text style={styles.mutedText}>No scheduled checks.</Text>}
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
                      {recoveryAlert.deviationText}
                    </Text>
                    <Text style={styles.recoveryAlertDesc}>
                      Forecast {recoveryAlert.currentCompletion ?? 'No data'} vs Target{' '}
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
                  <Text style={styles.todayCardTitle}>{today?.title ?? 'No data'}</Text>
                </View>
                <View style={styles.periodBadge}>
                  <Text style={styles.periodBadgeText}>Period {today?.period ?? '—'}</Text>
                </View>
              </View>
              <Text style={styles.timeLocationText}>
                {[today?.time, today?.room, context?.staffName].filter(Boolean).join(' · ')}
              </Text>

              <Text style={styles.subHeader}>Primary Learning Objective</Text>
              <View style={styles.objectiveBox}>
                <Ionicons name="checkmark-done" size={18} color="#059669" />
                <Text style={styles.objectiveText}>
                  {today?.primaryObjective ?? 'No data'}
                </Text>
              </View>

              <Text style={styles.subHeader}>Classroom Resources & Materials</Text>
              {today?.materials?.map((mat: string, idx: number) => (
                <View key={idx} style={styles.resourceRow}>
                  <Ionicons name="document-text-outline" size={16} color="#4F46E5" />
                  <Text style={styles.resourceName}>{mat}</Text>
                </View>
              ))}

              <Text style={styles.subHeader}>Lesson activities</Text>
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
                  <Text style={styles.subHeader}>Assessment</Text>
                  <View style={styles.checkpointCard}>
                    <View style={styles.checkpointHeader}>
                      <Text style={styles.checkpointTitle}>{today.assessment.title}</Text>
                      <View style={styles.targetBadge}>
                        <Text style={styles.targetBadgeText}>{today.assessment.type}</Text>
                      </View>
                    </View>
                    <Text style={styles.checkpointMeta}>
                      Total marks {today.assessment.totalMarks ?? '—'} · Passing {today.assessment.passingMarks ?? '—'}
                    </Text>
                  </View>
                </>
              )}

              <Text style={styles.subHeader}>Execute Lesson & Record Progress</Text>
              <View style={styles.actionBar}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#059669' }]}
                  disabled={actionBusy || !canRecord}
                  onPress={() => handleExecuteAction('COMPLETED')}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Mark Completed</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#D97706' }]}
                  disabled={actionBusy || !canRecord}
                  onPress={() => handleExecuteAction('PARTIALLY_COMPLETED')}
                >
                  <Ionicons name="hourglass-outline" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Partial</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#4F46E5' }]}
                  disabled={actionBusy || !canRecord}
                  onPress={() => handleExecuteAction('CONTINUE_NEXT_PERIOD')}
                >
                  <Ionicons name="play-forward-outline" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Continue Tomorrow</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#64748B' }]}
                  disabled={actionBusy || !canRecord}
                  onPress={() => {
                    setNoteModalVisible(true);
                  }}
                >
                  <Ionicons name="close-circle-outline" size={18} color="#FFF" />
                  <Text style={styles.actionBtnText}>Skip with Reason</Text>
                </TouchableOpacity>
              </View>

              {!canRecord && <Text style={styles.mutedText}>No lesson available to record.</Text>}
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
              <Text style={styles.cardTitle}>Academic schedule</Text>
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
                        const isCurrent = les.id === today?.topicId;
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
                                {isDone ? 'Completed' : isCurrent ? 'Today' : les.executionStatus ?? 'No data'}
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
                  <Text style={styles.kicker}>CURRICULUM</Text>
                  <Text style={styles.cardTitle}>{curriculum?.name ?? 'No assigned curriculum'}</Text>
                </View>
                <View style={styles.versionBadge}>
                  <Text style={styles.versionBadgeText}>{[curriculum?.version?.number, curriculum?.version?.status].filter(Boolean).join(' ')}</Text>
                </View>
              </View>
              <Text style={styles.mutedText}>
                {curriculum?.academicYear ?? 'No data'}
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
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{today?.lessonTitle ?? 'No scheduled lesson'}</Text>
            <Text style={styles.subHeader}>Teacher notes</Text>
            <Text style={styles.guideStep}>{today?.teacherNotes ?? 'No notes for this lesson.'}</Text>
            {today?.learningObjectives?.map((objective: string) => <Text key={objective} style={styles.guideStep}>{objective}</Text>)}
          </View>
        )}
        {activeTab === 'ASSESSMENTS' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Assessments</Text>
            {!next?.upcomingCheckpoints?.length && <Text style={styles.mutedText}>No assessments available.</Text>}
            {next?.upcomingCheckpoints?.map((item: any) => <Text key={item.id} style={styles.assessTitle}>{item.title}</Text>)}
          </View>
        )}
        {activeTab === 'PROGRESS' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Coverage</Text>
            <Text style={styles.guideStep}>Planned {percent(progress?.plannedCoveragePercentage)}</Text>
            <Text style={styles.guideStep}>Actual {percent(progress?.actualCoveragePercentage)}</Text>
            {schedule.filter((item: any) => item.status === 'COMPLETED').map((item: any) =>
              <Text key={item.date} style={styles.guideStep}>{item.date} · {item.label}</Text>)}
          </View>
        )}
        {activeTab === 'RECOVERY' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Recovery</Text>
            <Text style={styles.guideStep}>{recoveryAlert?.deviationText ?? recovery?.status ?? 'No data'}</Text>
            <Text style={styles.guideStep}>Projected completion {recovery?.forecast?.currentProjectedCompletion?.slice(0,10) ?? 'No data'}</Text>
            <Text style={styles.guideStep}>Target {recovery?.forecast?.targetRequiredCompletion?.slice(0,10) ?? 'No data'}</Text>
            <Text style={styles.guideStep}>Recovery periods {recovery?.requiredRecoveryPeriods ?? 'No data'}</Text>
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
                Reason for skipping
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
              disabled={!canRecord || actionBusy || !noteText.trim()}
              onPress={() => handleExecuteAction('SKIPPED', noteText.trim())}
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
