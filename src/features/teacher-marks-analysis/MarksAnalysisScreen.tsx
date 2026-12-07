import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { FlatList, Modal, Pressable, Text, View, type ListRenderItem } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import AppTextInput from '@/src/components/AppTextInput';
import AccountsMarksFilterSelect from '@/src/components/accounts/AccountsMarksFilterSelect';
import StaffHeader from '@/src/components/StaffHeader';
import { staffTabBarReserve } from '@/src/components/StaffFooter';
import ViewAsBanner from '@/src/components/ViewAsBanner';
import { useAuth } from '@/src/hooks/useAuth';
import { useEffectiveStaffId } from '@/src/hooks/useEffectiveStaffId';
import { useTheme } from '@/src/hooks/useTheme';
import {
  createTeacherMarksAnalysisService,
  type AnalysisStudent, type ExamStudentMark, type StudentAssessment,
} from '@/src/services/teacherMarksAnalysisService';
import { Spacing } from '@/src/theme/themes';
import {
  analysisPalette, createAnalysisStyles, AnalysisSkeleton, AnalysisState, AssessmentRow, ExamStudentRow,
  examDate, examTypeName, markNumber, markOutcome, markPercent, MetricStrip, OutcomeBreakdown, ProgressChart,
  type AnalysisPalette, type AnalysisStyles,
} from './MarksAnalysisViews';
import { useMarksAnalysisRequest } from './useMarksAnalysisRequest';

const noStudents: AnalysisStudent[] = [];
const noAssessments: StudentAssessment[] = [];
const rowFilters = [
  { value: 'all', label: 'All students' },
  { value: 'below', label: 'Below pass mark' },
  { value: 'missing', label: 'Needs marks' },
  { value: 'absent', label: 'Absent' },
] as const;

type RowFilter = typeof rowFilters[number]['value'];
type ListRow = ExamStudentMark | StudentAssessment;
const listKey = (row: ListRow) => 'exam' in row ? row.exam.id : row.student_id;
const studentKey = (student: AnalysisStudent) => student.student_id;
const roll = (student: AnalysisStudent) => student.roll_number == null ? '' : `Roll ${student.roll_number}`;
const asOption = (value: string, label: string) => ({ value, label });

function matchesStudent(student: AnalysisStudent, query: string) {
  return student.student_name.toLowerCase().includes(query) || (roll(student) !== '' && roll(student).toLowerCase().includes(query));
}

type Chrome = { palette: AnalysisPalette; styles: AnalysisStyles };

function StudentSearch({ value, onChange, palette, styles }: Chrome & { value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.control}>
      <Ionicons name="search" size={18} color={palette.textSecondary} />
      <AppTextInput value={value} onChangeText={onChange} placeholder="Search by name or roll number"
        placeholderTextColor={palette.textSecondary} accessibilityLabel="Search by name or roll number"
        autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={styles.search} />
      {value.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChange('')}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
          <Ionicons name="close-circle-outline" color={palette.textSecondary} size={20} />
        </Pressable>
      )}
    </View>
  );
}

