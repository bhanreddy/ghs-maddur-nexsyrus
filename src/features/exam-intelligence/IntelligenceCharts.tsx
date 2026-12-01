import React, { useEffect, useId, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../hooks/useTheme';
import { ExamIntelligenceService as api } from '../../services/examIntelligenceService';
import type { Comparison, Filters, SubjectSummary } from '../../services/examIntelligenceService';
import { Action, fmt, Section } from './IntelligencePrimitives';
import { intelligenceColors as C, intelligenceTheme, subjectColor } from './palette';
import { useMeasuredWidth, useWorkspaceLayout } from './ResponsiveLayout';
import { SubjectStudents, subjectStudentFilters } from './StudentDirectory';
import type { PanelProps } from './WorkspacePanels';
const chartFont = Platform.OS === 'ios' ? 'System' : Platform.OS === 'web' ? 'system-ui, -apple-system, sans-serif' : 'sans-serif';
const row = {
  flexDirection: 'row' as const,
  flexWrap: 'wrap' as const,
  alignItems: 'center' as const,
  gap: 12
};
function PlotFrame({
  label,
  children
}: {
  label: string;
  children: (width: number) => React.ReactNode;
}) {
  const layout = useWorkspaceLayout(),
    measure = useMeasuredWidth(layout.width - 2 * layout.gutter - (layout.phone ? 28 : 40));
  return <View onLayout={measure.onLayout} accessible accessibilityRole="image" accessibilityLabel={label} style={{
    width: '100%',
    minWidth: 0
  }}>{children(measure.width)}</View>;
}
export function Legend({
  label,
  color
}: {
  label: string;
  color: string;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark);
  return <View style={{
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  }}><View style={{
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: color
    }} /><Text style={{
      color: t.muted,
      fontSize: 11
    }}>{label}</Text></View>;
}
export function MetricCards(p: PanelProps) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    measure = useMeasuredWidth(layout.width - 2 * layout.gutter);
  const columns = measure.width >= 900 ? 4 : 2,
    gap = layout.phone ? 10 : 14,
    cardWidth = Math.floor((measure.width - gap * (columns - 1)) / columns);
  const cards: {
    title: string;
    value: string;
    note: string;
    color: string;
    tint: string;
    icon: keyof typeof Ionicons.glyphMap;
    press: () => void;
    ratio?: number | null;
  }[] = [{
    title: 'Learners in focus',
    value: fmt(p.report.summary.students),
    note: `${p.report.subjects.length} scheduled subject cohorts`,
    color: C.violet,
    tint: t.violetTint,
    icon: 'people-outline',
    press: () => p.onStudents()
  }, {
    title: 'Participation',
    value: fmt(p.report.summary.participation.percentage, '%'),
    note: `${p.report.summary.participation.numerator} of ${p.report.summary.participation.denominator} result entries`,
    color: C.teal,
    tint: t.tealTint,
    icon: 'checkmark-circle-outline',
    ratio: p.report.summary.participation.percentage,
    press: () => p.onStudents('absent')
  }, {
    title: 'Marks entry complete',
    value: fmt(p.report.summary.entry_completion.percentage, '%'),
    note: `${p.report.summary.entry_completion.numerator} of ${p.report.summary.entry_completion.denominator} entries`,
    color: C.amber,
    tint: t.amberTint,
    icon: 'layers-outline',
    ratio: p.report.summary.entry_completion.percentage,
    press: () => p.onStudents('unsubmitted')
  }, {
    title: 'Support opportunities',
    value: fmt(p.report.summary.needing_support),
    note: 'Learners below a configured paper pass mark',
    color: C.coral,
    tint: t.coralTint,
    icon: 'heart-outline',
    press: () => p.onStudents('support')
  }];
  return <View onLayout={measure.onLayout} style={{
    ...row,
    gap,
    alignItems: 'stretch'
  }}>{cards.map(card => <Pressable key={card.title} accessibilityRole="button" accessibilityLabel={`${card.title}: ${card.value}. ${card.note}`} onPress={card.press} style={({
      pressed
    }) => ({
      width: cardWidth,
      minWidth: 0,
      minHeight: layout.phone ? 142 : 158,
      padding: layout.phone ? 12 : 16,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
      opacity: pressed ? .8 : 1,
      shadowColor: '#49457B',
      shadowOffset: {
        width: 0,
        height: 5
      },
      shadowOpacity: isDark ? 0 : .045,
      shadowRadius: 14,
      gap: layout.phone ? 8 : 10
    })}>
    <View style={{
        ...row,
        justifyContent: 'space-between'
      }}><View style={{
          width: layout.phone ? 28 : 32,
          height: layout.phone ? 28 : 32,
          backgroundColor: card.tint,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center'
        }}><Ionicons name={card.icon} size={layout.phone ? 17 : 19} color={isDark ? '#E3DAFF' : card.color} /></View><Ionicons name="arrow-up-right-box-outline" size={16} color={t.muted} /></View>
    <View style={{
        gap: 4
      }}><Text style={{
          color: t.muted,
          fontWeight: '600',
          fontSize: 12
        }}>{layout.phone && card.title === 'Marks entry complete' ? 'Entry complete' : layout.phone && card.title === 'Support opportunities' ? 'Support focus' : card.title}</Text><Text style={{
          color: isDark ? '#F0F1FF' : card.color,
          fontSize: layout.phone ? 27 : 32,
          lineHeight: layout.phone ? 33 : 39,
          letterSpacing: -1,
          fontWeight: '800',
          fontVariant: ['tabular-nums']
        }}>{card.value}</Text></View>
    {card.ratio != null && <View style={{
        height: 5,
        backgroundColor: card.tint,
        borderRadius: 5
      }}><View style={{
          width: `${Math.max(0, Math.min(100, card.ratio))}%`,
          height: 5,
          borderRadius: 5,
          backgroundColor: card.color
        }} /></View>}
    <Text style={{
        color: t.muted,
        fontSize: 11,
        lineHeight: 17
      }}>{layout.phone && card.ratio != null ? `${card.ratio == null ? '—' : card.title === 'Participation' ? p.report.summary.participation.numerator : p.report.summary.entry_completion.numerator} / ${card.title === 'Participation' ? p.report.summary.participation.denominator : p.report.summary.entry_completion.denominator} entries` : layout.phone && card.title === 'Support opportunities' ? 'Below a paper pass mark' : card.note}</Text>
  </Pressable>)}</View>;
}
const subjectMetrics = ['Mean score', 'Pass rate', 'Participation', 'Marks entry'] as const;
type SubjectMetric = typeof subjectMetrics[number];

