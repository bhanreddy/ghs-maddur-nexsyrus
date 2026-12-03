import React, { memo, useCallback } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import ScreenLayout from '@/src/components/ScreenLayout';
import StudentHeader from '@/src/components/StudentHeader';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import ExamProgress from '@/src/features/family-results/ExamProgress';
import { ResultBack, ResultsMessage, ResultsSkeleton, useResultFormat, useResultsUI } from '@/src/features/family-results/ResultsUI';
import { examDate, previousResultExam } from '@/src/features/family-results/resultComparison';
import { ResultsStudentScope, useExamResult, useResultExams } from '@/src/features/family-results/useFamilyResults';
import { useRouteFeatureGuard } from '@/src/hooks/useFeatures';
import type { ExamListEntry } from '@/src/services/resultService';
import { t_field } from '@/src/utils/lang';

const resultFeatures = { '/result-details': 'nav.results' } as const;
const examKey = (exam: ExamListEntry) => exam.id;

type ExamRowProps = { exam: ExamListEntry; divided: boolean; open: (exam: ExamListEntry) => void };
const ExamRow = memo(function ExamRow({ exam, divided, open }: ExamRowProps) {
  const { t } = useTranslation();
  const { styles, colors } = useResultsUI();
  const format = useResultFormat();
  const metadata = [format.date(examDate(exam)), exam.academic_year].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" onPress={() => open(exam)} style={({ pressed }) => [styles.row, divided && styles.rowDivider, pressed && styles.pressed]}>
      <View style={styles.rowCopy}>
        <Text style={styles.cardTitle}>{t_field(exam.name, exam.name_te)}</Text>
        {!!metadata && <Text style={styles.caption}>{metadata}</Text>}
        <Text style={styles.figureMeta}>{t('results.subject_count', { count: Number(exam.subjects_count) })}</Text>
      </View>
      <Text style={[styles.value, styles.brandText]}>{format.percent(exam.percentage)}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
    </Pressable>
  );
});

type ResultRoute = { studentId: string; userId: string; type?: string; title?: string; examId?: string; goBack: () => void };
function ResultContent({ studentId, userId, type, title, examId, goBack }: ResultRoute) {
  const { t } = useTranslation();
  const router = useRouter();
  const { styles } = useResultsUI();
  const format = useResultFormat();
  const directResult = useExamResult(studentId, userId, examId);
  const category = directResult.result?.exam_type ?? type;
  const list = useResultExams(studentId, userId, category);
  const singleExam = !examId && list.exams.length === 1 ? list.exams[0] : undefined;
  const singleResult = useExamResult(studentId, userId, singleExam?.id);
  const current = examId ? directResult : singleResult;
  const currentExam = examId ? list.exams.find(exam => exam.id === examId) : singleExam;
  const baseline = currentExam ? previousResultExam(currentExam, list.exams) : null;
  const previous = useExamResult(studentId, userId, baseline?.id);
  const showList = !examId && list.exams.length > 1;
  const open = useCallback((exam: ExamListEntry) => {
    router.push({ pathname: '/result-details', params: { type: exam.exam_type, examId: exam.id, title: exam.name } });
  }, [router]);
  const renderItem = useCallback(({ item, index }: { item: ExamListEntry; index: number }) => (
    <ExamRow exam={item} divided={index > 0} open={open} />
  ), [open]);
  const refresh = async () => { await Promise.all([list.refetch(), current.refetch(), previous.refetch()]); };
  const retryComparison = () => { void (baseline ? previous.refetch() : list.refetch()); };
  const categoryTitle = type ? t(`results.${type}`, { defaultValue: title || type.replace(/[_-]+/g, ' ') }) : title;
  const refreshing = list.isRefreshing || current.isRefreshing || previous.isRefreshing;

  if (showList) return <>
    <View style={[styles.content, styles.listHeading]}>
      <ResultBack onPress={goBack} />
      <Text accessibilityRole="header" style={styles.heading}>{categoryTitle || t('results.exam_results')}</Text>
    </View>
    <FlatList style={styles.scroll} data={list.exams} keyExtractor={examKey} renderItem={renderItem} contentContainerStyle={[styles.content, styles.examList]}
      ListHeaderComponent={<Text style={[styles.caption, styles.listCount]}>{t('results.exam_count', { count: list.exams.length })}</Text>}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />} />
  </>;

  const result = current.result;
  const listPending = Boolean(category && !list.data && !list.error);
  const resultPending = Boolean((examId || singleExam) && !current.data && !current.error);
  const pending = (!examId && listPending) || resultPending;
  const failure = current.error || (!examId && list.error);
  const comparisonState = previous.result ? 'ready'
    : (!list.data && list.error) || (baseline && previous.error) ? 'failed'
    : listPending || (baseline && !previous.data) ? 'loading'
    : 'unavailable';

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={styles.headingBlock}>
        <ResultBack onPress={goBack} />
        {result ? (
          <View style={styles.examHeading}>
            <View style={styles.rowCopy}>
              <Text accessibilityRole="header" style={styles.heading}>{t_field(result.exam_name, result.exam_name_te)}</Text>
              {currentExam ? <Text style={styles.caption}>{[format.date(examDate(currentExam)), currentExam.academic_year].filter(Boolean).join(' · ')}</Text> : null}
            </View>
            <View style={styles.right}>
              <Text style={styles.caption}>{t('results.overall')}</Text>
              <Text style={[styles.stat, styles.brandText]}>{format.percent(result.percentage)}</Text>
              <Text style={styles.figureMeta}>{t('results.total_marks', { obtained: format.number(result.total_obtained), max: format.number(result.total_max) })}</Text>
            </View>
          </View>
        ) : <Text accessibilityRole="header" style={styles.heading}>{examId ? title || t('results.exam_results') : categoryTitle || t('results.exam_results')}</Text>}
      </View>
      {result ? <ExamProgress result={result} previous={previous.result} comparisonState={comparisonState} retryComparison={retryComparison} />
        : pending ? <ResultsSkeleton />
        : failure ? <ResultsMessage title={t('results.load_error')} retry={refresh} />
        : <ResultsMessage title={t(examId || singleExam ? 'results.details_empty' : 'results.empty')} message={t('results.empty_help')} />}
    </ScrollView>
  );
}

function ResultDetailsScreen() {
  const { type, title, examId } = useLocalSearchParams<{ type?: string; title?: string; examId?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { styles } = useResultsUI();
  const enabled = useRouteFeatureGuard(resultFeatures);
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/results');
  }, [router]);
  return (
    <ScreenLayout>
      <StudentHeader title={t('menu.results')} />
      {enabled ? <ResultsStudentScope enabled={enabled}>{student => student.studentId && student.userId ? (
        <ResultContent key={`${student.studentId}:${type}:${examId}`} studentId={student.studentId} userId={student.userId} type={type} title={title} examId={examId} goBack={goBack} />
      ) : (
        <View style={styles.content}>
          <ResultBack onPress={goBack} />
          {student.error || student.missing ? <ResultsMessage title={t('results.profile_error')} retry={student.refetch} />
            : student.eligible ? <ResultsSkeleton /> : <ResultsMessage title={t('results.access_denied')} />}
        </View>
      )}</ResultsStudentScope> : null}
    </ScreenLayout>
  );
}

export default function ResultDetails() {
  return <ErrorBoundary><ResultDetailsScreen /></ErrorBoundary>;
}
