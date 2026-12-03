import React from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import StudentHeader from '@/src/components/StudentHeader';
import ScreenLayout from '@/src/components/ScreenLayout';
import { TourScrollView, TourTarget } from '@/src/features/app-tour';
import { ResultsMessage, ResultsSkeleton, useResultFormat, useResultsUI } from '@/src/features/family-results/ResultsUI';
import { examDate, resultNumber } from '@/src/features/family-results/resultComparison';
import { ResultsStudentScope, useResultExams } from '@/src/features/family-results/useFamilyResults';
import { useFeatureGuard } from '@/src/hooks/useFeatures';
import { useStudentQuery } from '@/src/hooks/useStudentQuery';
import type { ExamSummary } from '@/src/services/resultService';
import { t_field } from '@/src/utils/lang';

function ExamOverview({ studentId, userId }: { studentId: string; userId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { styles, colors } = useResultsUI();
  const format = useResultFormat();
  const summary = useStudentQuery<ExamSummary[]>(`/results/summary/student/${studentId}`, `results:summary:${studentId}`, 90_000, userId);
  const categories = Array.isArray(summary.data) ? summary.data : [];
  // The summary is grouped by each category's latest dated exam. Ignore null dates
  // when picking the latest category because PostgreSQL sorts nulls first in DESC.
  const latestCategory = categories.reduce<ExamSummary | undefined>((latest, category) => {
    const date = Date.parse(category.last_exam_date ?? '');
    const bestDate = latest ? Date.parse(latest.last_exam_date ?? '') : NaN;
    return !latest || (Number.isFinite(date) && (!Number.isFinite(bestDate) || date > bestDate)) ? category : latest;
  }, undefined);
  const latestList = useResultExams(studentId, userId, latestCategory?.exam_type);
  const latest = latestList.exams[0];
  const categoryName = (type: string) => t(`results.${type}`, { defaultValue: type.replace(/[_-]+/g, ' ') });
  const refresh = async () => {
    await Promise.all([summary.refetch(), latestList.refetch()]);
  };

  return (
    <TourTarget id="screen.results.workspace" native>
      <TourScrollView style={styles.scroll} contentContainerStyle={[styles.content, styles.tabContent]}
        refreshControl={<RefreshControl refreshing={summary.isRefreshing || latestList.isRefreshing} onRefresh={refresh} />}>
        <Text accessibilityRole="header" style={styles.heading}>{t('results.exam_results')}</Text>
        {!summary.data && !summary.error ? <ResultsSkeleton /> : null}
        {!summary.data && summary.error ? <ResultsMessage title={t('results.load_error')} retry={summary.refetch} /> : null}
        {summary.data && !categories.length ? <ResultsMessage title={t('results.empty')} message={t('results.empty_help')} /> : null}
        {latest ? (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/result-details', params: { type: latest.exam_type, examId: latest.id, title: latest.name } })}
            style={({ pressed }) => [styles.card, styles.featured, pressed && styles.pressed]}>
            <Text style={[styles.label, styles.brandText]}>{t('results.latest')}</Text>
            <View style={styles.featuredBody}>
              <View style={styles.rowCopy}>
                <Text style={styles.sectionTitle}>{t_field(latest.name, latest.name_te)}</Text>
                {!!examDate(latest) && <Text style={styles.caption}>{format.date(examDate(latest))}</Text>}
              </View>
              <Text style={[styles.stat, styles.brandText]}>{format.percent(latest.percentage)}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </View>
          </Pressable>
        ) : null}
        {categories.length ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{t('results.by_category')}</Text>
            <View style={styles.list}>
              {categories.map(({ exam_type: type, exam_count: count }, index) => {
                const title = categoryName(type);
                return <Pressable key={type} accessibilityRole="button" onPress={() => router.push({ pathname: '/result-details', params: { type, title } })}
                  style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}>
                  <Text style={[styles.cardTitle, styles.rowCopy]}>{title}</Text>
                  <Text style={styles.figureMeta}>{t('results.exam_count', { count: resultNumber(count) ?? 0 })}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                </Pressable>;
              })}
            </View>
          </View>
        ) : null}
      </TourScrollView>
    </TourTarget>
  );
}

export default function ResultsScreen() {
  const enabled = useFeatureGuard('nav.results');
  const { t } = useTranslation();
  const { styles } = useResultsUI();

  return <ScreenLayout>
    <TourTarget id="screen.results.overview"><StudentHeader title={t('menu.results')} /></TourTarget>
    {enabled ? <ResultsStudentScope enabled={enabled}>{student => student.studentId && student.userId ? (
      <ExamOverview key={student.studentId} studentId={student.studentId} userId={student.userId} />
    ) : student.eligible ? (
      <View style={styles.content}>
        {student.error || student.missing ? <ResultsMessage title={t('results.profile_error')} retry={student.refetch} /> : <ResultsSkeleton />}
      </View>
    ) : null}</ResultsStudentScope> : null}
  </ScreenLayout>;
}