function subjectMetric(cohorts: SubjectSummary[], metric: SubjectMetric) {
  const { numerator, denominator } = cohorts.reduce((total, cohort) => {
    if (metric === 'Mean score') {
      return {
        numerator: total.numerator + (cohort.statistics.mean ?? 0) * cohort.statistics.n,
        denominator: total.denominator + cohort.statistics.n
      };
    }
    const fraction = metric === 'Pass rate' ? cohort.pass : metric === 'Participation' ? cohort.participation : cohort.entry_completion;
    return {
      numerator: total.numerator + fraction.numerator,
      denominator: total.denominator + fraction.denominator
    };
  }, { numerator: 0, denominator: 0 });

  return {
    value: denominator ? numerator / denominator * (metric === 'Mean score' ? 1 : 100) : null,
    coverage: metric === 'Mean score' ? `${denominator} assessed` : `${numerator} of ${denominator} entries`
  };
}

function assessedClassResults(cohorts: readonly SubjectSummary[]) {
  const subjects = new Map<string, { scoreTotal: number; assessed: number }>();
  let marksEarned = 0;
  let marksPossible = 0;
  for (const { subject_id, max_marks, statistics: { mean, n } } of cohorts) {
    if (mean == null || n === 0 || max_marks <= 0) continue;
    const possible = max_marks * n;
    marksEarned += mean / 100 * possible;
    marksPossible += possible;

    const subject = subjects.get(subject_id) ?? { scoreTotal: 0, assessed: 0 };
    subject.scoreTotal += mean * n;
    subject.assessed += n;
    subjects.set(subject_id, subject);
  }

  let sumOfSubjectMeans = 0;
  for (const { scoreTotal, assessed } of subjects.values()) sumOfSubjectMeans += scoreTotal / assessed;
  return {
    percentage: marksPossible ? marksEarned / marksPossible * 100 : null,
    average: subjects.size ? sumOfSubjectMeans / subjects.size : null
  };
}

function useAllSubjectCohorts({ filters, refresh, report }: PanelProps) {
  const { academic_year_id, exam_type, exam_id, class_section_id } = filters;
  const subjectFiltered = Boolean(filters.subject_id);
  const classFilters = useMemo<Filters>(() => ({ academic_year_id, exam_type, exam_id, class_section_id }),
    [academic_year_id, exam_type, exam_id, class_section_id]);
  const [snapshot, setSnapshot] = useState<{
    filters: Filters;
    refresh: number;
    subjects: SubjectSummary[] | null;
  }>();

  useEffect(() => {
    if (!subjectFiltered) return;
    let active = true;
    api.summary(classFilters).then(({ subjects }) => {
      if (active) setSnapshot({ filters: classFilters, refresh, subjects });
    }).catch(() => {
      if (active) setSnapshot({ filters: classFilters, refresh, subjects: null });
    });
    return () => { active = false; };
  }, [classFilters, refresh, subjectFiltered]);

  if (!subjectFiltered) return report.subjects;
  return snapshot?.filters === classFilters && snapshot.refresh === refresh ? snapshot.subjects : undefined;
}

