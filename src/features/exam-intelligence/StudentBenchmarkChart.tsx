import React, { useEffect, useId, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { Filters, StudentProfile } from '../../services/examIntelligenceService';
import { ExamIntelligenceService as api } from '../../services/examIntelligenceService';
import { useTheme } from '../../hooks/useTheme';
import { Action, fmt } from './IntelligencePrimitives';
import { intelligenceTheme } from './palette';
import { useMeasuredWidth, useWorkspaceLayout } from './ResponsiveLayout';
export type BenchmarkPoint = {
  key: string;
  subject: string;
  cohort: string;
  maximum: number;
  n: number;
  state: string;
  average: number | null;
  minimum: number | null;
  maximumScore: number | null;
  student: number | null;
};
/** Subject statistics are percentages from the same paper; convert using its actual maximum. */
export function studentBenchmarkPoints(profile: StudentProfile, percentage = false): BenchmarkPoint[] {
  return profile.subjects.map(s => {
    const convert = (value: number | null | undefined) => value == null || !(s.benchmark?.n > 0) ? null : percentage ? value : value * s.max_marks / 100;
    return {
      key: s.key || `${s.class_section_id}:${s.subject_id}`,
      subject: s.subject_name,
      cohort: s.cohort_label || '',
      maximum: s.max_marks,
      n: s.benchmark?.n || 0,
      state: s.state,
      average: convert(s.benchmark?.mean),
      minimum: convert(s.benchmark?.minimum),
      maximumScore: convert(s.benchmark?.maximum),
      student: s.state === 'assessed' && s.score != null && s.percentage != null ? percentage ? s.percentage : s.score : null
    };
  });
}
const font = Platform.OS === 'ios' ? 'System' : Platform.OS === 'web' ? 'system-ui, -apple-system, sans-serif' : 'sans-serif';
type BenchmarkSeries = 'average' | 'minimum' | 'maximumScore' | 'student';
function subjectLabelLines(label: string, length: number) {
  const words = label.split(/\s+/),
    lines: string[] = [];
  for (const word of words) {
    if (lines.length && `${lines[lines.length - 1]} ${word}`.length <= length) lines[lines.length - 1] += ` ${word}`;else if (word.length <= length) lines.push(word);else for (let i = 0; i < word.length; i += length) lines.push(word.slice(i, i + length));
  }
  return lines.length > 2 ? [lines[0], `${lines[1].slice(0, Math.max(2, length - 1))}…`] : lines;
}
export function StudentBenchmarkChart({
  profile
}: {
  profile: StudentProfile;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout();
  const measure = useMeasuredWidth(layout.width - 2 * layout.gutter - (layout.phone ? 52 : 76));
  const [percentage, setPercentage] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [visible, setVisible] = useState<BenchmarkSeries[]>(['average', 'minimum', 'maximumScore', 'student']);
  const id = useId().replace(/:/g, ''),
    points = studentBenchmarkPoints(profile, percentage),
    focused = points.find(p => p.key === selected) || points[0];
  const w = Math.max(220, measure.width),
    left = layout.phone ? 32 : 42,
    right = w - (layout.phone ? 18 : 28),
    top = 42,
    bottom = layout.phone ? 236 : 274,
    height = bottom + (layout.phone ? 70 : 76);
  const actualMax = percentage ? 100 : Math.max(1, ...points.map(p => p.maximum)),
    step = percentage ? 20 : actualMax <= 10 ? 2 : actualMax <= 25 ? 5 : actualMax <= 50 ? 10 : actualMax <= 100 ? 20 : Math.pow(10, Math.floor(Math.log10(actualMax)));
  const axisMax = Math.ceil(actualMax / step) * step,
    ticks = Array.from({
      length: Math.round(axisMax / step) + 1
    }, (_, i) => i * step);
  const x = (i: number) => left + (points.length === 1 ? (right - left) / 2 : i * (right - left) / Math.max(1, points.length - 1)),
    y = (v: number) => bottom - v / axisMax * (bottom - top),
    spacing = (right - left) / Math.max(1, points.length - 1);
  const crowded = points.length > Math.max(6, Math.floor((right - left) / 32));
  const series: {
    key: BenchmarkSeries;
    label: string;
    short: string;
    color: string;
    tint: string;
    width: number;
    dash?: string;
  }[] = [{
    key: 'average',
    label: 'Class average',
    short: 'Average',
    color: isDark ? '#63D6CF' : '#087D87',
    tint: t.tealTint,
    width: 2.2
  }, {
    key: 'minimum',
    label: 'Class minimum',
    short: 'Minimum',
    color: isDark ? '#F5A1B7' : '#B84A68',
    tint: t.coralTint,
    width: 1.8,
    dash: '5 5'
  }, {
    key: 'maximumScore',
    label: 'Class maximum',
    short: 'Maximum',
    color: isDark ? '#F1CC79' : '#966008',
    tint: t.amberTint,
    width: 1.8,
    dash: '2 5'
  }, {
    key: 'student',
    label: 'Selected student',
    short: 'Student',
    color: isDark ? '#BCA6FF' : '#7047EB',
    tint: t.violetTint,
    width: 4.5
  }];
  const path = (key: BenchmarkSeries) => {
    let started = false;
    return points.map((p, i) => {
      const value = p[key];
      if (value == null) {
        started = false;
        return '';
      }
      const segment = `${started ? 'L' : 'M'} ${x(i)} ${y(value)}`;
      started = true;
      return segment;
    }).join(' ');
  };
  // Each filled segment ends at a real gap; unavailable marks never become zero points.
  const area = () => {
    let chunk: number[] = [],
      parts: string[] = [];
    const flush = () => {
      if (chunk.length > 1) parts.push(`M ${x(chunk[0])} ${bottom} ` + chunk.map(i => `L ${x(i)} ${y(points[i].student!)}`).join(' ') + ` L ${x(chunk[chunk.length - 1])} ${bottom} Z`);
      chunk = [];
    };
    points.forEach((p, i) => {
      if (p.student == null) flush();else chunk.push(i);
    });
    flush();
    return parts.join(' ');
  };
  const toggle = (key: BenchmarkSeries) => setVisible(current => current.includes(key) ? current.length > 1 ? current.filter(k => k !== key) : current : [...current, key]);
  const initials = profile.student.display_name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(),
    suffix = percentage ? '%' : '';
  const difference = focused?.student != null && focused.average != null ? focused.student - focused.average : null;
  return <View style={{
    gap: 14
  }}>
  <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 12
    }}><LinearGradient colors={['#7D54E7', '#4D66D5']} style={{
        width: layout.phone ? 44 : 50,
        height: layout.phone ? 44 : 50,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center'
      }}><Text style={{
          color: '#FFFFFF',
          fontSize: 18,
          fontWeight: '800'
        }}>{initials}</Text></LinearGradient><View style={{
        flex: 1,
        minWidth: 130,
        gap: 4
      }}><Text style={{
          color: t.accent,
          fontSize: 9,
          fontWeight: '800',
          letterSpacing: 1.5
        }}>STUDENT PERFORMANCE</Text><Text accessibilityRole="header" style={{
          color: t.text,
          fontSize: layout.phone ? 20 : 25,
          fontWeight: '800',
          letterSpacing: -.6
        }}>{profile.student.display_name}</Text><Text style={{
          color: t.muted,
          fontSize: 11
        }}>Admission {profile.student.admission_no} · {points.length} subjects</Text></View><View style={{
        flexDirection: 'row',
        gap: 4,
        padding: 4,
        borderRadius: 15,
        backgroundColor: t.inset,
        borderWidth: 1,
        borderColor: t.border
      }}><Action label="Marks" selected={!percentage} compact={layout.phone} onPress={() => setPercentage(false)} /><Action label="Percentage" selected={percentage} compact={layout.phone} onPress={() => setPercentage(true)} /></View></View>
  <LinearGradient colors={isDark ? ['#26223F', '#1B293D'] : ['#F5F0FF', '#F4FAFC']} start={{
      x: 0,
      y: 0
    }} end={{
      x: 1,
      y: 1
    }} style={{
      borderRadius: layout.phone ? 19 : 24,
      borderWidth: 1,
      borderColor: isDark ? '#49415F' : '#E5DCF8',
      padding: layout.phone ? 12 : 16,
      gap: 7,
      overflow: 'hidden'
    }}>
   <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8
      }}><View style={{
          flexDirection: 'row',
          gap: 6,
          alignItems: 'center'
        }}><Ionicons name="pulse-outline" color={t.accent} size={16} /><Text style={{
            color: t.accent,
            fontSize: 10,
            fontWeight: '800',
            letterSpacing: .5
          }}>SUBJECT PROFILE</Text></View><View style={{
          paddingHorizontal: 9,
          paddingVertical: 5,
          borderRadius: 8,
          backgroundColor: isDark ? '#342D50' : '#FFFFFFCC'
        }}><Text style={{
            color: t.muted,
            fontSize: 10
          }}>{percentage ? 'Score · %' : `Marks · 0–${fmt(axisMax)}`}</Text></View></View>
   {points.length ? <View onLayout={measure.onLayout} style={{
        width: '100%',
        minWidth: 0
      }} accessible accessibilityRole="image" accessibilityLabel={`Across-subject comparison for ${profile.student.display_name}, ${percentage ? 'percentages' : 'marks'}. Visible lines: ${series.filter(s => visible.includes(s.key)).map(s => s.label).join(', ')}. ${points.map(p => `${p.subject}: student ${fmt(p.student, suffix)}, class average ${fmt(p.average, suffix)}, minimum ${fmt(p.minimum, suffix)}, maximum ${fmt(p.maximumScore, suffix)}, assessed n=${p.n}`).join('. ')}`}>
    <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`}>
     <Defs><SvgGradient id={`${id}area`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={isDark ? '#AA8BF6' : '#8C63EA'} stopOpacity={isDark ? .22 : .2} /><Stop offset="1" stopColor="#8C63EA" stopOpacity={.015} /></SvgGradient><SvgGradient id={`${id}stroke`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={isDark ? '#C1A5FF' : '#8149E7'} /><Stop offset="1" stopColor={isDark ? '#9DB6FF' : '#5568E7'} /></SvgGradient></Defs>
     {ticks.map((v, i) => <G key={v}>{i % 2 === 1 && <Rect x={left} y={y(v)} width={right - left} height={step / axisMax * (bottom - top)} fill={isDark ? '#FFFFFF' : '#C9BBEB'} opacity={isDark ? .018 : .035} />}<Line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={isDark ? '#42445F' : '#DCDFF0'} strokeOpacity={v ? .65 : 1} strokeDasharray={v ? '3 6' : undefined} /><SvgText fontFamily={font} x={left - 9} y={y(v) + 4} textAnchor="end" fill={t.muted} fontSize={10}>{fmt(v)}{suffix}</SvgText></G>)}
     {visible.includes('student') && <Path d={area()} fill={`url(#${id}area)`} />}
     {points.map((p, i) => <G key={p.key}>{focused?.key === p.key && <Rect x={Math.max(left - 10, Math.min(right - 20, x(i) - 16))} y={top - 14} width={32} height={bottom - top + 14} rx={12} fill={isDark ? '#C2A4FF' : '#946EEB'} opacity={isDark ? .08 : .07} />}<Line x1={x(i)} x2={x(i)} y1={top} y2={bottom} stroke={t.grid} strokeOpacity={.35} /></G>)}
     {series.filter(s => visible.includes(s.key)).map(s => <G key={s.key}>{s.key === 'student' && <Path d={path('student')} fill="none" stroke={s.color} strokeWidth={9} strokeOpacity={.08} strokeLinejoin="round" strokeLinecap="round" />}<Path d={path(s.key)} fill="none" stroke={s.key === 'student' ? `url(#${id}stroke)` : s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />{points.map((p, i) => p[s.key] != null && <G key={p.key}>{s.key === 'student' && <Circle cx={x(i)} cy={y(p.student!)} r={focused?.key === p.key ? 11 : 9} fill={s.color} fillOpacity={.1} />}<Circle cx={x(i)} cy={y(p[s.key]!)} r={s.key === 'student' ? focused?.key === p.key ? 6.5 : 5 : 2.7} fill={s.color} stroke={isDark ? '#282941' : '#F9F7FE'} strokeWidth={s.key === 'student' ? 2.5 : 1.2} /></G>)}</G>)}
     {points.map((p, i) => {
            const active = focused?.key === p.key,
              labelWidth = Math.max(28, fmt(p.student, suffix).length * 6.5 + 13),
              labelX = Math.max(0, Math.min(w - labelWidth, x(i) - labelWidth / 2)),
              labelY = p.student == null ? 0 : Math.max(5, y(p.student) - 32),
              letters = Math.max(4, Math.min(layout.phone ? 10 : 18, Math.floor(spacing / (layout.phone ? 4.7 : 6))));
            return <G key={p.key} onPress={() => setSelected(p.key)}>
      {visible.includes('student') && p.student != null && (!crowded || active) && <G><Rect x={labelX} y={labelY} width={labelWidth} height={22} rx={7} fill={active ? series[3].color : isDark ? '#322D4C' : '#FFFFFF'} stroke={active ? series[3].color : isDark ? '#514764' : '#E5DCF8'} strokeWidth={1} /><SvgText fontFamily={font} x={labelX + labelWidth / 2} y={labelY + 15} fill={active ? '#FFFFFF' : series[3].color} fontSize={10.5} fontWeight="800" textAnchor="middle">{fmt(p.student, suffix)}</SvgText></G>}
      <Rect x={Math.max(0, x(i) - Math.max(18, spacing / 2))} y={top - 33} width={Math.max(36, spacing)} height={height - top + 33} fill="transparent" />
      <Circle cx={x(i)} cy={bottom + 16} r={active ? 3.5 : 2.5} fill={active ? series[3].color : isDark ? '#5D5878' : '#BCACD7'} />
      {(crowded ? [String(i + 1).padStart(2, '0')] : subjectLabelLines(p.subject, letters)).map((line, j) => <SvgText key={j} fontFamily={font} x={x(i)} y={bottom + 35 + j * 13} fill={active ? t.accent : t.muted} fontSize={layout.phone ? 9.5 : 11} fontWeight={active ? '800' : '500'} textAnchor="middle">{line}</SvgText>)}
     </G>;
          })}
    </Svg>
   </View> : <Text style={{
        color: t.muted,
        padding: 20
      }}>No scheduled subject results are available for this learner.</Text>}
   <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        justifyContent: 'center'
      }}><Ionicons name="finger-print-outline" color={t.muted} size={12} /><Text style={{
          color: t.muted,
          fontSize: 10
        }}>{crowded ? 'Subject numbers match the selectors below' : 'Tap a point or subject to explore its benchmark'}</Text></View>
  </LinearGradient>
  <View accessibilityLabel="Chart legend" style={{
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8
    }}>{series.map(s => {
        const shown = visible.includes(s.key);
        return <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`Toggle ${s.label} line`} accessibilityState={{
          selected: shown
        }} onPress={() => toggle(s.key)} style={{
          minHeight: 44,
          flexBasis: layout.phone ? '47%' : undefined,
          flexGrow: layout.phone ? 1 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          paddingHorizontal: 11,
          paddingVertical: 9,
          borderRadius: 12,
          backgroundColor: shown ? s.tint : t.inset,
          borderWidth: 1,
          borderColor: shown ? 'transparent' : t.border,
          opacity: 1
        }}><Svg width={24} height={12}><Line x1={1} y1={6} x2={23} y2={6} stroke={shown ? s.color : t.muted} strokeWidth={s.width} strokeDasharray={s.dash} /><Circle cx={12} cy={6} r={s.key === 'student' ? 3 : 2} fill={shown ? s.color : t.muted} /></Svg><Text style={{
            color: shown ? t.text : t.muted,
            fontSize: 11,
            fontWeight: s.key === 'student' ? '800' : '600',
            flexShrink: 1
          }}>{s.label}</Text></Pressable>;
      })}</View>
  {focused && <View style={{
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 18,
      padding: layout.phone ? 13 : 16,
      gap: 12,
      backgroundColor: t.surface
    }}>
   <View style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8
      }}><View style={{
          gap: 4
        }}><Text style={{
            color: t.muted,
            fontSize: 9,
            letterSpacing: 1.2,
            fontWeight: '700'
          }}>SUBJECT FOCUS</Text><Text style={{
            color: t.text,
            fontSize: 17,
            fontWeight: '800'
          }}>{focused.subject}</Text><Text style={{
            color: t.muted,
            fontSize: 10
          }}>{focused.cohort} · {focused.n} assessed{!percentage ? ` · out of ${focused.maximum}` : ''}</Text></View>{difference != null && <View style={{
          paddingHorizontal: 10,
          paddingVertical: 7,
          borderRadius: 9,
          backgroundColor: difference < 0 ? t.coralTint : t.tealTint
        }}><Text style={{
            color: isDark ? t.text : difference < 0 ? '#A63B57' : '#076A65',
            fontSize: 11,
            fontWeight: '700'
          }}>{difference > 0 ? '+' : ''}{fmt(difference)} {percentage ? 'pp' : 'marks'} vs average</Text></View>}</View>
   <View style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8
      }}>{[series[3], ...series.slice(0, 3)].map(s => <View key={s.key} style={{
          flex: 1,
          flexBasis: layout.phone ? '45%' : 100,
          minWidth: 0,
          borderRadius: 12,
          padding: 12,
          gap: 6,
          backgroundColor: s.key === 'student' ? isDark ? '#45336A' : '#7047EB' : s.tint
        }}><Text style={{
            color: s.key === 'student' ? '#EDE6FF' : t.muted,
            fontSize: 10,
            fontWeight: '600'
          }}>{s.short}</Text><Text style={{
            color: s.key === 'student' ? '#FFFFFF' : isDark ? t.text : s.color,
            fontSize: layout.phone ? 22 : 26,
            fontWeight: '800',
            fontVariant: ['tabular-nums']
          }}>{fmt(focused[s.key], suffix)}</Text></View>)}</View>
   {focused.student == null && <Text style={{
        color: t.muted,
        fontSize: 11
      }}>Student result: {focused.state.replace(/_/g, ' ')}. Missing or unpublished marks are not plotted as zero.</Text>}
  </View>}
  <View style={{
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6
    }}>{points.map((p, i) => <Pressable key={p.key} accessibilityRole="button" accessibilityLabel={`Inspect ${p.subject} benchmark`} accessibilityState={{
        selected: focused?.key === p.key
      }} onPress={() => setSelected(p.key)} style={{
        minHeight: 44,
        paddingHorizontal: 11,
        paddingVertical: 9,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: focused?.key === p.key ? isDark ? '#665084' : '#CDBCFA' : t.border,
        backgroundColor: focused?.key === p.key ? t.violetTint : t.inset,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6
      }}><Text style={{
          color: t.muted,
          fontSize: 10
        }}>{String(i + 1).padStart(2, '0')}</Text><Text style={{
          color: t.text,
          fontSize: 11,
          fontWeight: focused?.key === p.key ? '700' : '500'
        }}>{p.subject}</Text></Pressable>)}</View>
  <Text style={{
      color: t.muted,
      fontSize: 10,
      lineHeight: 16
    }}>The thick violet line shows this student. Missing results remain gaps; overlapping lines have equal values. Subjects are categories, not a time trend.{!percentage && new Set(points.map(p => p.maximum)).size > 1 ? ' Paper maxima vary; Percentage provides a common scale.' : ''}</Text>
 </View>;
}
export function StudentAnalysisLoading() {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark);
  return <View accessibilityLiveRegion="polite" style={{
    minHeight: 340,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    borderRadius: 16,
    backgroundColor: t.inset
  }}><ActivityIndicator accessibilityLabel="Loading student benchmark lines" color={t.accent} /><Text style={{
      color: t.text,
      fontSize: 14,
      fontWeight: '700'
    }}>Loading student analysis…</Text><Text style={{
      color: t.muted,
      fontSize: 12,
      textAlign: 'center',
      lineHeight: 19
    }}>Fetching marks and class average, minimum and maximum benchmarks.</Text></View>;
}
export function SelectedStudentBenchmark({
  filters,
  studentId,
  refresh
}: {
  filters: Filters;
  studentId: string;
  refresh: number;
  onError: (error: unknown) => void;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    [attempt, setAttempt] = useState(0),
    [result, setResult] = useState<{
      key: string;
      profile?: StudentProfile;
      error?: string;
    }>({
      key: ''
    });
  const request = {
      ...filters,
      subject_id: undefined,
      student_id: studentId
    },
    key = JSON.stringify({
      request,
      refresh,
      attempt
    });
  useEffect(() => {
    let active = true;
    setResult({
      key
    });
    api.student(request).then(profile => {
      if (active) setResult({
        key,
        profile
      });
    }).catch(error => {
      if (active) setResult({
        key,
        error: error instanceof Error ? error.message : 'Could not load student comparison.'
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = result.key === key ? result : undefined;
  if (current?.error) return <View style={{
    padding: 18,
    gap: 12
  }}><Text accessibilityRole="alert" style={{
      color: t.muted
    }}>{current.error}</Text><Action label="Retry student analysis" icon="refresh-outline" onPress={() => setAttempt(v => v + 1)} /></View>;
  if (!current?.profile) return <StudentAnalysisLoading />;
  return <StudentBenchmarkChart key={studentId} profile={current.profile} />;
}
