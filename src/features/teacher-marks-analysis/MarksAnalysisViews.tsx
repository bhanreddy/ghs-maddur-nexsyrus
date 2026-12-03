import React, { memo } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { examCategoryFor } from '@/src/constants/examCategories';
import { Radii, SettingsDesign, Spacing, Typography, type Theme } from '@/src/theme/themes';
import type { AnalysisMark, ExamStudentMark, StudentAssessment } from '@/src/services/teacherMarksAnalysisService';

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const markNumber = (value: number | null) => value == null ? '—' : numberFormat.format(value);
export const markPercent = (value: number | null) => value == null ? '—' : `${markNumber(value)}%`;
export const examDate = (date: string | null) => date ? dateFormat.format(new Date(`${date}T00:00:00Z`)) : null;
export const examTypeName = (type: string) => {
  const known = examCategoryFor(type).title;
  return known === type ? type.replace(/[_-]/g, ' ').replace(/^./, (letter) => letter.toUpperCase()) : known;
};

export type AnalysisStyles = ReturnType<typeof createAnalysisStyles>;
export type AnalysisPalette = ReturnType<typeof analysisPalette>;

export function analysisPalette(theme: Theme, isDark: boolean) {
  const { brand, semantic } = SettingsDesign;
  const { colors } = theme;
  return {
    ...colors,
    accent: isDark ? brand.onDark : brand.primary,
    accentSurface: isDark ? colors.card : brand.primaryLight,
    accentBorder: isDark ? colors.border : brand.primaryBorder,
    positive: isDark ? semantic.successOnDark : semantic.success,
    negative: isDark ? semantic.dangerOnDark : semantic.danger,
    caution: isDark ? semantic.warningOnDark : semantic.warning,
    positiveSurface: isDark ? colors.background : semantic.successLight,
    negativeSurface: isDark ? colors.background : semantic.dangerLight,
    cautionSurface: isDark ? colors.background : semantic.warningLight,
    track: isDark ? colors.border : brand.primaryLight,
  };
}

const labels: Record<AnalysisMark['state'], string> = {
  assessed: 'Scored', absent: 'Absent', medical_absence: 'Medical absence', unsubmitted: 'Not entered',
  pending: 'Pending', exempt: 'Exempt', withheld: 'Withheld', invalid: 'Needs review',
};

export function MarkStatus({ mark, palette, styles }: {
  mark: AnalysisMark; palette: AnalysisPalette; styles: AnalysisStyles;
}) {
  const below = mark.meets_pass_mark === false;
  const met = mark.meets_pass_mark === true;
  const missing = ['unsubmitted', 'pending', 'invalid'].includes(mark.state);
  const label = below ? 'Below pass mark' : met ? 'Met pass mark' : labels[mark.state];
  const color = below ? palette.negative : met ? palette.positive : missing ? palette.caution : palette.textSecondary;
  const backgroundColor = below ? palette.negativeSurface : met ? palette.positiveSurface : missing ? palette.cautionSurface : palette.background;
  return <Text style={[styles.status, { color, backgroundColor }]}>{label}</Text>;
}