export function SubjectPerformance(p: PanelProps) {
  const { isDark } = useTheme();
  const t = intelligenceTheme(isDark);
  const layout = useWorkspaceLayout();
  const measure = useMeasuredWidth(layout.width - 2 * layout.gutter - 40);
  const compact = measure.width < 620;
  const [metric, setMetric] = useState<SubjectMetric>('Mean score');
  const [selectedId, setSelectedId] = useState<string>();
  const allCohorts = useAllSubjectCohorts(p);
  const overall = useMemo(() => allCohorts ? assessedClassResults(allCohorts) : null, [allCohorts]);
  const subjects = useMemo(() => {
    const grouped = new Map<string, SubjectSummary[]>();
    for (const cohort of p.report.subjects) {
      if (p.filters.subject_id && cohort.subject_id !== p.filters.subject_id) continue;
      const existing = grouped.get(cohort.subject_id);
      if (existing) existing.push(cohort);
      else grouped.set(cohort.subject_id, [cohort]);
    }
    return [...grouped].map(([id, cohorts]) => {
      const [first] = cohorts;
      return {
        id,
        name: first.subject_name,
        sectionId: cohorts.length === 1 ? first.class_section_id : p.filters.class_section_id,
        sections: new Map(cohorts.map(cohort => [cohort.class_section_id, `${cohort.class_name}-${cohort.section_name}`])),
        scope: cohorts.length === 1 ? `${first.class_name}-${first.section_name}` : `${cohorts.length} sections`,
        ...subjectMetric(cohorts, metric)
      };
    }).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }, [metric, p.filters.class_section_id, p.filters.subject_id, p.report.subjects]);
  const selected = subjects.find(subject => subject.id === selectedId) ?? subjects.find(subject => subject.value != null) ?? subjects[0];
  const studentFilter = metric === 'Mean score' ? undefined : subjectStudentFilters[metric];
  const selectedScope = {
    class_section_id: selected?.sectionId,
    subject_id: selected?.id
  };
  const studentScope = {
    ...p.filters,
    ...selectedScope,
    student_id: undefined,
    baseline_exam_id: undefined,
    baseline_class_section_id: undefined
  };
  const scale = [0, 25, 50, 75, 100];
  const overallScope = p.filters.class_section_id ? 'class' : 'exam';
  const overallMetrics = [
    { label: `Overall ${overallScope} percentage`, value: fmt(overall?.percentage, '%'), description: 'Marks earned ÷ possible marks on assessed papers' },
    { label: `Overall ${overallScope} average`, value: fmt(overall?.average, ' / 100'), description: 'Mean score across subjects, equally weighted' }
  ];
  const overallStatus = allCohorts === undefined ? 'Loading marks across all subjects…' :
    allCohorts === null ? 'Could not load marks across all subjects.' :
    overall?.percentage == null ? 'No assessed marks available.' : '';

  return <Section title="Subject performance" accessory={<Text style={[subjectChartStyles.caption, { color: t.accent }]}>
    {subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}
  </Text>}>
    <View style={subjectChartStyles.overall}>
      {overallMetrics.map(({ label, value, description }) => <View key={label}
        style={[subjectChartStyles.overallMetric, { backgroundColor: t.inset, borderColor: t.border }]}>
        <Text style={[subjectChartStyles.name, { color: t.text }]}>{label}</Text>
        <Text style={[subjectChartStyles.overallValue, { color: value === '—' ? t.muted : t.accent }]}>{value}</Text>
        <Text style={[subjectChartStyles.caption, { color: t.muted }]}>{description}</Text>
      </View>)}
    </View>
    {overallStatus !== '' && <Text style={[subjectChartStyles.caption, { color: t.muted }]}>{overallStatus}</Text>}
    <View style={subjectChartStyles.metrics}>
      {subjectMetrics.map(label => <Action key={label} label={label} compact={compact} selected={metric === label} onPress={() => setMetric(label)} />)}
    </View>
    {subjects.length ? <>
      <View onLayout={measure.onLayout} style={subjectChartStyles.plot}>
        <View style={subjectChartStyles.axis}>
          {!compact && <View style={subjectChartStyles.subjectColumn} />}
          <View style={subjectChartStyles.scale}>
            {scale.map(tick => <Text key={tick} style={[subjectChartStyles.caption, { color: t.muted }]}>{tick}%</Text>)}
          </View>
          {!compact && <View style={subjectChartStyles.valueColumn} />}
        </View>
        {subjects.map(subject => {
          const active = selected?.id === subject.id;
          const value = subject.value == null ? '—' : fmt(subject.value, '%');
          const valueLabel = <Text style={[subjectChartStyles.value, compact && subjectChartStyles.compactValue, {
            color: subject.value == null ? t.muted : t.text
          }]}>{value}</Text>;
          return <Pressable key={subject.id} accessibilityRole="button"
            accessibilityLabel={`${subject.name}, ${subject.scope}. ${metric} ${subject.value == null ? 'unavailable' : value}. ${subject.coverage}`}
            accessibilityState={{ selected: active }} onPress={() => setSelectedId(subject.id)}
            style={({ pressed }) => [
              subjectChartStyles.subjectRow,
              compact && subjectChartStyles.compactRow,
              { borderColor: active ? t.accent : t.border, backgroundColor: active ? t.violetTint : t.surface, opacity: pressed ? .75 : 1 }
            ]}>
            <View style={compact ? subjectChartStyles.compactLabel : subjectChartStyles.subjectColumn}>
              <Text style={[subjectChartStyles.name, { color: t.text }]}>{subject.name}</Text>
              <Text style={[subjectChartStyles.caption, { color: t.muted }]}>{subject.scope} · {subject.coverage}</Text>
            </View>
            {compact && valueLabel}
            <View style={[subjectChartStyles.track, compact && subjectChartStyles.compactTrack, { backgroundColor: t.inset, borderColor: t.border }]}>
              {[25, 50, 75].map(tick => <View key={tick} style={[subjectChartStyles.tick, { left: `${tick}%`, backgroundColor: t.grid }]} />)}
              {subject.value != null && <View style={[
                subjectChartStyles.fill,
                { backgroundColor: subjectColor(subject.id), width: subject.value === 0 ? 2 : `${Math.min(100, Math.max(0, subject.value))}%` }
              ]} />}
            </View>
            {!compact && valueLabel}
          </Pressable>;
        })}
      </View>
      <View style={[subjectChartStyles.selection, { backgroundColor: t.inset, borderColor: t.border }]}>
        <View style={subjectChartStyles.selectedSubject}>
          <Text style={[subjectChartStyles.name, { color: t.text }]}>{selected.name} · {selected.scope}</Text>
          <Text style={[subjectChartStyles.caption, { color: t.muted }]}>{selected.value == null ? `No data for ${metric.toLowerCase()}` : `${metric} ${fmt(selected.value, '%')} · ${selected.coverage}`}</Text>
        </View>
        <Action label="Open subject evidence" icon="arrow-forward-outline" onPress={() => p.onStudents(studentFilter?.state ?? '', selectedScope)} />
      </View>
      {studentFilter && <SubjectStudents
        key={JSON.stringify([studentScope, studentFilter.state, p.refresh])}
        filters={studentScope}
        resultFilter={studentFilter}
        sections={selected.sections}
        refresh={p.refresh}
        onStudent={id => p.onStudent(id, selected.id)}
      />}
    </> : <Text style={{ color: t.muted }}>No scheduled subjects match these filters.</Text>}
  </Section>;
}

