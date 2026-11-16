import React, { useEffect, useId, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../hooks/useTheme';
import type { Comparison, SubjectSummary } from '../../services/examIntelligenceService';
import { Action, fmt, Section } from './IntelligencePrimitives';
import { intelligenceColors as C, intelligenceTheme, subjectColor } from './palette';
import { useMeasuredWidth, useWorkspaceLayout } from './ResponsiveLayout';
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
    note: 'Learners below a published paper pass mark',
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
function metricValue(s: SubjectSummary, metric: string) {
  return metric === 'Pass rate' ? s.pass.percentage : metric === 'Participation' ? s.participation.percentage : s.statistics.mean;
}
export function SubjectPerformance(p: PanelProps) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    measure = useMeasuredWidth(layout.width - 2 * layout.gutter - (layout.phone ? 28 : 40));
  const [metric, setMetric] = useState('Mean score'),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<string | null>(null);
  const filterScope = JSON.stringify(p.filters);
  useEffect(() => {
    setPage(0);
    setSelected(null);
  }, [filterScope]);
  const subjects = p.report.subjects.filter(s => !p.filters.subject_id || s.subject_id === p.filters.subject_id);
  const visible = subjects.slice(page * 6, page * 6 + 6),
    chosen = visible.find(s => s.key === selected);
  const id = useId().replace(/:/g, ''),
    w = Math.max(240, measure.width),
    h = 270,
    plotTop = 32,
    plotBottom = 212,
    left = 38,
    right = w - 16;
  const step = (right - left) / Math.max(visible.length, 1),
    bw = Math.min(54, step * .5);
  return <Section title="Subject performance" eyebrow="THE LEARNING LANDSCAPE" description="Explore each subject cohort. Percentages share a 0–100 scale; paper difficulty can differ." tone="violet" accessory={<Text style={{
    color: t.accent,
    fontSize: 11,
    fontWeight: '700'
  }}>{subjects.length} cohorts</Text>}>
    <View style={{
      ...row,
      gap: 6
    }}>{['Mean score', 'Pass rate', 'Participation'].map(v => <Action key={v} label={v} compact={layout.phone} selected={metric === v} onPress={() => setMetric(v)} />)}</View>
    {visible.length ? <><View onLayout={measure.onLayout} accessible accessibilityRole="image" accessibilityLabel={`${metric} by subject, scale 0 to 100 percent. ${visible.map(s => `${s.class_name}-${s.section_name} ${s.subject_name}: ${fmt(metricValue(s, metric), '%')}, assessed n=${s.statistics.n}`).join('. ')}`} style={{
        width: '100%',
        minWidth: 0
      }}>
    {layout.phone ? <Svg width="100%" height={visible.length * 48 + 32} viewBox={`0 0 ${w} ${visible.length * 48 + 32}`}>
      {[0, 50, 100].map(tick => <G key={tick}><Line x1={tick / 100 * (w - 112) + 82} x2={tick / 100 * (w - 112) + 82} y1={5} y2={visible.length * 48} stroke={t.grid} strokeDasharray="3 4" /><SvgText fontFamily={chartFont} x={tick / 100 * (w - 112) + 82} y={visible.length * 48 + 20} fill={t.muted} fontSize={9} textAnchor="middle">{tick}%</SvgText></G>)}
      {visible.map((s, i) => {
            const value = metricValue(s, metric),
              y = i * 48 + 8;
            return <G key={s.key} onPress={() => setSelected(s.key)}><SvgText fontFamily={chartFont} x={0} y={y + 10} fill={t.text} fontSize={11} fontWeight="600">{s.subject_name.length > 12 ? `${s.subject_name.slice(0, 11)}…` : s.subject_name}</SvgText><SvgText fontFamily={chartFont} x={0} y={y + 25} fill={t.muted} fontSize={9}>{s.class_name}-{s.section_name} · n={s.statistics.n}</SvgText><Rect x={82} y={y + 3} width={w - 112} height={16} rx={6} fill={t.inset} />{value != null && value > 0 && <Rect x={82} y={y + 3} width={(w - 112) * value / 100} height={16} rx={Math.min(6, (w - 112) * value / 200)} fill={subjectColor(s.subject_id)} />}<SvgText fontFamily={chartFont} x={w} y={y + 16} fill={t.text} fontSize={10} fontWeight="700" textAnchor="end">{fmt(value)}</SvgText></G>;
          })}
    </Svg> : <Svg width="100%" height={270} viewBox={`0 0 ${w} ${h}`}>
      <Defs>{visible.map((s, i) => <LinearGradient key={s.key} id={`${id}bar${i}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={subjectColor(s.subject_id)} /><Stop offset="1" stopColor={subjectColor(s.subject_id)} stopOpacity={.62} /></LinearGradient>)}</Defs>
      {[0, 25, 50, 75, 100].map(tick => {
            const y = plotBottom - tick / 100 * (plotBottom - plotTop);
            return <G key={tick}><Line x1={left} y1={y} x2={right} y2={y} stroke={t.grid} strokeDasharray={tick ? '4 5' : undefined} /><SvgText fontFamily={chartFont} x={left - 10} y={y + 4} fill={t.muted} fontSize={10} textAnchor="end">{tick}%</SvgText></G>;
          })}
      {visible.map((s, i) => {
            const v = metricValue(s, metric),
              x = left + step * (i + .5),
              height = v == null ? 0 : v / 100 * (plotBottom - plotTop);
            return <G key={s.key} onPress={() => setSelected(s.key)}>
        <Rect x={x - step / 2 + 4} y={8} width={step - 8} height={246} rx={12} fill={chosen?.key === s.key ? t.violetTint : 'transparent'} />
        <Rect x={x - bw / 2} y={plotTop} width={bw} height={plotBottom - plotTop} rx={8} fill={t.inset} />
        {v != null && v > 0 && <Rect x={x - bw / 2} y={plotBottom - height} width={bw} height={height} rx={Math.min(8, height / 2)} fill={`url(#${id}bar${i})`} />}
        <SvgText fontFamily={chartFont} x={x} y={v == null ? plotBottom - 14 : plotBottom - height - 10} fill={t.text} fontSize={12} fontWeight="700" textAnchor="middle">{fmt(v, '%')}</SvgText>
        <SvgText fontFamily={chartFont} x={x} y={233} fill={t.text} fontSize={11} fontWeight="600" textAnchor="middle">{s.subject_name.length > 13 ? `${s.subject_name.slice(0, 12)}…` : s.subject_name}</SvgText>
        <SvgText fontFamily={chartFont} x={x} y={250} fill={t.muted} fontSize={10} textAnchor="middle">{s.class_name}-{s.section_name} · n={s.statistics.n}</SvgText>
      </G>;
          })}
    </Svg>}</View>
    <View style={{
        ...row,
        gap: 6
      }}>{visible.map(s => <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`Select ${s.class_name}-${s.section_name} ${s.subject_name} chart`} onPress={() => setSelected(s.key)} style={{
          paddingHorizontal: 10,
          paddingVertical: 8,
          minHeight: 44,
          justifyContent: 'center',
          borderRadius: 9,
          backgroundColor: selected === s.key ? t.violetTint : t.inset
        }}><Text style={{
            color: t.text,
            fontSize: 11
          }}>{s.class_name}-{s.section_name} · {s.subject_name}</Text></Pressable>)}</View>
    {chosen && <View style={{
        ...row,
        padding: 12,
        backgroundColor: t.violetTint,
        borderRadius: 12,
        justifyContent: 'space-between'
      }}><Text style={{
          color: t.text,
          fontSize: 12
        }}>{chosen.subject_name} · {metric.toLowerCase()} {fmt(metricValue(chosen, metric), '%')} · n={chosen.statistics.n}{chosen.low_sample ? ' · Small cohort' : ''}</Text><Action label="Open subject evidence" onPress={() => p.onStudents('', {
          class_section_id: chosen.class_section_id,
          subject_id: chosen.subject_id
        })} /></View>}
    {subjects.length > 6 && <View style={row}><Action label="Previous chart subjects" disabled={page === 0} onPress={() => {
          setPage(v => v - 1);
          setSelected(null);
        }} /><Text style={{
          color: t.muted,
          fontSize: 11
        }}>{page + 1} / {Math.ceil(subjects.length / 6)}</Text><Action label="Next chart subjects" disabled={(page + 1) * 6 >= subjects.length} onPress={() => {
          setPage(v => v + 1);
          setSelected(null);
        }} /></View>}</> : <Text style={{
      color: t.muted
    }}>No subject cohorts in this selection.</Text>}
  </Section>;
}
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
  return <Section title={title} eyebrow="DISTRIBUTION, NOT JUST AN AVERAGE" tone="coral" description={`${total} published assessed result entries. Score bands describe marks, not school grades.`}>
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
    }}>Published assessed scores will appear here when available.</Text>}
 </Section>;
}
export function ChartBoard(p: PanelProps & {
  metrics?: boolean;
}) {
  const layout = useWorkspaceLayout();
  return <View style={{
    gap: layout.gap
  }}>{p.metrics !== false && <MetricCards {...p} />}<View style={{
      flexDirection: layout.splitCharts ? 'row' : 'column',
      gap: layout.gap,
      alignItems: 'stretch'
    }}><View style={{
        flex: layout.splitCharts ? 2 : undefined,
        minWidth: 0
      }}><SubjectPerformance {...p} /></View><View style={{
        flex: layout.splitCharts ? 1 : undefined,
        minWidth: 0
      }}><ParticipationRing report={p.report} onStudents={p.onStudents} /></View></View></View>;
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
  }}>No published assessed scores for this distribution.</Text>;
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