function StudentPickerModal({ open, students, studentId, onClose, onSelect, palette, styles }: Chrome & {
  open: boolean; students: AnalysisStudent[]; studentId: string; onClose: () => void; onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const reduceMotion = useReducedMotion();
  const visible = useMemo(() => students.filter((entry) => matchesStudent(entry, query.trim().toLowerCase())), [students, query]);
  const close = () => { setQuery(''); onClose(); };

  return (
    <Modal visible={open} animationType={reduceMotion ? 'none' : 'fade'} transparent onRequestClose={close}>
      <Pressable style={styles.overlay} onPress={close} accessible={false}>
        <Pressable accessible={false} accessibilityViewIsModal style={[styles.panel, styles.modal]} onPress={(event) => event.stopPropagation()}>
          <View style={styles.rowTop}>
            <Text accessibilityRole="header" style={[styles.title, styles.nameBlock]}>Select student</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close student picker" onPress={close}
              style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
              <Ionicons name="close" color={palette.textStrong} size={22} />
            </Pressable>
          </View>
          <StudentSearch value={query} onChange={setQuery} palette={palette} styles={styles} />
          <FlatList data={visible} keyExtractor={studentKey} keyboardShouldPersistTaps="handled"
            style={styles.pickerList}
            ListEmptyComponent={<Text style={styles.caption}>No matching students.</Text>}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="radio" accessibilityState={{ selected: studentId === item.student_id }}
                onPress={() => { onSelect(item.student_id); close(); }}
                style={({ pressed }) => [styles.pickerRow, pressed && styles.pressed]}>
                <View style={styles.nameBlock}>
                  <Text style={styles.title}>{item.student_name}</Text>
                  {roll(item) !== '' && <Text style={styles.caption}>{roll(item)}</Text>}
                </View>
                {studentId === item.student_id && <Ionicons name="checkmark" size={22} color={palette.accent} />}
              </Pressable>
            )} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function MarksAnalysisScreen() {
  const { user, session } = useAuth();
  const { staffId, isViewingAsAdmin, viewAsName } = useEffectiveStaffId();
  const authUserId = session?.supabaseSession?.user.id ?? '';
  const identity = user && authUserId ? [user.schoolId, authUserId, user.portalContexts?.activeContextId, staffId].join(':') : '';
  return (
    <MarksAnalysisWorkspace key={identity} identity={identity} authUserId={authUserId} staffId={staffId}
      viewAsName={isViewingAsAdmin ? viewAsName ?? 'Staff member' : undefined} />
  );
}

function MarksAnalysisWorkspace({ identity, authUserId, staffId, viewAsName }: {
  identity: string; authUserId: string; staffId?: string; viewAsName?: string;
}) {
  const { theme, isDark } = useTheme();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const palette = useMemo(() => analysisPalette(theme, isDark), [theme, isDark]);
  const styles = useMemo(() => createAnalysisStyles(palette), [palette]);
  const service = useMemo(() => createTeacherMarksAnalysisService(authUserId, staffId), [authUserId, staffId]);
  const [mode, setMode] = useState<'exam' | 'student'>('exam');
  const [yearId, setYearId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [examType, setExamType] = useState('');
  const [examId, setExamId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RowFilter>('all');
  const listRef = useRef<FlatList<ListRow>>(null);

  const context = useMarksAnalysisRequest(identity, service.assignments, focused);
  const { years, sections, subjects, assignment } = useMemo(() => {
    const assignments = context.data ?? [];
    const distinct = (options: { value: string; label: string }[]) => [...new Map(options.map((option) => [option.value, option])).values()];
    const yearOptions = distinct(assignments.map((row) => asOption(row.academic_year_id, row.academic_year)));
    const year = yearOptions.some((option) => option.value === yearId) ? yearId : yearOptions[0]?.value;
    const inYear = assignments.filter((row) => row.academic_year_id === year);
    const sectionOptions = distinct(inYear.map((row) => asOption(row.class_section_id, `${row.class_name} · ${row.section_name}`)));
    const section = sectionOptions.some((option) => option.value === sectionId) ? sectionId : sectionOptions[0]?.value;
    const inSection = inYear.filter((row) => row.class_section_id === section);
    return {
      years: yearOptions, sections: sectionOptions,
      subjects: inSection.map((row) => asOption(row.subject_id, row.subject_name)),
      assignment: inSection.find((row) => row.subject_id === subjectId) ?? inSection[0],
    };
  }, [context.data, yearId, sectionId, subjectId]);

  const activeSectionId = assignment?.class_section_id;
  const activeSubjectId = assignment?.subject_id;
  const assignmentScope = useMemo(() => activeSectionId && activeSubjectId
    ? { class_section_id: activeSectionId, subject_id: activeSubjectId } : undefined, [activeSectionId, activeSubjectId]);
  const scopeKey = assignmentScope ? `${identity}:${activeSectionId}:${activeSubjectId}` : '';
  const loadScope = useCallback(() => assignmentScope && service.scope(assignmentScope), [assignmentScope, service]);
  const scope = useMarksAnalysisRequest(scopeKey, loadScope, focused);
  const { types, selectedType, exams, selectedExam } = useMemo(() => {
    const available = scope.data?.exams ?? [];
    const typeOptions = [...new Set(available.map((exam) => exam.type))].map((type) => asOption(type, examTypeName(type)));
    const defaultExam = available.find((exam) => exam.has_marks) ?? available[0];
    const type = typeOptions.some((option) => option.value === examType) ? examType : defaultExam?.type;
    const inType = available.filter((exam) => exam.type === type);
    return {
      types: typeOptions, selectedType: type, exams: inType.map((exam) => asOption(exam.id, exam.name)),
      selectedExam: inType.find((exam) => exam.id === examId) ?? inType.find((exam) => exam.has_marks) ?? inType[0],
    };
  }, [scope.data, examType, examId]);

  const roster = scope.data?.students ?? noStudents;
  const selectedStudent = roster.find((student) => student.student_id === studentId);
  const selectedStudentId = selectedStudent?.student_id ?? '';
  const selectedExamId = selectedExam?.id;
  const loadExam = useCallback(() => assignmentScope && selectedExamId ? service.exam(assignmentScope, selectedExamId) : undefined, [assignmentScope, selectedExamId, service]);
  const loadStudent = useCallback(() => assignmentScope && selectedStudentId && selectedType
    ? service.student(assignmentScope, selectedStudentId, selectedType) : undefined,
  [assignmentScope, selectedStudentId, selectedType, service]);
  const exam = useMarksAnalysisRequest(scopeKey && selectedExamId ? `${scopeKey}:${selectedExamId}` : '', loadExam, focused && mode === 'exam');
  const student = useMarksAnalysisRequest(scopeKey && selectedStudentId && selectedType
    ? `${scopeKey}:${selectedStudentId}:${selectedType}` : '', loadStudent, focused && mode === 'student');

  const selectStudent = useCallback((id: string) => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    setStudentId(id);
    setMode('student');
  }, []);

  const visibleStudents = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return (exam.data?.students ?? []).filter((row) =>
      (filter === 'all' || markOutcome(row) === filter) && matchesStudent(row, normalized));
  }, [exam.data, filter, query]);
  const history = student.data?.assessments ?? noAssessments;
  const visibleHistory = useMemo(() =>
    history.filter((entry) => entry.exam.type === selectedType).reverse(),
  [history, selectedType]);
  const assessed = useMemo(() => visibleHistory.filter((entry) => entry.percentage != null).reverse(), [visibleHistory]);

  const renderRow: ListRenderItem<ListRow> = useCallback(({ item }) => (
    'exam' in item
      ? <AssessmentRow assessment={item} palette={palette} styles={styles} />
      : <ExamStudentRow student={item} maximum={exam.data?.max_marks ?? 0} onSelect={selectStudent} palette={palette} styles={styles} />
  ), [exam.data?.max_marks, palette, selectStudent, styles]);

  const changeClass = () => {
    setStudentId('');
    setExamId('');
    setQuery('');
    setFilter('all');
  };

  const empty = (title: string, detail: string) => <AnalysisState title={title} detail={detail} styles={styles} palette={palette} />;
  const error = (title: string, retry: () => void) => (
    <AnalysisState title={title} detail="Check your connection or reload to refresh your assignments."
      icon="alert-circle-outline" action={{ label: 'Try again', onPress: retry }} styles={styles} palette={palette} />
  );
  const examReport = exam.data;
  const studentReport = student.data;

  let details: React.ReactNode;
  if (scope.loading) details = <AnalysisSkeleton styles={styles} />;
  else if (scope.failed) details = error('Could not load this class and subject', scope.retry);
  else if (!selectedType) details = empty('No exams for this subject', 'Exam results will appear here once a paper is set up for this class and subject.');
  else if (mode === 'exam') {
    if (exam.loading) details = <AnalysisSkeleton styles={styles} />;
    else if (exam.failed) details = error('Could not load exam results', exam.retry);
    else if (examReport) {
      const { summary, students, passing_marks, max_marks } = examReport;
      const scores = students.flatMap((row) => row.percentage == null ? [] : [row.percentage]);
      const changes = students.flatMap((row) => row.change == null ? [] : [row.change]);
      const higher = changes.filter((change) => change > 0).length;
      const lower = changes.filter((change) => change < 0).length;
      details = (
        <>
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.sectionHeading}>{examReport.exam.name}</Text>
            <Text style={styles.caption}>{[examDate(examReport.exam.date), `Pass mark ${markNumber(passing_marks)} / ${markNumber(max_marks)}`].filter(Boolean).join(' · ')}</Text>
          </View>
          <MetricStrip styles={styles} items={[
            { label: 'Class average', value: markPercent(summary.average), detail: 'Scored students' },
            { label: 'Highest score', value: markPercent(scores.length ? Math.max(...scores) : null) },
            { label: 'Scored', value: `${summary.assessed} / ${students.length}` },
            { label: 'Pass rate', value: markPercent(summary.assessed ? 100 * summary.at_pass_mark / summary.assessed : null),
              detail: `${summary.at_pass_mark} of ${summary.assessed} scored` },
          ]} />
          {students.length > 0 ? (
            <View style={styles.stack}>
              <OutcomeBreakdown marks={students} palette={palette} styles={styles} />
              <Text accessibilityRole="header" style={styles.sectionHeading}>Student results</Text>
              {changes.length > 0 && (
                <Text style={styles.body}>{higher} higher · {changes.length - higher - lower} unchanged · {lower} lower</Text>
              )}
              <Text style={styles.caption}>
                {changes.length > 0
                  ? `${changes.length} of ${summary.assessed} scored students had an earlier result of the same type and format. Differences are shown in percentage points (pp).`
                  : 'Score changes appear when a student has an earlier scored exam of the same type and format.'}
              </Text>
              <StudentSearch value={query} onChange={setQuery} palette={palette} styles={styles} />
              <View style={styles.pills}>
                {rowFilters.map(({ value, label }) => (
                  <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: filter === value }}
                    onPress={() => setFilter(value)} style={({ pressed }) => [styles.pill, filter === value && styles.pillActive, pressed && styles.pressed]}>
                    <Text style={[styles.modeText, filter === value && styles.modeTextActive]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              {visibleStudents.length === 0 && empty('No matching students', 'Change the filter or search by another name or roll number.')}
            </View>
          ) : empty('No students for this exam', 'No students were enrolled in this section for the selected exam.')}
        </>
      );
    }
  } else if (!selectedStudentId) {
    details = roster.length
      ? empty('Select a student', 'Search the class roster to see exam history and progress for the selected exam type.')
      : empty('No students in this section', 'Select another class and section to view student progress.');
  } else if (student.loading) details = <AnalysisSkeleton styles={styles} />;
  else if (student.failed) details = error('Could not load student progress', student.retry);
  else if (studentReport) {
    const scores = assessed.flatMap((entry) => entry.percentage == null ? [] : [entry.percentage]);
    const last = assessed.at(-1);
    details = (
      <>
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.sectionHeading}>{studentReport.student.student_name}</Text>
          <Text style={styles.caption}>{[assignment?.subject_name, examTypeName(selectedType), roll(studentReport.student)].filter(Boolean).join(' · ')}</Text>
        </View>
        {visibleHistory.length ? (
          <>
            <MetricStrip styles={styles} items={[
              { label: 'Latest score', value: markPercent(last?.percentage ?? null), detail: last?.exam.name },
              { label: 'Average score', value: markPercent(scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null) },
              { label: 'Best score', value: markPercent(scores.length ? Math.max(...scores) : null) },
              { label: 'Exams scored', value: `${scores.length} / ${visibleHistory.length}` },
            ]} />
            {assessed.length > 0 ? <ProgressChart assessed={assessed} palette={palette} styles={styles} />
              : empty('No scored exams yet', 'Absent and unentered results appear in the exam history below.')}
            <OutcomeBreakdown marks={visibleHistory} palette={palette} styles={styles} />
            <Text accessibilityRole="header" style={styles.sectionHeading}>Exam history</Text>
          </>
        ) : empty('No history for this exam type', 'This student has no matching exams in the selected subject and section for this academic year.')}
      </>
    );
  }

  return (
    <View style={styles.root}>
      <StaffHeader title="Marks Analysis" showBackButton minimal />
      {viewAsName && <ViewAsBanner name={viewAsName} />}
      <FlatList<ListRow>
        ref={listRef}
        data={mode === 'exam' ? visibleStudents : visibleHistory}
        keyExtractor={listKey}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        contentContainerStyle={[styles.content, { paddingBottom: staffTabBarReserve(Spacing) }]}
        ListHeaderComponent={
          <View style={styles.stack}>
            <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(260)} style={[styles.panel, styles.hero]}>
              <View style={styles.heroCopy}>
                <Text accessibilityRole="header" style={styles.heroTitle}>Subject performance</Text>
                <Text style={styles.body}>Compare exam marks or follow one student across exams.</Text>
              </View>
              <View style={styles.iconTile}><Ionicons name="stats-chart-outline" size={23} color={palette.accent} /></View>
            </Animated.View>
            {!identity || context.loading ? <AnalysisSkeleton styles={styles} />
              : context.failed ? error('Could not load your teaching assignments', context.retry)
                : !assignment ? empty('No teaching assignments', 'Marks Analysis is available for the classes and subjects assigned to your staff profile.')
                  : (
                    <>
                      <View style={styles.panel}>
                        <Text accessibilityRole="header" style={styles.title}>Teaching assignment</Text>
                        <View style={styles.filters}>
                          <AccountsMarksFilterSelect label="Academic year" value={assignment.academic_year_id} options={years}
                            onChange={(id) => { setYearId(id); setSectionId(''); changeClass(); }} style={styles.filter} />
                          <AccountsMarksFilterSelect label="Class and section" value={assignment.class_section_id} options={sections}
                            onChange={(id) => { setSectionId(id); changeClass(); }} style={styles.filter} />
                          <AccountsMarksFilterSelect label="Subject" value={assignment.subject_id} options={subjects}
                            onChange={(id) => { setSubjectId(id); setExamId(''); setFilter('all'); }} style={styles.filter} />
                        </View>
                        <View style={styles.modeBar}>
                          {(['exam', 'student'] as const).map((view) => (
                            <Pressable key={view} accessibilityRole="button" accessibilityState={{ selected: mode === view }} onPress={() => {
                              if (mode !== view) listRef.current?.scrollToOffset({ offset: 0, animated: false });
                              setMode(view);
                            }}
                              style={({ pressed }) => [styles.mode, mode === view && styles.modeActive, pressed && styles.pressed]}>
                              <Ionicons name={view === 'exam' ? 'bar-chart-outline' : 'person-outline'} size={17}
                                color={mode === view ? palette.accent : palette.textSecondary} />
                              <Text style={[styles.modeText, mode === view && styles.modeTextActive]}>{view === 'exam' ? 'By exam' : 'By student'}</Text>
                            </Pressable>
                          ))}
                        </View>
                        {selectedType && (
                          <View style={styles.filters}>
                            <AccountsMarksFilterSelect label="Exam type" value={selectedType} options={types}
                              onChange={(id) => { setExamType(id); setExamId(''); setFilter('all'); }} style={styles.filter} />
                            {mode === 'exam' && selectedExam && (
                              <AccountsMarksFilterSelect label="Exam" value={selectedExam.id} options={exams}
                                onChange={(id) => { setExamId(id); setFilter('all'); }} style={styles.filter} />
                            )}
                          </View>
                        )}
                        {mode === 'student' && selectedType && scope.data && (
                          <Pressable accessibilityRole="button"
                            accessibilityLabel={selectedStudent ? `Student: ${selectedStudent.student_name}` : 'Choose a student'}
                            accessibilityState={{ disabled: !roster.length, expanded: pickerOpen }}
                            disabled={!roster.length} onPress={() => setPickerOpen(true)}
                            style={({ pressed }) => [styles.control, (pressed || !roster.length) && styles.pressed]}>
                            <Ionicons name="person-outline" color={palette.accent} size={18} />
                            <Text style={styles.controlText}>
                              {selectedStudent ? [selectedStudent.student_name, roll(selectedStudent)].filter(Boolean).join(' · ') : 'Choose a student'}
                            </Text>
                            <Ionicons name="chevron-down" color={palette.accent} size={18} />
                          </Pressable>
                        )}
                      </View>
                      {details}
                    </>
                  )}
          </View>
        }
      />
      <StudentPickerModal open={pickerOpen && mode === 'student'} students={roster} studentId={selectedStudentId}
        onClose={() => setPickerOpen(false)} onSelect={selectStudent} palette={palette} styles={styles} />
    </View>
  );
}