const subjectChartStyles = StyleSheet.create({
  overall: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  overallMetric: { flexBasis: 190, flexGrow: 1, gap: 2, padding: 12, borderWidth: 1, borderRadius: 12 },
  overallValue: { fontSize: 22, lineHeight: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  plot: { gap: 6, width: '100%' },
  axis: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  scale: { flexDirection: 'row', justifyContent: 'space-between', flex: 1 },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderRadius: 12, minHeight: 58 },
  subjectColumn: { width: '29%' },
  name: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  caption: { fontSize: 11, lineHeight: 16 },
  track: { flex: 1, height: 14, borderWidth: 1, borderRadius: 7, overflow: 'hidden' },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1 },
  fill: { height: '100%', borderRadius: 6 },
  valueColumn: { width: 58 },
  value: { width: 58, textAlign: 'right', fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  compactRow: { flexWrap: 'wrap', gap: 8 },
  compactLabel: { flex: 1, minWidth: 0 },
  compactTrack: { flex: undefined, width: '100%', height: 10 },
  compactValue: { width: undefined },
  selection: { ...row, justifyContent: 'space-between', padding: 12, borderWidth: 1, borderRadius: 12 },
  selectedSubject: { flexGrow: 1, gap: 2 }
});
const stateStyle: Record<string, {
  name: string;
  color: string;
}> = {
  assessed: {
    name: 'Assessed',
    color: '#148E99'
  },
  absent: {
    name: 'Absent',
    color: '#D75A75'
  },
  medical_absence: {
    name: 'Medical absence',
    color: '#B78326'
  },
  pending: {
    name: 'Pending',
    color: '#BD8519'
  },
  unsubmitted: {
    name: 'Unsubmitted',
    color: '#8B95B2'
  },
  exempt: {
    name: 'Exempt',
    color: '#5285CB'
  },
  withheld: {
    name: 'Withheld',
    color: '#8C60D0'
  },
  invalid: {
    name: 'Needs correction',
    color: '#B43E57'
  }
};
export function ParticipationRing({
  report,
  onStudents
}: Pick<PanelProps, 'report' | 'onStudents'>) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    states = Object.entries(report.summary.states).filter(([, n]) => n > 0),
    total = states.reduce((sum, [, n]) => sum + n, 0),
    radius = 77,
    circumference = 2 * Math.PI * radius;
  let offset = 0;
  return <Section title="Participation pulse" eyebrow="EVERY RESULT COUNTS" tone="teal" description="Scheduled result entries, including exceptional states.">
 <View style={{
      flexDirection: layout.phone ? 'row' : 'column',
      alignItems: 'center',
      gap: layout.phone ? 10 : 8
    }}><View accessible accessibilityRole="image" accessibilityLabel={`Participation ${fmt(report.summary.participation.percentage, '%')}. ${states.map(([s, n]) => `${stateStyle[s]?.name || s}: ${n}`).join('. ')}`} style={{
        width: layout.phone ? 126 : 210,
        height: layout.phone ? 126 : 198,
        flexShrink: 0
      }}><Svg width="100%" height="100%" viewBox="0 0 228 215"><Circle cx={114} cy={103} r={radius} stroke={t.inset} strokeWidth={21} fill="none" />{states.map(([s, n]) => {
            const portion = total ? n / total * circumference : 0,
              start = offset;
            offset += portion;
            return <Circle key={s} cx={114} cy={103} r={radius} fill="none" stroke={stateStyle[s]?.color || '#8B95B2'} strokeWidth={21} strokeDasharray={`${Math.max(0, portion - (states.length > 1 ? 3 : 0))} ${circumference}`} strokeDashoffset={-start} transform="rotate(-90 114 103)" />;
          })}<SvgText fontFamily={chartFont} x={114} y={100} fill={t.text} textAnchor="middle" fontSize={layout.phone ? 34 : 31} fontWeight="800">{fmt(report.summary.participation.percentage, '%')}</SvgText><SvgText fontFamily={chartFont} x={114} y={124} fill={t.muted} textAnchor="middle" fontSize={layout.phone ? 16 : 12}>participation</SvgText></Svg></View>
 <View style={{
        gap: 2,
        flex: layout.phone ? 1 : undefined,
        width: layout.phone ? undefined : '100%',
        minWidth: 0
      }}>{states.map(([s, n]) => <Pressable key={s} accessibilityRole="button" accessibilityLabel={`${stateStyle[s]?.name || s}: ${n} result entries. Open learners`} onPress={() => onStudents(s)} style={({
          pressed
        }) => ({
          minHeight: 44,
          flexDirection: layout.phone ? 'column' : 'row',
          alignItems: layout.phone ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: layout.phone ? 2 : 8,
          paddingVertical: 7,
          paddingHorizontal: layout.phone ? 0 : 8,
          borderRadius: 9,
          backgroundColor: pressed ? t.inset : 'transparent'
        })}><Legend label={stateStyle[s]?.name || s} color={stateStyle[s]?.color || '#8B95B2'} /><Text style={{
            color: t.text,
            fontWeight: '700',
            fontSize: 12,
            paddingLeft: layout.phone ? 15 : 0
          }}>{n}<Text style={{
              color: t.muted,
              fontWeight: '400'
            }}> · {fmt(total ? n / total * 100 : null, '%')}</Text></Text></Pressable>)}</View></View>
 <Text style={{
      color: t.muted,
      fontSize: 10,
      lineHeight: 16
    }}>Ring shares use all scheduled entries. Participation excludes exemptions.</Text>{!total && <Text style={{
      color: t.muted,
      fontSize: 12
    }}>No scheduled entries in this snapshot.</Text>}
 </Section>;
}
export function ScoreHistogram({
  subjects,
  title = 'The score spectrum'
}: {
  subjects: SubjectSummary[];
  title?: string;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    id = useId().replace(/:/g, ''),
    bins = new Map<string, {
      from: number;
      to: number;
      n: number;
    }>();
  subjects.forEach(s => s.distribution.forEach(b => {
    const key = `${b.from}:${b.to}`;
    bins.set(key, {
      ...b,
      n: (bins.get(key)?.n || 0) + b.n
    });
  }));
  const data = [...bins.values()].sort((a, b) => a.from - b.from),
    total = data.reduce((sum, b) => sum + b.n, 0),
    max = Math.max(1, ...data.map(b => b.n)),
    colors = ['#CB617D', '#DA9266', '#BCA03A', '#3A9C99', '#7854E8'];
  return <Section title={title} eyebrow="DISTRIBUTION, NOT JUST AN AVERAGE" tone="coral" description={`${total} valid assessed result entries. Score bands describe marks, not school grades.`}>
 {total ? <PlotFrame label={`Score distribution. ${data.map(b => `${b.from} to ${b.to} percent: ${b.n} results`).join('. ')}`}>{width => {
        const left = 32,
          right = width - 8,
          bottom = layout.phone ? 152 : 178,
          step = (right - left) / Math.max(data.length, 1),
          plotHeight = bottom - 32;
        return <Svg width="100%" height={bottom + 43} viewBox={`0 0 ${width} ${bottom + 43}`}><Defs>{data.map((b, i) => <LinearGradient key={b.from} id={`${id}hist${i}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={colors[i % colors.length]} /><Stop offset="1" stopColor={colors[i % colors.length]} stopOpacity={.5} /></LinearGradient>)}</Defs>{[0, .5, 1].map(f => <G key={f}><Line x1={left} x2={right} y1={bottom - f * plotHeight} y2={bottom - f * plotHeight} stroke={t.grid} strokeDasharray="4 5" /><SvgText fontFamily={chartFont} x={left - 7} y={bottom - f * plotHeight + 4} fill={t.muted} fontSize={10} textAnchor="end">{fmt(max * f)}</SvgText></G>)}{data.map((b, i) => {
            const x = left + step * (i + .2),
              height = b.n / max * plotHeight;
            return <G key={b.from}>{b.n > 0 && <Rect x={x} y={bottom - height} width={step * .6} height={height} rx={Math.min(7, height / 2)} fill={`url(#${id}hist${i})`} />}<SvgText fontFamily={chartFont} x={x + step * .3} y={bottom - height - 9} fill={t.text} fontSize={11} fontWeight="700" textAnchor="middle">{b.n}</SvgText><SvgText fontFamily={chartFont} x={x + step * .3} y={bottom + 21} fill={t.muted} fontSize={layout.phone ? 9 : 11} textAnchor="middle">{b.from}–{b.to}</SvgText></G>;
          })}<SvgText fontFamily={chartFont} x={(left + right) / 2} y={bottom + 40} fill={t.muted} textAnchor="middle" fontSize={10}>Score percentage →</SvgText></Svg>;
      }}</PlotFrame> : <Text style={{
      color: t.muted,
      paddingVertical: 16
    }}>Score distribution appears when valid marks are entered.</Text>}
 </Section>;
}
export function ChartBoard(p: PanelProps & {
  subjectFirst?: boolean;
}) {
  const layout = useWorkspaceLayout();
  return <View style={{
    gap: layout.gap
  }}>{p.subjectFirst && <><SubjectPerformance {...p} /><MetricCards {...p} /></>}<View style={{
      flexDirection: layout.splitCharts ? 'row' : 'column',
      gap: layout.gap,
      alignItems: 'stretch'
    }}>{!p.subjectFirst && <View style={{
        flex: layout.splitCharts ? 2 : undefined,
        minWidth: 0
      }}><SubjectPerformance {...p} /></View>}<View style={{
        flex: layout.splitCharts ? 1 : undefined,
        minWidth: 0
      }}><ParticipationRing report={p.report} onStudents={p.onStudents} /></View>
    {p.subjectFirst && <View style={{ flex: layout.splitCharts ? 2 : undefined, minWidth: 0 }}>
      <ScoreHistogram subjects={p.report.subjects} />
    </View>}</View></View>;
}
export interface HistoryPoint {
  label: string;
  value: number | null;
  benchmark?: number | null;
}
export function HistoryChart({
  points,
  label = 'Assessment history',
  seriesLabel = 'Learner score'
}: {
  points: HistoryPoint[];
  label?: string;
  seriesLabel?: string;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    id = useId().replace(/:/g, ''),
    hasData = points.some(p => p.value != null || p.benchmark != null),
    hasBenchmark = points.some(p => p.benchmark != null);
  return <View style={{
    gap: 10
  }}><View style={row}><Legend label={seriesLabel} color="#7854E8" />{hasBenchmark && <Legend label="Class mean" color="#148E99" />}</View>{hasData ? <PlotFrame label={`${label}. Scale 0 to 100 percent. ${points.map(p => `${p.label}: ${fmt(p.value, '%')}${hasBenchmark ? `, class mean ${fmt(p.benchmark, '%')}` : ''}`).join('. ')}`}>{width => {
        const left = 34,
          right = width - 20,
          top = 25,
          bottom = layout.phone ? 165 : 190,
          x = (i: number) => left + (points.length < 2 ? (right - left) / 2 : i * (right - left) / (points.length - 1)),
          y = (v: number) => bottom - v / 100 * (bottom - top);
        const path = (benchmark: boolean) => {
          let started = false;
          return points.map((p, i) => {
            const v = benchmark ? p.benchmark : p.value;
            if (v == null) {
              started = false;
              return '';
            }
            const d = `${started ? 'L' : 'M'} ${x(i)} ${y(v)}`;
            started = true;
            return d;
          }).join(' ');
        };
        return <Svg width="100%" height={bottom + 45} viewBox={`0 0 ${width} ${bottom + 45}`}><Defs><LinearGradient id={`${id}line`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#9B67E6" /><Stop offset="1" stopColor="#526FE3" /></LinearGradient></Defs>{[0, 25, 50, 75, 100].map(v => <G key={v}><Line x1={left} y1={y(v)} x2={right} y2={y(v)} stroke={t.grid} strokeDasharray="4 5" /><SvgText fontFamily={chartFont} x={left - 7} y={y(v) + 4} fill={t.muted} fontSize={10} textAnchor="end">{v}%</SvgText></G>)}{hasBenchmark && <Path d={path(true)} fill="none" stroke="#148E99" strokeWidth={2} strokeDasharray="5 4" />}<Path d={path(false)} fill="none" stroke={`url(#${id}line)`} strokeWidth={3} strokeLinejoin="round" />{points.map((p, i) => <G key={`${p.label}:${i}`}>{p.value != null && <><Circle cx={x(i)} cy={y(p.value)} r={5} fill="#7854E8" stroke={t.surface} strokeWidth={2} />{(!layout.phone || points.length <= 4) && <SvgText fontFamily={chartFont} x={x(i)} y={y(p.value) - 11} fill={t.text} fontSize={10} fontWeight="700" textAnchor="middle">{fmt(p.value)}%</SvgText>}</>}{p.benchmark != null && <Circle cx={x(i)} cy={y(p.benchmark)} r={3} fill="#148E99" />}<SvgText fontFamily={chartFont} x={x(i)} y={bottom + 22 + i % 2 * 13} fill={t.muted} fontSize={10} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>{layout.phone && points.length > 4 ? String(i + 1) : p.label.length > 10 ? `${p.label.slice(0, 9)}…` : p.label}</SvgText></G>)}</Svg>;
      }}</PlotFrame> : <Text style={{
      color: t.muted
    }}>No assessed scores available for this history.</Text>}{layout.phone && points.length > 4 && <View style={{
      gap: 4
    }}>{points.map((p, i) => <Text key={`${p.label}:${i}`} style={{
        color: t.muted,
        fontSize: 11
      }}>{i + 1}. {p.label} · {fmt(p.value, '%')}</Text>)}</View>}</View>;
}
export function ComparisonGraphic({
  comparison: c
}: {
  comparison: Comparison['comparison'];
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark);
  const values = [{
    label: 'Baseline mean',
    value: c.baseline_statistics?.mean,
    color: '#7854E8'
  }, {
    label: 'Current mean',
    value: c.current_statistics?.mean,
    color: '#148E99'
  }];
  return <View style={{
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: t.inset
  }}>{values.map(v => <View key={v.label} style={{
      gap: 8
    }}><View style={{
        ...row,
        justifyContent: 'space-between'
      }}><Legend label={v.label} color={v.color} /><Text style={{
          color: t.text,
          fontWeight: '800'
        }}>{fmt(v.value, '%')}</Text></View><View style={{
        height: 16,
        borderRadius: 8,
        backgroundColor: t.grid
      }}>{v.value != null && <View style={{
          width: `${v.value}%`,
          height: 16,
          borderRadius: 8,
          backgroundColor: v.color
        }} />}</View></View>)}<Text style={{
      color: t.muted,
      fontSize: 11
    }}>Scale 0–100% · Population means. Matched change is reported separately below.</Text></View>;
}
export function ScoreBoxPlot({
  statistics: s
}: {
  statistics: SubjectSummary['statistics'];
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark);
  if (!s.n) return <Text style={{
    color: t.muted,
    fontSize: 12
  }}>No valid assessed scores for this distribution.</Text>;
  return <PlotFrame label={`Score spread: minimum ${fmt(s.minimum)}%, Q1 ${fmt(s.q1)}%, median ${fmt(s.median)}%, Q3 ${fmt(s.q3)}%, maximum ${fmt(s.maximum)}%.`}>{width => {
      const x = (v: number | null) => 28 + (v ?? 0) * (width - 52) / 100;
      return <Svg width="100%" height={122} viewBox={`0 0 ${width} 122`}>{[0, 25, 50, 75, 100].map(v => <G key={v}><Line x1={x(v)} x2={x(v)} y1={22} y2={88} stroke={t.grid} strokeDasharray="3 4" /><SvgText fontFamily={chartFont} x={x(v)} y={111} textAnchor="middle" fill={t.muted} fontSize={10}>{v}%</SvgText></G>)}<Line x1={x(s.minimum)} x2={x(s.maximum)} y1={55} y2={55} stroke="#148E99" strokeWidth={3} /><Line x1={x(s.minimum)} x2={x(s.minimum)} y1={41} y2={69} stroke="#148E99" strokeWidth={3} /><Line x1={x(s.maximum)} x2={x(s.maximum)} y1={41} y2={69} stroke="#148E99" strokeWidth={3} /><Rect x={x(s.q1)} y={33} width={Math.max(2, x(s.q3) - x(s.q1))} height={44} rx={7} fill={t.violetTint} stroke="#7854E8" strokeWidth={2} /><Line x1={x(s.median)} x2={x(s.median)} y1={30} y2={80} stroke="#7854E8" strokeWidth={4} /><SvgText fontFamily={chartFont} x={x(s.median)} y={17} fill={t.text} fontSize={11} fontWeight="700" textAnchor={(s.median ?? 50) > 80 ? 'end' : (s.median ?? 50) < 20 ? 'start' : 'middle'}>Median {fmt(s.median)}%</SvgText></Svg>;
    }}</PlotFrame>;
}
export function BandMigration({
  comparison
}: {
  comparison: Comparison['comparison'];
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    bands = [0, 20, 40, 60, 80],
    cells = comparison.band_migration || [],
    max = Math.max(1, ...cells.map(c => c.n));
  if (!cells.some(c => c.n > 0)) return null;
  return <View style={{
    gap: 10
  }}><Text style={{
      color: t.text,
      fontSize: 13,
      fontWeight: '800'
    }}>Matched score-band movement</Text><Text style={{
      color: t.muted,
      fontSize: 11
    }}>Rows: baseline band · Columns: current band · Values: matched learners</Text><ScrollView horizontal><View style={{
        gap: 5
      }}><View style={{
          flexDirection: 'row',
          gap: 5
        }}><View style={{
            width: 65
          }} />{bands.map(b => <Text key={b} style={{
            width: 66,
            textAlign: 'center',
            color: t.muted,
            fontSize: 10
          }}>{b}–{b + 20}%</Text>)}</View>{bands.map(from => <View key={from} style={{
          flexDirection: 'row',
          gap: 5,
          alignItems: 'center'
        }}><Text style={{
            width: 65,
            color: t.muted,
            fontSize: 10
          }}>{from}–{from + 20}%</Text>{bands.map(to => {
            const n = cells.find(c => c.from === from && c.to === to)?.n || 0;
            return <View key={to} accessible accessibilityLabel={`Baseline ${from} to ${from + 20} percent, current ${to} to ${to + 20} percent: ${n} learners`} style={{
              width: 66,
              height: 44,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: n > 0 ? n / max > .5 ? '#7047CD' : t.violetTint : t.inset,
              borderWidth: from === to ? 1 : 0,
              borderColor: isDark ? '#BBA8FF' : '#BCA8EB'
            }}><Text style={{
                color: n > 0 && n / max > .5 ? '#FFFFFF' : t.text,
                fontSize: 12,
                fontWeight: n ? '800' : '400'
              }}>{n}</Text></View>;
          })}</View>)}</View></ScrollView><Text style={{
      color: t.muted,
      fontSize: 10
    }}>Darker cells contain more learners. Diagonal cells retain their score band; these bands are not school grades.</Text></View>;
}
