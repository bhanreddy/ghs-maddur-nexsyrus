import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';
import { ExamIntelligenceService as api, Filters, SearchHit, TrendHistory, StudentComparison, SupportAction } from '../../services/examIntelligenceService';
import { useWorkspaceLayout } from './ResponsiveLayout';
import { HistoryChart } from './IntelligenceCharts';
import { Action, Section, fmt, IntelligenceInput as AppTextInput } from './IntelligencePrimitives';
import type { PanelProps } from './WorkspacePanels';
export function AnalyticalSearch({
  filters,
  onHit,
  onError
}: {
  filters: Filters;
  onHit: (hit: SearchHit) => void;
  onError: (err: unknown) => void;
}) {
  const {
      theme
    } = useTheme(),
    layout = useWorkspaceLayout(),
    [query, setQuery] = useState(''),
    [hits, setHits] = useState<SearchHit[]>([]),
    [busy, setBusy] = useState(false),
    key = JSON.stringify(filters);
  useEffect(() => {
    let active = true;
    setHits([]);
    if (query.trim().length < 2) {
      setBusy(false);
      return;
    }
    const timer = setTimeout(() => {
      setBusy(true);
      api.search(filters, query).then(data => {
        if (active) setHits(data);
      }).catch(e => {
        if (active) onError(e);
      }).finally(() => {
        if (active) setBusy(false);
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, key]);
  return <View style={{
    gap: 8
  }}><View style={{
      flexDirection: "row",
      alignItems: "center",
      gap: 8
    }}><Ionicons name="search-outline" size={18} color={theme.colors.primary} /><View style={{
        flex: 1
      }}><AppTextInput accessibilityLabel="Search academic evidence" placeholder={layout.phone ? "Search learners or exams" : "Search exams, subjects or learners…"} value={query} onChangeText={setQuery} style={{
          minHeight: 48,
          color: theme.colors.text
        }} /></View></View>{busy && <ActivityIndicator />}{hits.map(hit => <Action key={`${hit.type}:${hit.id}`} label={`${hit.type} · ${hit.label}`} onPress={() => {
      onHit(hit);
      setQuery('');
      setHits([]);
    }} />)}</View>;
}
export function TrendsPanel(p: PanelProps) {
  const {
      theme
    } = useTheme(),
    [data, setData] = useState<TrendHistory | null>(null),
    [busy, setBusy] = useState(false);
  return <Section title="Comparable assessment trends" description="Explore up to eight published assessments in this academic year. Actual means retain their own n; matched change always names its coverage.">{!p.filters.class_section_id ? <Text style={{
      color: theme.colors.textSecondary
    }}>Select a class & section to explore its subject trends.</Text> : <Action label="Load class subject trends" disabled={busy} onPress={() => {
      setBusy(true);
      api.trends(p.filters).then(setData).catch(p.onError).finally(() => setBusy(false));
    }} />}{busy && <ActivityIndicator />}{data && <><Text style={{
        color: theme.colors.textSecondary,
        fontSize: 12
      }}>{data.limitations}</Text>{[...new Map(data.points.flatMap(point => point.subjects.map(subject => [subject.subject_id, subject] as const))).values()].slice(0, 4).map(subject => <View key={subject.subject_id} style={{
        gap: 8
      }}><Text style={{
          color: theme.colors.textStrong,
          fontWeight: '700'
        }}>{subject.subject_name}</Text><HistoryChart seriesLabel="Subject mean" label={`${subject.subject_name} assessment means`} points={data.points.map(point => ({
          label: point.exam.name,
          value: point.subjects.find(s => s.subject_id === subject.subject_id)?.statistics.mean ?? null
        }))} /></View>)}{data.points.map(point => <View key={point.exam.id} style={{
        gap: 8
      }}><Text style={{
          color: theme.colors.textStrong,
          fontWeight: '800'
        }}>{point.exam.name}</Text>{point.subjects.map(s => <View key={s.subject_id} style={{
          gap: 4
        }}><Text style={{
            color: theme.colors.text
          }}>{s.subject_name} · mean {fmt(s.statistics.mean, '%')} · n={s.statistics.n}</Text><View style={{
            height: 8,
            backgroundColor: theme.colors.border
          }}><View style={{
              height: 8,
              width: `${s.statistics.mean ?? 0}%`,
              backgroundColor: theme.colors.primary
            }} /></View><Text style={{
            color: theme.colors.textSecondary,
            fontSize: 12
          }}>{s.comparison.status} · Current minus this exam {fmt(s.comparison.mean_delta_pp, ' pp')} · matched n={s.comparison.matched_n} · coverage {fmt(s.comparison.coverage_percentage, '%')}{s.comparison.low_sample ? ' · low sample' : ''}</Text></View>)}</View>)}</>}</Section>;
}
export function PeerComparison(p: PanelProps) {
  const {
      theme
    } = useTheme(),
    [query, setQuery] = useState(''),
    [candidates, setCandidates] = useState<{
      id: string;
      name: string;
    }[]>([]),
    [data, setData] = useState<StudentComparison | null>(null),
    key = JSON.stringify(p.filters);
  useEffect(() => {
    let active = true;
    setCandidates([]);
    setData(null);
    if (query.trim().length < 2) return;
    const timer = setTimeout(() => {
      api.students(p.filters, {
        search: query,
        limit: 8
      }).then(page => {
        if (active) setCandidates(page.students.filter(s => s.student_id !== p.filters.student_id).map(s => ({
          id: s.student_id,
          name: s.display_name
        })));
      }).catch(e => {
        if (active) p.onError(e);
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, key]);
  return <Section title="Student comparison" description="Descriptive comparison within the active assessment scope. Differences between learners are not growth or evidence of ability."><AppTextInput accessibilityLabel="Find comparison student" placeholder="Search another learner in this scope" value={query} onChangeText={setQuery} style={{
      minHeight: 48,
      color: theme.colors.text
    }} />{candidates.map(c => <Action key={c.id} label={`Compare with ${c.name}`} onPress={() => api.compareStudents(p.filters, c.id).then(setData).catch(p.onError)} />)}{data && <><Text style={{
        color: theme.colors.textStrong,
        fontWeight: '800'
      }}>{data.first.name} / {data.second.name}</Text>{data.subjects.map(s => <View key={s.subject_name} style={{
        gap: 5
      }}><Text style={{
          color: theme.colors.text
        }}>{s.subject_name}: {fmt(s.first_score)}/{s.first_maximum} ({fmt(s.first_percentage, '%')}, {s.first_state}) / {fmt(s.second_score)}/{s.second_maximum ?? '—'} ({fmt(s.second_percentage, '%')}, {s.second_state})</Text><Text style={{
          color: theme.colors.textSecondary,
          fontSize: 12
        }}>Difference {fmt(s.difference_pp, ' pp')} · {s.status}</Text></View>)}</>}</Section>;
}
export function SupportTimeline({
  studentId,
  onError
}: {
  studentId: string;
  onError: (err: unknown) => void;
}) {
  const {
      theme
    } = useTheme(),
    [plans, setPlans] = useState<SupportAction[]>([]);
  useEffect(() => {
    let active = true;
    api.actions({
      student_id: studentId
    }).then(data => {
      if (active) setPlans(data);
    }).catch(e => {
      if (active) onError(e);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);
  return <Section title="Support action timeline">{plans.length ? plans.map(plan => <View key={plan.id} style={{
      gap: 5
    }}><Text style={{
        color: theme.colors.textStrong,
        fontWeight: '800'
      }}>{plan.title} · {plan.status}</Text><Text style={{
        color: theme.colors.text
      }}>Owner {plan.owner_name} · follow-up {String(plan.target_date).slice(0, 10)} · {plan.measurable_objective}</Text>{plan.academic_progress_notes.map((n, i) => <Text key={i} style={{
        color: theme.colors.textSecondary,
        fontSize: 12
      }}>{new Date(n.at).toLocaleDateString()} · {n.note}</Text>)}{plan.outcome_metric?.subjects?.map(s => <Text key={s.subject_id} style={{
        color: theme.colors.textSecondary,
        fontSize: 12
      }}>Observed follow-up {fmt(s.delta_pp, ' pp')} · {s.comparison_status}</Text>)}</View>) : <Text style={{
      color: theme.colors.textSecondary
    }}>No academic support actions have been recorded for this learner.</Text>}</Section>;
}
