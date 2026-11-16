import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { ExamIntelligenceService as api, Capabilities, Context, Filters, Report, SavedView, StudentProfile, SubjectSummary, SupportAction } from '../../services/examIntelligenceService';
import { Action, fmt, Picker, Section, IntelligenceInput as AppTextInput } from './IntelligencePrimitives';
import { TrendsPanel, PeerComparison, SupportTimeline } from './DeeperAnalysis';
import { analyticsCell, intelligenceTheme, subjectColor } from './palette';
import { StudentDirectoryLoading, StudentFinder, StudentPageBar, useStudentDirectory } from './StudentDirectory';
import { SelectedStudentBenchmark, StudentAnalysisLoading, StudentBenchmarkChart } from './StudentBenchmarkChart';
import { BandMigration, ChartBoard, ComparisonGraphic, HistoryChart, ScoreBoxPlot, ScoreHistogram } from './IntelligenceCharts';
export interface PanelProps {
  report: Report;
  filters: Filters;
  context: Context | null;
  refresh: number;
  update: (patch: Partial<Record<keyof Filters, string | undefined>>, push?: boolean) => void;
  onError: (e: unknown) => void;
  onStudents: (state?: string, patch?: Filters) => void;
  onStudent: (id: string, subjectId?: string) => void;
}
function useCopy() {
  const {
    theme,
    isDark
  } = useTheme();
  const design = intelligenceTheme(isDark);
  const themed = {
    ...theme,
    colors: {
      ...theme.colors,
      text: design.text,
      textStrong: design.text,
      textSecondary: design.muted,
      border: design.border,
      card: design.surface,
      primary: design.accent
    }
  };
  return {
    theme: themed,
    isDark,
    text: {
      color: design.text,
      fontSize: 13,
      lineHeight: 20
    },
    muted: {
      color: design.muted,
      fontSize: 12,
      lineHeight: 19
    },
    row: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: 10,
      alignItems: 'center' as const
    }
  };
}
export function OverviewPanel(p: PanelProps) {
  const {
      report: r
    } = p,
    {
      theme,
      text,
      muted,
      row
    } = useCopy(),
    [detail, setDetail] = useState(false);
  return <><ChartBoard {...p} /><View style={{
      ...row,
      justifyContent: 'space-between',
      paddingHorizontal: 4
    }}><Text style={muted}>Mean percentage {fmt(r.summary.mean_percentage, '%')} · All-subject pass {fmt(r.summary.pass_rate.percentage, '%')} · {r.summary.complete_students} complete learners</Text><Action label="Scope & definitions" icon="information-circle-outline" onPress={() => setDetail(v => !v)} /></View><ScoreHistogram subjects={p.report.subjects.filter(s => !p.filters.subject_id || s.subject_id === p.filters.subject_id)} />{detail && <Section title="Scope & definitions"><Text style={text}>{r.summary.aggregate_definition}</Text><Text style={text}>Median {fmt(r.summary.median_percentage, '%')} · {r.summary.students} learners · {r.summary.complete_students} complete</Text><Text style={muted}>All-subject pass uses complete learners with known required pass rules. Incomplete sets are excluded. There is no comparison delta until a compatible baseline is selected.</Text></Section>}<Section title="Attention, with evidence" tone="amber" eyebrow="FROM INSIGHT TO ACTION" description="Deterministic review signals describe observations. They do not establish statistical significance or misconduct.">{r.insights.length ? r.insights.map(i => <Pressable key={i.id} accessibilityRole="button" onPress={() => p.onStudents(i.rule_id.startsWith('subject-support') ? 'support' : i.rule_id === 'data-quality' ? 'invalid' : '', i.filters)} style={{
        padding: 16,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 14,
        backgroundColor: theme.colors.card,
        borderLeftWidth: 4,
        borderLeftColor: i.rule_id.startsWith('subject-support') ? '#C44D64' : '#B78326',
        gap: 5
      }}><Text style={[text, {
          fontWeight: '800'
        }]}>{i.title}</Text><Text style={muted}>{Object.entries(i.evidence).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'number' ? fmt(v) : v}`).join(' · ')}</Text><Text style={muted}>Rule {i.rule_id} v{i.rule_version} · n={i.n}{!i.sufficient_data ? ' · Low sample; descriptive only' : ''} · Open evidence →</Text></Pressable>) : <Text style={text}>No configured attention rules triggered in this snapshot.</Text>}</Section><SubjectPanel {...p} /><TrendsPanel {...p} /></>;
}
export function SubjectPanel(p: PanelProps & {
  distributions?: boolean;
}) {
  const {
    theme,
    text,
    muted,
    row
  } = useCopy();
  const [subjectPage, setSubjectPage] = useState(1),
    [showTable, setShowTable] = useState(false);
  const subjectScope = JSON.stringify(p.filters);
  useEffect(() => setSubjectPage(1), [subjectScope]);
  const pageSize = p.distributions ? 6 : 25;
  const displayed = p.report.subjects.slice((subjectPage - 1) * pageSize, subjectPage * pageSize);
  const cell = {
    width: 112,
    minHeight: 48,
    padding: 12,
    ...text,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[]
  };
  return <>{p.distributions && <ChartBoard {...p} metrics={false} />}<Section title="Class & subject evidence" description="Percentages normalize maximum marks. Tap min/max to open every tied learner; different grade levels are not ranked together."><Action label={showTable ? "Hide detailed statistics" : "Show detailed statistics"} icon="list-outline" selected={showTable} onPress={() => setShowTable(v => !v)} />{showTable && <><ScrollView horizontal accessibilityLabel="Subject statistics table"><View><View style={{
              flexDirection: 'row'
            }}>{['Class / subject', 'Mean %', 'Median %', 'Min % / ties', 'Max % / ties', 'Pass n/N (%)', 'Assessed n', 'Raw mean / max', 'Participation', 'Entry n/N'].map((h, i) => <Text key={h} style={[cell, {
                fontWeight: '800',
                width: i ? 112 : 220
              }]}>{h}</Text>)}</View>{displayed.map(s => <View key={s.key} style={{
              flexDirection: 'row',
              borderTopWidth: 1,
              borderColor: theme.colors.border
            }}><Pressable accessibilityRole="button" onPress={() => p.onStudents('', {
                class_section_id: s.class_section_id,
                subject_id: s.subject_id,
                student_id: undefined
              })} style={{
                width: 220,
                minHeight: 48,
                padding: 12,
                borderLeftWidth: 3,
                borderLeftColor: subjectColor(s.subject_id)
              }}><Text style={[text, {
                  fontWeight: '700'
                }]}>{s.class_name}-{s.section_name} · {s.subject_name}</Text>{s.low_sample && <Text style={muted}>Low sample · descriptive only</Text>}</Pressable><Text style={cell}>{fmt(s.statistics.mean, '%')}</Text><Text style={cell}>{fmt(s.statistics.median, '%')}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Lowest ${s.subject_name}, ${s.lowest_tied_n} tied`} onPress={() => p.onStudents('lowest', {
                class_section_id: s.class_section_id,
                subject_id: s.subject_id,
                student_id: undefined
              })}><Text style={cell}>{fmt(s.statistics.minimum)} / {s.lowest_tied_n}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Highest ${s.subject_name}, ${s.highest_tied_n} tied`} onPress={() => p.onStudents('highest', {
                class_section_id: s.class_section_id,
                subject_id: s.subject_id,
                student_id: undefined
              })}><Text style={cell}>{fmt(s.statistics.maximum)} / {s.highest_tied_n}</Text></Pressable><Text style={cell}>{s.pass.numerator}/{s.pass.denominator} ({fmt(s.pass.percentage)})</Text><Text style={cell}>{s.statistics.n}</Text><Text style={cell}>{fmt(s.raw_statistics.mean)}/{s.max_marks}</Text><Text style={cell}>{s.participation.numerator}/{s.participation.denominator}</Text><Text style={cell}>{s.entry_completion.numerator}/{s.entry_completion.denominator}</Text></View>)}</View></ScrollView><Text style={muted}>{p.report.subjects.length} subject cohorts · page {subjectPage} · {pageSize} per page. Missing/unpublished values display —.</Text><View style={row}><Action label="Previous subject page" disabled={subjectPage === 1} onPress={() => setSubjectPage(v => v - 1)} /><Action label="Next subject page" disabled={subjectPage * pageSize >= p.report.subjects.length} onPress={() => setSubjectPage(v => v + 1)} /></View></>}</Section>{p.distributions && <><Section title="Fair teaching-outcome review"><Text style={text}>{p.report.dependencies.teacher_outcomes}</Text><Text style={muted}>Contextual results are not causal teacher effectiveness. Formal appraisal remains a human decision.</Text></Section>{displayed.map(s => <Section key={s.key} title={`${s.class_name}-${s.section_name} · ${s.subject_name}`} description={`Assessed n=${s.statistics.n} · Pass mark ${s.passing_marks ?? 'unavailable'}/${s.max_marks}`}><Text style={text}>Median {fmt(s.statistics.median, '%')} · SD {fmt(s.statistics.standard_deviation, ' pp')} · Q1 {fmt(s.statistics.q1, '%')} · Q3 {fmt(s.statistics.q3, '%')}</Text><View style={row}>{s.grade_distribution.map(g => <Text key={g.grade} style={text}>{g.grade}: {g.n}</Text>)}</View><Text style={muted}>Box plot: min–max whiskers; box Q1–Q3; median marker. Horizontal scale 0–100%.</Text><ScoreBoxPlot statistics={s.statistics} /><ScoreHistogram subjects={[s]} title="Score distribution" /><Action label={`Investigate ${s.subject_name}`} onPress={() => p.onStudents('', {
          class_section_id: s.class_section_id,
          subject_id: s.subject_id
        })} /></Section>)}</>}</>;
}
export function ComparisonPanel(p: PanelProps) {
  const {
    text,
    muted
  } = useCopy();
  return <Section title="Comparison studio" description="Side-by-side population counts and matched percentage-point changes. Normalization does not establish equal difficulty, syllabus coverage or accommodations."><Picker label="Comparison baseline" value={p.filters.baseline_exam_id || ''} options={[{
      id: '',
      label: 'Select baseline'
    }, ...((p.context?.baseline_exams || p.context?.exams)?.map(e => ({
      id: e.id,
      label: e.name
    })) || [])]} onChange={id => p.update({
      baseline_exam_id: id || undefined,
      baseline_class_section_id: undefined
    })} /><Picker label="Baseline class & section" value={p.filters.baseline_class_section_id || ''} options={[{
      id: '',
      label: 'Same assessment-time section'
    }, ...(p.context?.baseline_class_sections?.filter(s => !p.filters.baseline_exam_id || s.academic_year_id === p.context?.baseline_exams?.find(e => e.id === p.filters.baseline_exam_id)?.academic_year_id).map(s => ({
      id: s.id,
      label: `${s.class_name}-${s.section_name} · ${s.academic_year}`
    })) || [])]} onChange={id => p.update({
      baseline_class_section_id: id || undefined
    })} />{!p.filters.baseline_exam_id && <Text style={text}>Choose a baseline to see matched learners and entrants/leavers separately.</Text>}{p.report.comparisons.map(c => <Section key={c.key} title={c.subject_name} description={c.comparison.status.replace(/_/g, ' ')}><ComparisonGraphic comparison={c.comparison} /><Text style={text}>Current mean {fmt(c.comparison.current_statistics?.mean, '%')} · Baseline mean {fmt(c.comparison.baseline_statistics?.mean, '%')}</Text><Text style={text}>Observed matched change {fmt(c.comparison.mean_delta_pp, ' pp')} · Matched n={c.comparison.matched_n} · Coverage {fmt(c.comparison.coverage_percentage, '%')}</Text><Text style={text}>Current n={c.comparison.current_n} · Baseline n={c.comparison.baseline_n} · Roster entrants {c.comparison.entrants} · Roster leavers {c.comparison.leavers}</Text><Text style={text}>Current raw mean {fmt(c.comparison.current_raw_statistics?.mean)} / {fmt(c.comparison.current_max_marks)} · Baseline raw mean {fmt(c.comparison.baseline_raw_statistics?.mean)} / {fmt(c.comparison.baseline_max_marks)}</Text><Text style={text}>Continuing learners: newly valid results {c.comparison.new_valid_results} · Lost valid results {c.comparison.lost_valid_results}</Text>{c.comparison.low_sample && <Text style={muted}>Low sample: descriptive values only. No group ranking or inferential claim.</Text>}{[...c.comparison.reasons, ...c.comparison.limitations].map(l => <Text key={l} style={muted}>{l}</Text>)}<BandMigration comparison={c.comparison} /><Action label={`Investigate ${c.subject_name} comparison`} onPress={() => p.onStudents('', {
        class_section_id: c.class_section_id,
        subject_id: c.subject_id
      })} /></Section>)}</Section>;
}
export function RecordsPanel(p: PanelProps & {
  state: string;
  setState: (value: string) => void;
  matrix?: boolean;
}) {
  const {
      theme,
      text,
      muted,
      row,
      isDark
    } = useCopy(),
    [search, setSearch] = useState(''),
    [query, setQuery] = useState(''),
    [sort, setSort] = useState('name'),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(p.matrix ? 25 : 10),
    [selection, setSelection] = useState<string | undefined>(),
    [showRecords, setShowRecords] = useState(false),
    [showFilters, setShowFilters] = useState(Boolean(p.state));
  const key = JSON.stringify({
    ...p.filters,
    student_id: undefined
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    setPage(1);
  }, [key, p.state]);
  const directory = useStudentDirectory(p.filters, {
    page,
    limit: pageSize,
    sort,
    search: query.trim(),
    state: p.state || undefined,
    refresh: p.refresh
  });
  const pending = search.trim() !== query.trim(),
    loading = pending || directory.loading;
  const data = pending ? null : directory.data,
    error = pending ? '' : directory.error;
  useEffect(() => {
    if (data) {
      const last = Math.max(1, Math.ceil(data.total / pageSize));
      if (page > last) setPage(last);
    }
  }, [data, page, pageSize]);
  const changePage = (next: number) => {
    setPage(next);
    setSelection(undefined);
    p.update({
      student_id: undefined
    });
  };
  const selectedRow = data?.students.find(student => student.student_id === (p.filters.student_id || selection)) || data?.students[0];
  return <Section title={p.matrix ? 'Student × subject heatmap' : 'Student performance vs class'} eyebrow={p.matrix ? undefined : 'ALL SUBJECTS · FOUR COMPARISON LINES'} description={p.matrix ? 'Search and sort assessment-time learners. Select a learner for benchmarks and history.' : 'Compare a learner across every subject against their class average, minimum and maximum. The thicker line shows the selected student.'}><View style={row}><AppTextInput accessibilityLabel="Search students" placeholder="Name or admission number" value={search} onChangeText={setSearch} maxLength={100} autoCorrect={false} style={{
        flex: 1,
        minWidth: 200,
        minHeight: 48,
        color: theme.colors.text
      }} />{!!search && <Action label="Clear student search" icon="close" iconOnly onPress={() => {
        setSearch('');
        setQuery('');
        setPage(1);
      }} />}<Action label="Filter and sort students" icon="options-outline" selected={showFilters} onPress={() => setShowFilters(v => !v)} /></View>{(p.matrix || showFilters) && <View style={row}><Picker label="Result filter" value={p.state} options={[{
        id: '',
        label: 'All records'
      }, ...['support', 'borderline', 'next_grade', 'improving', 'declining', 'assessed', 'absent', 'medical_absence', 'exempt', 'pending', 'withheld', 'invalid', 'unsubmitted', 'highest', 'lowest'].map(id => ({
        id,
        label: id.replace(/_/g, ' ')
      }))]} onChange={p.setState} /><Picker label="Student sort" value={sort} options={[{
        id: 'name',
        label: 'Name A–Z'
      }, {
        id: 'percentage',
        label: 'Complete percentage'
      }, {
        id: 'support',
        label: 'Subject support count'
      }]} onChange={value => {
        setSort(value);
        setPage(1);
      }} /><Picker label="Students per page" value={String(pageSize)} options={[10, 25, 50].map(n => ({
        id: String(n),
        label: `${n} students`
      }))} onChange={value => {
        setPageSize(Number(value));
        setPage(1);
      }} /></View>}<StudentPageBar page={page} limit={pageSize} total={data?.total || 0} loading={loading} onPage={changePage} />{loading ? <StudentDirectoryLoading search={search} page={page} /> : error ? <View style={{
      gap: 10,
      padding: 14
    }}><Text accessibilityRole="alert" style={text}>{error}</Text><Action label="Retry loading students" onPress={directory.retry} /></View> : data ? <>{!p.matrix && selectedRow && <><View style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8
        }}><Picker label="Selected student" value={selectedRow.student_id} options={data.students.map(student => ({
            id: student.student_id,
            label: `${student.display_name} · ${student.admission_no}`
          }))} onChange={id => {
            setSelection(id);
            p.update({
              student_id: id
            });
          }} /></View><SelectedStudentBenchmark filters={p.filters} studentId={selectedRow.student_id} refresh={p.refresh} onError={p.onError} /><View style={row}><Action label={`Open student ${selectedRow.display_name}`} icon="person-circle-outline" onPress={() => p.onStudent(selectedRow.student_id)} /><Action label={showRecords ? 'Hide detailed records' : 'Show detailed records'} icon="list-outline" selected={showRecords} onPress={() => setShowRecords(v => !v)} /></View></>}{!p.matrix && !selectedRow && <><Text style={text}>No learners match this scope. Adjust the search or result filter.</Text><Action label="Search or filter students" icon="search-outline" selected={showFilters} onPress={() => setShowFilters(v => !v)} /></>}{(p.matrix || showRecords) && <FlatList data={data.students} scrollEnabled={false} initialNumToRender={25} keyExtractor={s => s.student_id} ListEmptyComponent={<Text style={text}>No learners match this scope.</Text>} renderItem={({
        item: s
      }) => <View style={{
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderColor: theme.colors.border,
        gap: 6
      }}><Pressable accessibilityRole="button" accessibilityLabel={`Open student ${s.display_name}`} onPress={() => p.onStudent(s.student_id)} style={{
          minHeight: 48,
          justifyContent: 'center'
        }}><Text style={[text, {
            fontWeight: '800'
          }]}>{s.display_name} →</Text><Text style={muted}>Admission {s.admission_no} · {s.complete ? `${fmt(s.percentage, '%')} · Rank ${s.rank ?? 'suppressed'}` : 'Overall incomplete or eligibility unconfirmed'}</Text></Pressable>{p.matrix ? <ScrollView horizontal contentContainerStyle={{
          gap: 6
        }}>{s.subjects.map(r => <Pressable key={r.subject_id} accessibilityRole="button" accessibilityLabel={`${s.display_name}, ${r.subject_name}, ${r.state}, ${fmt(r.percentage, '%')}`} onPress={() => {
            p.onStudent(s.student_id, r.subject_id);
          }} style={{
            width: 140,
            minHeight: 80,
            padding: 10,
            borderRadius: 8,
            backgroundColor: analyticsCell(r.percentage, isDark, false, r.state).backgroundColor
          }}><Text style={{
              color: analyticsCell(r.percentage, isDark, false, r.state).color,
              fontSize: 12
            }}>{r.subject_name}{'\n'}{r.state === 'assessed' && r.published ? `${fmt(r.percentage, '%')} · ${fmt(r.score)}/${r.max_marks}${p.state === 'borderline' ? ` · pass margin ${fmt(r.pass_margin_marks)} raw marks` : p.state === 'next_grade' ? ` · to ${r.next_grade}: ${fmt(r.next_grade_gap_marks)} raw marks (${fmt(r.next_grade_gap_pp)} pp)` : ''}` : r.state === 'assessed' ? 'Unpublished' : r.state}</Text></Pressable>)}</ScrollView> : <Text style={muted}>{s.subjects.map(r => `${r.subject_name}: ${r.state === 'assessed' ? r.published ? `${fmt(r.score)}/${r.max_marks}${p.state === 'borderline' ? ` · pass margin ${fmt(r.pass_margin_marks)} raw marks` : p.state === 'next_grade' ? ` · to ${r.next_grade}: ${fmt(r.next_grade_gap_marks)} raw marks (${fmt(r.next_grade_gap_pp)} pp)` : ''}` : 'unpublished' : r.state}`).join(' · ')}</Text>}</View>} />}<StudentPageBar page={page} limit={pageSize} total={data.total} loading={false} onPage={changePage} /></> : null}</Section>;
}
export function StudentPanel(p: PanelProps) {
  const {
      text,
      muted,
      row,
      theme,
      isDark
    } = useCopy(),
    [profile, setProfile] = useState<StudentProfile | null>(null),
    [profileError, setProfileError] = useState(''),
    [retry, setRetry] = useState(0),
    [loadedKey, setLoadedKey] = useState(''),
    key = JSON.stringify({
      filters: p.filters,
      refresh: p.refresh,
      retry
    });
  useEffect(() => {
    if (!p.filters.student_id) return;
    let active = true;
    setProfile(null);
    setProfileError('');
    api.student({
      ...p.filters,
      subject_id: undefined
    }).then(data => {
      if (active) {
        setProfile(data);
        setLoadedKey(key);
      }
    }).catch(e => {
      if (active) {
        setProfileError(e instanceof Error ? e.message : 'Could not load student analysis.');
        setLoadedKey(key);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, p.refresh]);
  if (!p.filters.student_id) return <Section title="Select a learner"><Text style={text}>Search by name or admission number to open the comparison graph. Individual records remain available regardless of cohort size.</Text><StudentFinder filters={p.filters} refresh={p.refresh} onSelect={id => p.update({
      student_id: id,
      subject_id: undefined
    })} /><Action label="Find a student" onPress={() => p.onStudents()} /></Section>;
  if (profileError && loadedKey === key) return <Section title="Student analysis unavailable"><Text accessibilityRole="alert" style={text}>{profileError}</Text><Action label="Retry student analysis" icon="refresh-outline" onPress={() => setRetry(v => v + 1)} /><StudentFinder filters={p.filters} refresh={p.refresh} onSelect={id => p.update({
      student_id: id,
      subject_id: undefined
    })} /></Section>;
  if (!profile || loadedKey !== key) return <StudentAnalysisLoading />;
  return <><Section title="Find another student" description="Search this exam/class by name or admission number, then open their analysis."><StudentFinder filters={p.filters} refresh={p.refresh} onSelect={id => p.update({
        student_id: id,
        subject_id: undefined
      })} /></Section><Section title={profile.student.display_name} description={`Admission ${profile.student.admission_no} · Class/section at this exam: ${p.context?.class_sections.find(c => c.id === profile.student.class_section_id)?.class_name || 'historical'}-${p.context?.class_sections.find(c => c.id === profile.student.class_section_id)?.section_name || ''}`}><View style={row}><Text style={text}>Complete overall {fmt(profile.student.percentage, '%')}</Text><Text style={text}>Rank {profile.student.rank ?? 'suppressed'} · Percentile {fmt(profile.student.percentile)}</Text></View><Text style={muted}>{profile.provenance.limitations.filter(l => l.includes('crossed')).join(' ')}</Text><Text style={muted}>Ranks require complete compatible results, a sufficient cohort and supported school ranking policy.</Text><Text style={text}>Attendance: {profile.attendance.recorded_days} recorded days · {profile.attendance.absent_days} absent</Text><Text style={muted}>{profile.attendance.scope}</Text><Action label="Return to class records" onPress={() => p.onStudents('', {
        student_id: undefined
      })} /></Section><Section title="Across-subject performance" description="Class average, minimum and maximum with this student's marks highlighted."><StudentBenchmarkChart profile={profile} /></Section>{profile.subjects.filter(s => !p.filters.subject_id || s.subject_id === p.filters.subject_id).map(s => <Section key={s.key || s.subject_id} title={`${s.subject_name}${s.cohort_label ? ` · ${s.cohort_label}` : ''}`} description={`${s.state} · ${fmt(s.score)}/${s.max_marks} · ${fmt(s.percentage, '%')} · Grade ${s.grade ?? 'unmapped'} · Cohort n=${s.benchmark?.n ?? 0}`}><Text style={text}>Difference from class mean: {fmt(s.deviation_pp, ' pp')}</Text>{s.deviation_pp != null && <View accessibilityLabel={`Benchmark deviation ${fmt(s.deviation_pp)} percentage points; scale minus 100 to plus 100`} style={{
        height: 24,
        position: 'relative',
        backgroundColor: theme.colors.border
      }}><View style={{
          position: 'absolute',
          left: '50%',
          height: 24,
          width: 1,
          backgroundColor: theme.colors.textSecondary
        }} /><View style={{
          position: 'absolute',
          top: 5,
          height: 14,
          left: `${s.deviation_pp < 0 ? 50 + s.deviation_pp / 2 : 50}%`,
          width: `${Math.abs(s.deviation_pp) / 2}%`,
          backgroundColor: s.deviation_pp < 0 ? isDark ? '#FDA4AF' : '#BE123C' : isDark ? '#5EEAD4' : '#0F766E'
        }} /></View>}<Text style={muted}>Deviation scale −100 pp ← class mean (0) → +100 pp</Text><Text style={text}>Class mean {fmt(s.benchmark?.mean, '%')} · Median {fmt(s.benchmark?.median, '%')} · Range {fmt(s.benchmark?.minimum, '%')}–{fmt(s.benchmark?.maximum, '%')}</Text><Text style={text}>Previous assessment change {fmt(s.change_pp, ' pp')} · Class mean change {fmt(s.cohort_change_pp, ' pp')}</Text><Text style={[text, {
        fontWeight: '800'
      }]}>{s.trend}</Text><HistoryChart label={`${s.subject_name} learner and class history`} points={s.history.map(h => ({
        label: h.exam_name,
        value: h.percentage,
        benchmark: h.class_mean
      }))} />{s.persistent_failure && <Text style={text}>Below the configured pass rule across three compatible assessments. Review recent work and assign support.</Text>}<Text style={muted}>Observed score spread (population SD, at least three compatible assessments): {fmt(s.standard_deviation_pp, ' pp')}</Text>{s.history.map(h => <View key={h.exam_id} style={[row, {
        justifyContent: 'space-between'
      }]}><Text style={text}>{h.exam_name}</Text><Text style={text}>{fmt(h.percentage, '%')} · Class {fmt(h.class_mean, '%')}{!h.compatible ? ' · Unsuitable comparison' : ''}</Text></View>)}<Text style={muted}>Cohort composition and assessment changes limit interpretation. Observed changes do not establish cause.</Text></Section>)}<Section title="Exam × subject history" description="Compatible published subject percentages. A missing or incompatible result remains unavailable; it is never zero."><ScrollView horizontal><View>{profile.timeline.map(exam => <View key={exam.exam_id} style={{
            flexDirection: 'row',
            gap: 6,
            marginBottom: 8,
            alignItems: 'center'
          }}><Text style={[text, {
              width: 140
            }]}>{exam.exam_name}</Text>{profile.subjects.map(subject => {
              const point = subject.history.find(h => h.exam_id === exam.exam_id);
              return <Action key={subject.subject_id} label={`${subject.subject_name}: ${fmt(point?.percentage, '%')}`} onPress={() => p.update({
                exam_id: exam.exam_id,
                class_section_id: exam.class_section_id,
                subject_id: subject.subject_id,
                baseline_exam_id: undefined
              }, true)} />;
            })}</View>)}</View></ScrollView></Section><PeerComparison {...p} /><SupportTimeline studentId={p.filters.student_id} onError={p.onError} /><Section title="Academic timeline">{profile.timeline.map(t => <Action key={t.exam_id} label={`${t.exam_name} · ${fmt(t.percentage, '%')} · ${String(t.date || 'undated').slice(0, 10)}`} onPress={() => p.update({
        exam_id: t.exam_id,
        class_section_id: t.class_section_id,
        baseline_exam_id: undefined
      }, true)} />)}</Section></>;
}
export function HeatmapPanel(p: PanelProps) {
  const {
      text,
      muted,
      row,
      isDark
    } = useCopy(),
    [metric, setMetric] = useState('mean'),
    [table, setTable] = useState(false),
    [state, setState] = useState(''),
    [rowPage, setRowPage] = useState(1),
    [columnPage, setColumnPage] = useState(1);
  const rowIds = [...new Set(p.report.subjects.map(s => s.class_section_id))];
  const allAxes = Array.from(new Map(p.report.subjects.map(s => [s.subject_id, {
    id: s.subject_id,
    name: s.subject_name
  }])).values()).sort((a, b) => a.name.localeCompare(b.name));
  const axes = allAxes.slice((columnPage - 1) * 8, columnPage * 8);
  const value = (s: SubjectSummary) => metric === 'mean' ? s.statistics.mean : metric === 'pass' ? s.pass.percentage : p.report.comparisons.find(c => c.key === s.key)?.comparison.mean_delta_pp;
  return <><Section title="Class × subject heatmap" description="Every cell includes its exact value and opens filtered evidence. Use a baseline in Comparison for change."><View style={row}><Picker label="Heatmap metric" value={metric} options={[{
          id: 'mean',
          label: 'Mean percentage'
        }, {
          id: 'pass',
          label: 'Pass rate percentage'
        }, {
          id: 'change',
          label: 'Observed growth pp'
        }]} onChange={setMetric} /><Action label={table ? 'Show heatmap' : 'Accessible table alternative'} onPress={() => setTable(v => !v)} /></View><Text style={muted}>Absolute: 0% light blue → 100% dark blue. Change: negative rose / zero slate / positive teal. — unavailable. Unscheduled combinations are not applicable.</Text>{table ? <SubjectPanel {...p} /> : <ScrollView horizontal><View>{rowIds.slice((rowPage - 1) * 10, rowPage * 10).map(section => <View key={section} style={{
            flexDirection: 'row',
            gap: 6,
            marginBottom: 8,
            alignItems: 'center'
          }}><Text style={[text, {
              width: 75
            }]}>{p.report.subjects.find(s => s.class_section_id === section)?.class_name}-{p.report.subjects.find(s => s.class_section_id === section)?.section_name}</Text>{axes.map(axis => {
              const s = p.report.subjects.find(s => s.class_section_id === section && s.subject_id === axis.id);
              if (!s) return <View key={axis.id} accessibilityLabel={`${axis.name}: not applicable`} style={{
                width: 140,
                minHeight: 90,
                padding: 12,
                backgroundColor: analyticsCell(null, isDark).backgroundColor
              }}><Text style={{
                  color: analyticsCell(null, isDark).color
                }}>{axis.name}{'\n'}Not applicable</Text></View>;
              const v = value(s),
                {
                  color,
                  backgroundColor: bg
                } = analyticsCell(v, isDark, metric === 'change');
              return <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`${s.class_name}-${s.section_name}, ${s.subject_name}, ${metric}, ${fmt(v, metric === 'change' ? ' pp' : '%')}, n=${s.statistics.n}`} onPress={() => p.onStudents('', {
                class_section_id: s.class_section_id,
                subject_id: s.subject_id,
                student_id: undefined
              })} style={{
                width: 140,
                minHeight: 90,
                padding: 12,
                borderRadius: 8,
                backgroundColor: bg
              }}><Text style={{
                  color,
                  fontSize: 12
                }}>{s.subject_name}</Text><Text style={{
                  color,
                  fontWeight: '800',
                  fontSize: 19,
                  marginTop: 7
                }}>{fmt(v, metric === 'change' ? ' pp' : '%')}</Text><Text style={{
                  color,
                  fontSize: 10
                }}>n={s.statistics.n}</Text></Pressable>;
            })}</View>)}</View></ScrollView>}<View style={row}><Action label="Previous matrix rows" disabled={rowPage === 1} onPress={() => setRowPage(v => v - 1)} /><Action label="Next matrix rows" disabled={rowPage * 10 >= rowIds.length} onPress={() => setRowPage(v => v + 1)} /><Action label="Previous matrix subjects" disabled={columnPage === 1} onPress={() => setColumnPage(v => v - 1)} /><Action label="Next matrix subjects" disabled={columnPage * 8 >= allAxes.length} onPress={() => setColumnPage(v => v + 1)} /></View><Text style={muted}>Matrix page {rowPage}/{Math.max(1, Math.ceil(rowIds.length / 10))} · subject page {columnPage}/{Math.max(1, Math.ceil(allAxes.length / 8))} · at most 10 × 8 cells mounted. Numerical export retains the complete bounded scope.</Text></Section><RecordsPanel {...p} state={state} setState={setState} matrix /></>;
}
export function PlansPanel(p: PanelProps) {
  const {
      theme,
      text,
      muted,
      row
    } = useCopy(),
    [actions, setActions] = useState<SupportAction[]>([]),
    [title, setTitle] = useState(''),
    [description, setDescription] = useState(''),
    [objective, setObjective] = useState(''),
    [date, setDate] = useState(''),
    [owner, setOwner] = useState(''),
    [note, setNote] = useState(''),
    [followup, setFollowup] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const key = JSON.stringify(p.filters);
  useEffect(() => {
    let active = true;
    setActions([]);
    api.actions(p.filters).then(data => {
      if (active) setActions(data);
    }).catch(e => {
      if (active) p.onError(e);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, p.refresh]);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await work();
      setActions(await api.actions(p.filters));
    } catch (e) {
      p.onError(e);
    } finally {
      setBusy(false);
    }
  };
  const input = {
    minHeight: 48,
    color: theme.colors.text
  };
  return <><Section title="Turn evidence into follow-up" description={p.filters.student_id ? 'This plan targets the selected learner.' : 'Select a class to assign individual plans to its published support cohort. Each student retains their own evidence. Maximum 50 plans per assignment.'}><View style={row}><AppTextInput accessibilityLabel="Concern" placeholder="Concern to address" value={title} onChangeText={setTitle} maxLength={200} style={[input, {
          flex: 1,
          minWidth: 200
        }]} /><Picker label="Plan owner" value={owner} options={[{
          id: '',
          label: 'Assign to me'
        }, ...(p.context?.owners.map(o => ({
          id: o.id,
          label: o.display_name
        })) || [])]} onChange={setOwner} /></View><AppTextInput accessibilityLabel="Proposed action" placeholder="Proposed support action" value={description} onChangeText={setDescription} maxLength={5000} multiline style={input} /><AppTextInput accessibilityLabel="Measurable objective" placeholder="Measurable objective" value={objective} onChangeText={setObjective} maxLength={2000} multiline style={input} /><AppTextInput accessibilityLabel="Target date YYYY-MM-DD" placeholder="Target date · YYYY-MM-DD" value={date} onChangeText={setDate} maxLength={10} style={input} /><Action label="Assign support plan with evidence" disabled={busy || !title.trim() || !description.trim() || !objective.trim() || !date || !p.filters.student_id && !p.filters.class_section_id} onPress={() => void run(async () => {
        const result = await api.createActions({
          filters: p.filters,
          title,
          description,
          measurable_objective: objective,
          target_date: date,
          assigned_to: owner || undefined
        });
        setNotice(`${result.n} support plan(s) assigned with captured evidence.`);
      })} /></Section><Section title="Private progress notes & follow-up"><AppTextInput accessibilityLabel="Private progress note" placeholder="Progress note" value={note} onChangeText={setNote} maxLength={5000} multiline style={input} /><Picker label="Follow-up examination" value={followup} options={[{
        id: '',
        label: 'No measurement selected'
      }, ...(p.context?.exams.map(e => ({
        id: e.id,
        label: e.name
      })) || [])]} onChange={setFollowup} /><Text style={muted}>Apply the note/measurement to a plan below. Follow-up describes what happened after support; it does not establish cause.</Text>{!!notice && <Text accessibilityLiveRegion="polite" style={text}>{notice}</Text>}</Section>{actions.length ? actions.map(a => <Section key={a.id} title={`${a.display_name} · ${a.title}`} description={`${a.status} · Owner ${a.owner_name || 'unavailable'} · Target ${String(a.target_date || '').slice(0, 10)}`}><Text style={text}>{a.description}</Text><Text style={[text, {
        fontWeight: '700'
      }]}>Objective: {a.measurable_objective}</Text><Text style={muted}>Evidence captured {new Date(a.academic_context.data_as_of).toLocaleString()} · {JSON.stringify(a.academic_context.filters)}</Text>{a.outcome_metric?.subjects?.map(s => <Text key={s.subject_id} style={text}>Follow-up {s.subject_id}: {fmt(s.delta_pp, ' pp')} · {s.comparison_status}</Text>)}{a.outcome_metric?.interpretation && <Text style={muted}>{a.outcome_metric.interpretation}</Text>}{a.academic_progress_notes.map((n, i) => <Text key={i} style={text}>{new Date(n.at).toLocaleDateString()} · {n.note}</Text>)}<View style={row}><Action label={`Save progress for ${a.display_name}`} disabled={busy || !note.trim() && !followup} onPress={() => void run(async () => {
          const result = await api.updateAction(a.id, {
            note: note.trim() || undefined,
            follow_up_exam_id: followup || undefined,
            status: 'FOLLOW_UP'
          });
          setNote('');
          setNotice(result.outcome_metric?.subjects?.map(s => `${s.subject_id}: ${fmt(s.delta_pp, ' pp')} (${s.comparison_status})`).join(' · ') || 'Progress saved.');
        })} /><Action label={`Complete plan for ${a.display_name}`} disabled={busy || a.status === 'COMPLETED'} onPress={() => void run(async () => {
          await api.updateAction(a.id, {
            status: 'COMPLETED'
          });
          setNotice('Plan completed. Evidence and history retained.');
        })} /></View></Section>) : <Section title="No support plans in this scope"><Text style={text}>Create a plan above or select a learner/class with an existing plan.</Text></Section>}</>;
}
export function ReportsPanel(p: PanelProps & {
  capabilities: Capabilities;
  onConfigure: (value: Capabilities) => void;
}) {
  const {
      theme,
      text,
      muted,
      row
    } = useCopy(),
    [views, setViews] = useState<SavedView[]>([]),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [policy, setPolicy] = useState(JSON.stringify(p.capabilities.policy, null, 2)),
    [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    api.views().then(data => {
      if (active) setViews(data);
    }).catch(e => {
      if (active) p.onError(e);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.refresh]);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await work();
    } catch (e) {
      p.onError(e);
    } finally {
      setBusy(false);
    }
  };
  const exportData = (students = false) => run(async () => {
    const data = await api.export(p.filters, students);
    const {
      saveIntelligenceCsv
    } = await import('../../utils/examIntelligenceExport');
    await saveIntelligenceCsv(data.filename, data.csv);
    setNotice('CSV export prepared.');
  });
  return <><Section title="Evidence reports" description="Fresh authorization and a coherent snapshot for every export. CSV preserves numerical evidence; PDF uses the existing platform print/share pipeline."><View style={row}><Action label={busy ? 'Preparing export…' : 'Export numerical CSV'} disabled={busy} onPress={() => void exportData()} /><Action label="Export class student CSV" disabled={busy || !p.filters.class_section_id} onPress={() => void exportData(true)} /><Action label="Export Excel workbook" disabled={busy} onPress={() => void run(async () => {
          const workbook = await api.exportWorkbook(p.filters);
          const {
            saveIntelligenceWorkbook
          } = await import('../../utils/examIntelligenceExport');
          await saveIntelligenceWorkbook(workbook.filename, workbook.content_base64);
          setNotice('Excel workbook prepared; identifiers retain text formatting.');
        })} /><Action label="Print / save PDF" disabled={busy} onPress={() => void run(async () => {
          const fresh = await api.export(p.filters);
          const {
            printIntelligenceReport
          } = await import('../../utils/examIntelligenceExport');
          await printIntelligenceReport(fresh.report, undefined, {
            student: fresh.student,
            actions: fresh.actions
          });
          setNotice('Print/PDF flow opened.');
        })} /></View>{!!notice && <Text accessibilityLiveRegion="polite" style={text}>{notice}</Text>}</Section><Section title="Saved analytical views" description="Views belong to your account and school. Opening a view reauthorizes the filters."><View style={row}><AppTextInput accessibilityLabel="Saved view name" placeholder="Name this view" value={name} onChangeText={setName} maxLength={100} style={{
          minHeight: 48,
          color: theme.colors.text,
          flex: 1
        }} /><Action label="Save current filters" disabled={busy || !name.trim()} onPress={() => void run(async () => {
          await api.saveView(name, p.filters);
          setViews(await api.views());
          setName('');
          setNotice('View saved.');
        })} /></View>{views.map(v => <View key={v.id} style={row}><Action label={`Open ${v.name}`} onPress={() => p.update(Object.fromEntries(['academic_year_id', 'exam_type', 'exam_id', 'class_section_id', 'subject_id', 'baseline_exam_id', 'baseline_class_section_id', 'student_id'].map(k => [k, v.filters[k as keyof Filters]])), true)} /><Action label={`Delete ${v.name}`} disabled={busy} onPress={() => void run(async () => {
          await api.deleteView(v.id);
          setViews(await api.views());
        })} /></View>)}</Section><Section title="Definitions & source limitations"><Text style={text}>{p.report.provenance.achievement_definition}</Text><Text style={text}>{p.report.provenance.cohort_definition}</Text><Text style={text}>{p.report.provenance.participation_definition}</Text><Text style={text}>{p.report.provenance.quartiles} · {p.report.provenance.standard_deviation}</Text><Text style={muted}>{p.report.provenance.percentile}</Text>{p.report.provenance.limitations.map(l => <Text key={l} style={muted}>• {l}</Text>)}{Object.entries(p.report.dependencies).filter(([, v]) => v).map(([k, v]) => <Text key={k} style={muted}>{k}: {v}</Text>)}<Text style={muted}>{p.report.provenance.calculation_version}</Text></Section><Section title="School pilot controls"><Action label={open ? 'Close policy configuration' : 'Review school analytics policy'} onPress={() => setOpen(v => !v)} />{open && <><Text style={muted}>Confirm eligibility only after verifying required subject offerings. Policy changes affect the next request and never rewrite marks. See the repository metric contract for supported JSON fields.</Text><AppTextInput accessibilityLabel="Analytics policy JSON" multiline value={policy} onChangeText={setPolicy} style={{
          minHeight: 180,
          color: theme.colors.text,
          fontFamily: 'monospace'
        }} /><Action label="Save validated analytics policy" disabled={busy} onPress={() => void run(async () => {
          p.onConfigure(await api.configure({
            policy: JSON.parse(policy)
          }));
        })} /></>}<Action label="Disable school pilot" disabled={busy} onPress={() => void run(async () => p.onConfigure(await api.configure({
        enabled: false
      })))} /></Section></>;
}