export function AnalysisState({ title, detail, icon = 'information-circle-outline', action, palette, styles }: {
  title: string;
  detail?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  action?: { label: string; onPress: () => void };
  palette: AnalysisPalette;
  styles: AnalysisStyles;
}) {
  return (
    <View style={[styles.panel, styles.empty]}>
      <View style={styles.iconTile}><Ionicons name={icon} size={22} color={palette.accent} /></View>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {detail && <Text style={[styles.caption, styles.center]}>{detail}</Text>}
      {action && (
        <Pressable accessibilityRole="button" onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function AnalysisSkeleton({ styles }: { styles: AnalysisStyles }) {
  return (
    <View accessibilityLabel="Loading marks analysis" accessibilityState={{ busy: true }} style={styles.panel}>
      <View style={[styles.skeleton, { width: '38%', height: 18 }]} />
      <View style={[styles.skeleton, { width: '68%', height: 16 }]} />
      <View style={[styles.skeleton, { width: '100%', height: 56 }]} />
    </View>
  );
}

export function MetricStrip({ items, styles }: {
  items: { label: string; value: string; detail?: string }[]; styles: AnalysisStyles;
}) {
  return (
    <View style={styles.metrics}>
      {items.map(({ label, value, detail }) => (
        <View key={label} style={styles.metric}>
          <Text style={styles.caption}>{label}</Text>
          <Text style={styles.metricValue}>{value}</Text>
          {detail && <Text style={styles.caption}>{detail}</Text>}
        </View>
      ))}
    </View>
  );
}

export const ExamStudentRow = memo(function ExamStudentRow({ student, maximum, onSelect, palette, styles }: {
  student: ExamStudentMark; maximum: number; onSelect: (id: string) => void; palette: AnalysisPalette; styles: AnalysisStyles;
}) {
  const { change, previous } = student;
  const changeColor = change == null || change === 0 ? palette.textSecondary : change > 0 ? palette.positive : palette.negative;
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens this student's subject history"
      onPress={() => onSelect(student.student_id)}
      style={({ pressed }) => [styles.panel, styles.row, pressed && styles.pressed]}>
      <View style={styles.rowTop}>
        <View style={styles.nameBlock}>
          <Text style={styles.title}>{student.student_name}</Text>
          {student.roll_number != null && <Text style={styles.caption}>Roll {student.roll_number}</Text>}
        </View>
        <View style={styles.scoreBlock}>
          <Text style={styles.score}>{student.score == null ? '—' : `${markNumber(student.score)} / ${markNumber(maximum)}`}</Text>
          {student.percentage != null && <Text style={styles.caption}>{markPercent(student.percentage)}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color={palette.accent} />
      </View>
      <View style={styles.rowMeta}>
        <MarkStatus mark={student} palette={palette} styles={styles} />
        {previous && change != null && (
          <View style={styles.change}>
            <Ionicons name={change > 0 ? 'arrow-up' : change < 0 ? 'arrow-down' : 'remove'} color={changeColor} size={14} />
            <Text style={[styles.caption, { color: changeColor, flexShrink: 1 }]}>
              {change > 0 ? '+' : ''}{markNumber(change)} pp vs {previous.exam_name}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const componentLabels = {
  participation: 'Participation', written_work: 'Written work', project_work: 'Project work', slip_test: 'Slip test',
};

export const AssessmentRow = memo(function AssessmentRow({ assessment, palette, styles }: {
  assessment: StudentAssessment; palette: AnalysisPalette; styles: AnalysisStyles;
}) {
  const { exam, components } = assessment;
  const subtitle = [examTypeName(exam.type), examDate(exam.date)].filter(Boolean).join(' · ');
  return (
    <View style={[styles.panel, styles.row]}>
      <View style={styles.rowTop}>
        <View style={styles.nameBlock}>
          <Text style={styles.title}>{exam.name}</Text>
          <Text style={styles.caption}>{subtitle}</Text>
        </View>
        <View style={styles.scoreBlock}>
          <Text style={styles.score}>{assessment.score == null ? '—' : `${markNumber(assessment.score)} / ${markNumber(assessment.max_marks)}`}</Text>
          {assessment.percentage != null && <Text style={styles.caption}>{markPercent(assessment.percentage)}</Text>}
        </View>
      </View>
      <View style={styles.rowMeta}>
        <MarkStatus mark={assessment} palette={palette} styles={styles} />
        <Text style={styles.caption}>Pass mark {markNumber(assessment.passing_marks)}</Text>
      </View>
      {components.length > 0 && (
        <View style={styles.components}>
          {components.map(({ key, score, max_marks }) => (
            <View key={key} style={styles.component}>
              <Text style={styles.caption}>{componentLabels[key]}</Text>
              <Text style={styles.body}>{markNumber(score)} / {markNumber(max_marks)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
});

export function ProgressChart({ assessed, styles }: { assessed: StudentAssessment[]; styles: AnalysisStyles }) {
  const recent = assessed.slice(-6);
  const spoken = recent.map(({ exam, percentage }) => `${exam.name} ${markPercent(percentage)}`).join(', ');
  const hasUndatedExam = recent.some(({ exam }) => !exam.date);
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>Score progression</Text>
      <Text style={styles.caption}>
        {recent.length < assessed.length ? 'Latest 6 scored exams' : 'Scored exams'} · {hasUndatedExam ? 'Uses record date when exam date is unavailable' : 'Oldest to newest'}
      </Text>
      <View style={styles.chart} accessible accessibilityRole="image" accessibilityLabel={`Score progression. ${spoken}`}>
        <View style={styles.chartScale} importantForAccessibility="no">
          <Text style={styles.caption}>100%</Text>
          <Text style={styles.caption}>0%</Text>
        </View>
        <View style={styles.chartBars}>
          {recent.map(({ exam, percentage }) => (
            <View key={exam.id} style={styles.chartColumn}>
              <Text style={[styles.caption, styles.chartValue]} adjustsFontSizeToFit numberOfLines={1}>{markPercent(percentage)}</Text>
              <View style={styles.track}>
                <View style={[styles.fill, { height: `${percentage ?? 0}%` }]} />
              </View>
              <Text style={[styles.caption, styles.center]} numberOfLines={1}>{exam.name}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function createAnalysisStyles(p: AnalysisPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: p.background },
    content: { width: '100%', maxWidth: 1040, alignSelf: 'center', paddingTop: Spacing.md, paddingHorizontal: Spacing.md },
    stack: { gap: Spacing.sm },
    panel: { backgroundColor: p.card, borderColor: p.border, borderWidth: 1, borderRadius: Radii.xl, padding: Spacing.md, gap: Spacing.sm },
    hero: { flexDirection: 'row', alignItems: 'center', backgroundColor: p.accentSurface, borderColor: p.accentBorder, borderBottomWidth: 2 },
    heroCopy: { flex: 1, gap: Spacing.xxs },
    heroTitle: { ...Typography.heading, color: p.textStrong },
    iconTile: { width: 44, height: 44, backgroundColor: p.card, borderColor: p.accentBorder, borderWidth: 1, borderRadius: Radii.lg, alignItems: 'center', justifyContent: 'center' },
    sectionHeading: { ...Typography.subheading, color: p.textStrong },
    title: { ...Typography.title, color: p.textStrong },
    body: { ...Typography.body, color: p.text },
    caption: { ...Typography.caption, color: p.textSecondary },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
    filter: { flexBasis: 134, minWidth: 120, flexGrow: 1 },
    historyFilter: { flexBasis: 'auto', flexGrow: 0 },
    modeBar: { flexDirection: 'row', padding: Spacing.xxs, gap: Spacing.xxs, borderRadius: Radii.lg, backgroundColor: p.track },
    mode: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: Spacing.xs, paddingHorizontal: Spacing.xs, borderRadius: Radii.md },
    modeActive: { backgroundColor: p.card },
    modeText: { ...Typography.caption, fontWeight: '700', color: p.text, flexShrink: 1, textAlign: 'center' },
    modeTextActive: { color: p.accent },
    control: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 46, borderColor: p.border, borderWidth: 1, borderRadius: Radii.md, paddingHorizontal: Spacing.sm },
    controlText: { ...Typography.body, color: p.textStrong, flex: 1, fontWeight: '600' },
    search: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, flex: 1, minWidth: 0, marginBottom: 0, color: p.textStrong, fontSize: 15 },
    clear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
    pill: { borderRadius: Radii.pill, paddingHorizontal: Spacing.sm, minHeight: 44, justifyContent: 'center', backgroundColor: p.card, borderWidth: 1, borderColor: p.border },
    pillActive: { borderColor: p.accent, backgroundColor: p.accentSurface },
    metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
    metric: { flexBasis: 132, flexGrow: 1, gap: Spacing.xxs, backgroundColor: p.card, padding: Spacing.sm, borderRadius: Radii.lg, borderWidth: 1, borderColor: p.border, borderBottomWidth: 2 },
    metricValue: { ...Typography.stat, fontSize: 25, lineHeight: 31, color: p.textStrong, fontVariant: ['tabular-nums'] },
    empty: { alignItems: 'center', paddingVertical: Spacing.lg },
    center: { textAlign: 'center' },
    action: { backgroundColor: p.accentSurface, borderRadius: Radii.md, minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.md },
    actionText: { ...Typography.title, color: p.accent },
    skeleton: { borderRadius: Radii.md, backgroundColor: p.track },
    pressed: { opacity: 0.72 },
    row: { marginTop: Spacing.xs },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    nameBlock: { flex: 1, minWidth: 0, gap: Spacing.xxs },
    scoreBlock: { alignItems: 'flex-end', gap: Spacing.xxs },
    score: { ...Typography.subheading, color: p.textStrong, fontVariant: ['tabular-nums'] },
    rowMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.xs },
    status: { ...Typography.caption, fontWeight: '700', paddingHorizontal: Spacing.xs, paddingVertical: Spacing.xxs, borderRadius: Radii.sm, overflow: 'hidden' },
    change: { flexDirection: 'row', flexShrink: 1, alignItems: 'center', gap: Spacing.xxs },
    components: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, paddingTop: Spacing.xs, borderTopWidth: 1, borderColor: p.border },
    component: { flexBasis: 118, flexGrow: 1, backgroundColor: p.background, borderRadius: Radii.md, padding: Spacing.xs },
    chart: { marginTop: Spacing.xs, flexDirection: 'row', gap: Spacing.xs, alignItems: 'flex-start' },
    chartScale: { height: 120, marginTop: 22, justifyContent: 'space-between' },
    chartBars: { flex: 1, flexDirection: 'row', gap: Spacing.xxs },
    chartColumn: { flex: 1, minWidth: 0, alignItems: 'center', gap: Spacing.xxs },
    chartValue: { minHeight: 18, textAlign: 'center', color: p.accent, fontWeight: '700', width: '100%' },
    track: { height: 120, width: '90%', maxWidth: 64, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: Radii.sm, backgroundColor: p.track },
    fill: { backgroundColor: p.accent, borderTopLeftRadius: Radii.sm, borderTopRightRadius: Radii.sm },
    overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.md, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
    modal: { width: '100%', maxWidth: 480, height: '72%', maxHeight: 540, gap: Spacing.xs, overflow: 'hidden' },
    pickerList: { flex: 1, minHeight: 0 },
    pickerRow: { minHeight: 54, padding: Spacing.xs, borderBottomWidth: 1, borderColor: p.border, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  });
}
