import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { StudentResultDetail, SubjectResult } from '@/src/services/resultService';
import { t_field } from '@/src/utils/lang';
import { compareResultSubjects, resultNumber } from './resultComparison';
import { ResultsMessage, ResultsSkeleton, useResultFormat, useResultsUI } from './ResultsUI';

type ComparisonState = 'ready' | 'loading' | 'failed' | 'unavailable';

type ProgressProps = {
  result: StudentResultDetail;
  previous?: StudentResultDetail;
  comparisonState: ComparisonState;
  retryComparison: () => void;
};

export default function ExamProgress({ result, previous, comparisonState, retryComparison }: ProgressProps) {
  const { t } = useTranslation();
  const { styles, colors, ink } = useResultsUI();
  const format = useResultFormat();
  const currentName = t_field(result.exam_name, result.exam_name_te);
  const previousName = previous && t_field(previous.exam_name, previous.exam_name_te);
  const { rows, overall } = useMemo(() => compareResultSubjects(result.subjects ?? [], previous?.subjects ?? []), [result.subjects, previous?.subjects]);
  const deltaColor = (delta: number) => delta > 0 ? ink.up : delta < 0 ? ink.down : colors.textSecondary;
  const subjectMarks = (subject: SubjectResult | null) => {
    if (!subject) return '—';
    if (subject.is_absent) return t('results.absent');
    return resultNumber(subject.marks_obtained) === null ? '—' : `${format.number(subject.marks_obtained)} / ${format.number(subject.max_marks)}`;
  };

  return <>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{t('results.score_change')}</Text>
      {comparisonState === 'loading' ? <ResultsSkeleton /> : null}
      {comparisonState === 'failed' ? <ResultsMessage title={t('results.comparison_error')} retry={retryComparison} /> : null}
      {comparisonState === 'unavailable' ? <ResultsMessage title={t('results.no_previous')} message={t('results.no_previous_help')} /> : null}
      {comparisonState === 'ready' && !overall ? <ResultsMessage title={t('results.no_common')} message={t('results.no_common_help')} /> : null}
      {overall && previousName ? (
        <View style={[styles.card, styles.comparisonCard]}>
          <View style={styles.comparisonTop}>
            <Text style={[styles.comparisonValue, { color: deltaColor(overall.delta) }]}>{format.points(overall.delta)}</Text>
            <View style={styles.comparisonText}>
              <Text style={styles.cardTitle}>{t(overall.delta > 0 ? 'results.improved' : overall.delta < 0 ? 'results.lower' : 'results.steady')}</Text>
              <Text style={styles.caption}>{t('results.vs_exam', { exam: previousName })}</Text>
            </View>
          </View>
          <View style={styles.chart}>
            {[
              { label: previousName, score: overall.previous, bar: styles.previousBar, key: 'previous' },
              { label: currentName, score: overall.current, bar: styles.currentBar, key: 'current' },
            ].map(({ label, score, bar, key }) => (
              <View key={key} style={styles.chartRow}>
                <Text style={styles.chartLabel}>{label}</Text>
                <View style={styles.chartRail} importantForAccessibility="no-hide-descendants">
                  <View style={styles.middleTick} />
                  <View style={[styles.chartBar, bar, { width: `${Math.max(0, Math.min(100, score))}%` }]} />
                </View>
                <Text style={[styles.chartScore, key === 'current' && styles.brandText]}>{format.percent(score)}</Text>
              </View>
            ))}
            <View style={styles.chartRow} accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden>
              <View style={styles.chartLabel} />
              <View style={styles.chartTicks}>
                {[0, 50, 100].map(tick => <Text key={tick} style={styles.figureMeta}>{format.number(tick)}</Text>)}
              </View>
              <View style={styles.chartScore} />
            </View>
          </View>
          <Text style={styles.caption}>{t('results.matched_subjects', { count: overall.count })}</Text>
        </View>
      ) : null}
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{t('results.subject_marks')}</Text>
      {rows.length ? (
        <View style={styles.list}>
          <View style={[styles.tableRow, styles.tableHeader]}>
            <Text style={[styles.label, styles.subjectCol]}>{t('results.subject')}</Text>
            {previousName ? <Text style={[styles.label, styles.scoreCol]}>{previousName}</Text> : null}
            <Text style={[styles.label, styles.brandText, previousName ? styles.scoreCol : styles.singleScoreCol]}>{previousName ? currentName : t('results.marks')}</Text>
            {previousName ? <Text style={[styles.label, styles.changeCol]}>{t('results.change')}</Text> : null}
          </View>
          {rows.map(({ subject, earlier, comparison }, index) => (
            <View key={`${subject.subject}:${index}`} style={[styles.tableRow, styles.rowDivider]}>
              <Text style={[styles.body, styles.subjectCol]}>{t_field(subject.subject, subject.subject_te || subject.name_te)}</Text>
              {previousName ? <Text style={[styles.figureMeta, styles.scoreCol]}>{subjectMarks(earlier)}</Text> : null}
              <Text style={[styles.figureMeta, previousName ? styles.scoreCol : styles.singleScoreCol, { color: subject.is_absent ? ink.down : colors.textStrong }]}>{subjectMarks(subject)}</Text>
              {previousName ? (
                <Text style={[styles.figureMeta, styles.changeCol, comparison && { color: deltaColor(comparison.delta) }]}>
                  {comparison ? format.points(comparison.delta) : '—'}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : <ResultsMessage title={t('results.no_subject_marks')} />}
    </View>
  </>;
}
