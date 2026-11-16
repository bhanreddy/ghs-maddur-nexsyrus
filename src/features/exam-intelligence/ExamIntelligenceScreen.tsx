import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AdminHeader from '../../components/AdminHeader';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { TourTarget } from '../app-tour';
import { ExamIntelligenceService as api, Capabilities, Context, Filters, Report } from '../../services/examIntelligenceService';
import { WorkspaceLayoutContext, workspaceLayout } from './ResponsiveLayout';
import { WorkspaceHero, WorkspaceTabs, ScopeNotice } from './WorkspaceChrome';
import { MetricCards, ScoreHistogram } from './IntelligenceCharts';
import { intelligenceTheme } from './palette';
import { Action, Picker, Section } from './IntelligencePrimitives';
import { AnalyticalSearch } from './DeeperAnalysis';
import LegacyExamAnalyticsScreen from './LegacyExamAnalyticsScreen';
import { OverviewPanel, SubjectPanel, ComparisonPanel, StudentPanel, HeatmapPanel, RecordsPanel, PlansPanel, ReportsPanel, PanelProps } from './WorkspacePanels';
export const FILTER_KEYS = ['academic_year_id', 'exam_type', 'exam_id', 'class_section_id', 'subject_id', 'baseline_exam_id', 'baseline_class_section_id', 'student_id'] as const;
const ROW_STATES = new Set(['support', 'borderline', 'next_grade', 'improving', 'declining', 'assessed', 'absent', 'medical_absence', 'exempt', 'pending', 'withheld', 'invalid', 'unsubmitted', 'highest', 'lowest']);
const TABS = ['Command centre', 'Class analysis', 'Comparison', 'Subject outcomes', 'Student 360', 'Heatmaps', 'Support plans', 'Reports & views'] as const;
export const message = (err: unknown) => err instanceof Error ? err.message : 'Could not load exam intelligence. Please retry.';
export default function ExamIntelligenceScreen() {
  const {
      isDark
    } = useTheme(),
    {
      user,
      schoolId,
      portalContexts
    } = useAuth(),
    router = useRouter(),
    params = useLocalSearchParams();
  const {
    width: windowWidth
  } = useWindowDimensions();
  const [workspaceWidth, setWorkspaceWidth] = useState(windowWidth),
    [expandedFilters, setExpandedFilters] = useState(false);
  const layout = workspaceLayout(workspaceWidth);
  const authScope = JSON.stringify({
    user: user?.userId || user?.id,
    school: schoolId,
    roles: user?.roles,
    role: user?.role?.code,
    permissions: user?.permissions,
    context: portalContexts?.activeContextId
  });
  const [dataScope, setDataScope] = useState(authScope);
  const scopeMatches = dataScope === authScope;
  const [cap, setCap] = useState<Capabilities | null>(null),
    [context, setContext] = useState<Context | null>(null),
    [report, setReport] = useState<Report | null>(null),
    [reportScope, setReportScope] = useState('');
  const [tab, setTab] = useState<string>(typeof params.workspace === 'string' && TABS.includes(params.workspace as typeof TABS[number]) ? params.workspace : 'Command centre'),
    [legacy, setLegacy] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0),
    [state, setState] = useState(typeof params.result_state === 'string' && ROW_STATES.has(params.result_state) ? params.result_state : '');
  const generation = useRef(0);
  const encoded = JSON.stringify(Object.fromEntries(FILTER_KEYS.map(k => [k, typeof params[k] === 'string' && params[k] ? params[k] : undefined])));
  const filters = useMemo(() => JSON.parse(encoded) as Filters, [encoded]);
  const scope = JSON.stringify({
    ...filters,
    student_id: undefined
  });
  const update = useCallback((patch: Partial<Record<keyof Filters, string | undefined>>, push = false, workspace = tab, resultState = state) => {
    const next = {
        ...filters,
        ...patch
      },
      nextParams = {
        ...Object.fromEntries(FILTER_KEYS.map(k => [k, next[k] || ''])),
        workspace,
        result_state: resultState
      };
    if (push) router.push({
      pathname: '/admin/exam-analytics',
      params: nextParams
    });else router.setParams(nextParams);
  }, [filters, router, tab, state]);
  useEffect(() => {
    setState(typeof params.result_state === 'string' && ROW_STATES.has(params.result_state) ? params.result_state : '');
  }, [params.result_state]);
  useEffect(() => {
    if (typeof params.workspace === 'string' && TABS.includes(params.workspace as typeof TABS[number])) setTab(params.workspace);
  }, [params.workspace]);
  useEffect(() => {
    setDataScope(authScope);
    setLegacy(false);
    setCap(null);
    setContext(null);
    setReport(null);
    setError('');
    const seq = ++generation.current;
    api.capabilities().then(data => {
      if (seq === generation.current) setCap(data);
    }).catch(e => {
      if (seq === generation.current) setError(message(e));
    });
    return () => {
      generation.current = seq + 1;
    };
  }, [authScope, refresh]);
  useEffect(() => {
    if (!cap?.enabled || !scopeMatches) return;
    let active = true;
    setContext(null);
    api.context(filters).then(data => {
      if (!active) return;
      setContext(data);
      if (!filters.exam_id || !filters.academic_year_id) {
        const chosen = data.exams.find(e => e.id === filters.exam_id) || data.exams.find(e => !filters.exam_type || e.exam_type === filters.exam_type);
        router.setParams({
          academic_year_id: data.academic_year_id || '',
          exam_id: chosen?.id || ''
        });
      }
    }).catch(e => {
      if (active) setError(message(e));
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cap?.enabled, filters.academic_year_id, filters.exam_type, authScope, scopeMatches]);
  useEffect(() => {
    if (!cap?.enabled || !scopeMatches || !filters.exam_id) {
      setReport(null);
      setBusy(false);
      return;
    }
    let active = true;
    setReport(null);
    setBusy(true);
    setError('');
    api.summary(filters).then(data => {
      if (active) {
        setReport(data);
        setReportScope(scope);
      }
    }).catch(e => {
      if (active) setError(message(e));
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cap?.enabled, scope, refresh, authScope, scopeMatches]);
  const design = intelligenceTheme(isDark);
  const text = {
    color: design.muted,
    fontSize: 12,
    lineHeight: 19
  };
  const shared: PanelProps = {
    filters,
    context,
    report: report!,
    update,
    refresh,
    onError: e => setError(message(e)),
    onStudents: (nextState = '', patch = {}) => {
      update({
        ...patch,
        student_id: undefined
      }, true, 'Class analysis', nextState);
    },
    onStudent: (id, subjectId) => {
      update({
        student_id: id,
        ...(subjectId ? {
          subject_id: subjectId
        } : {})
      }, true, 'Student 360');
    }
  };
  if (legacy && scopeMatches) return <View style={{
    flex: 1
  }}><View style={{
      padding: 10
    }}><Action label="Return to Exam Intelligence" onPress={() => setLegacy(false)} /></View><LegacyExamAnalyticsScreen /></View>;
  return <WorkspaceLayoutContext.Provider value={layout}><TourTarget id="screen.admin-exam-analytics.workspace" native><View onLayout={event => setWorkspaceWidth(Math.round(event.nativeEvent.layout.width))} style={{
        flex: 1,
        backgroundColor: design.background
      }}><TourTarget id="screen.admin-exam-analytics.overview"><AdminHeader title={layout.width < 360 ? "Exam insights" : "Exam Intelligence"} showNotification={layout.width >= 360} showBackButton /></TourTarget><ScrollView contentContainerStyle={{
          width: '100%',
          maxWidth: 1800,
          alignSelf: 'center',
          padding: layout.gutter,
          paddingBottom: layout.phone ? 32 : 48,
          gap: layout.gap
        }} keyboardShouldPersistTaps="handled">
    <WorkspaceHero busy={busy} report={scopeMatches && reportScope === scope ? report : null} onRefresh={() => setRefresh(v => v + 1)} onLegacy={() => setLegacy(true)} />
    {!!error && <Section title="Unable to load this view"><Text accessibilityRole="alert" style={{
              color: design.text
            }}>{error}</Text><Action label="Retry" onPress={() => setRefresh(v => v + 1)} /></Section>}
    {(!cap || !scopeMatches) && !error && <ActivityIndicator accessibilityLabel="Checking analytics access" />}
    {cap && scopeMatches && !cap.enabled && <Section title={cap.schema_ready === false ? 'Storage update required' : 'Enable the school pilot'} description="Published valid records drive achievement. Overall results remain unavailable until required subject eligibility is confirmed. The original workflow stays available. Install the documented Exam Intelligence migration before enabling a school."><Action label="Enable Exam Intelligence for this school" disabled={busy || cap.schema_ready === false} onPress={() => {
              setBusy(true);
              api.configure({
                enabled: true
              }).then(setCap).catch(e => setError(message(e))).finally(() => setBusy(false));
            }} /></Section>}
    {cap?.enabled && scopeMatches && <><View style={{
              backgroundColor: design.surface,
              borderWidth: 1,
              borderColor: design.border,
              borderRadius: 20,
              padding: layout.phone ? 12 : 16,
              gap: 10
            }}><View style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10
              }}><View style={{
                  gap: 4,
                  flex: 1,
                  minWidth: layout.phone ? 90 : 140
                }}><Text style={{
                    color: design.text,
                    fontSize: 15,
                    fontWeight: '800'
                  }}>{layout.phone ? 'Explore results' : 'Your analysis, your perspective'}</Text>{!layout.phone && <Text style={{
                    color: design.muted,
                    fontSize: 11
                  }}>Choose an exam and explore the evidence.</Text>}</View>{layout.phone && <Action label={expandedFilters ? 'Fewer filters' : 'More filters'} icon="options-outline" selected={expandedFilters} onPress={() => setExpandedFilters(v => !v)} />}<View style={{
                  flexGrow: 1,
                  flexBasis: layout.phone ? '100%' : 260,
                  maxWidth: layout.phone ? undefined : 470,
                  minWidth: 0
                }}><AnalyticalSearch filters={filters} onError={e => setError(message(e))} onHit={hit => {
                    const next = Object.fromEntries(FILTER_KEYS.map(k => [k, hit.filters[k]]));
                    update(next, true, hit.type === 'student' ? 'Student 360' : hit.type === 'subject' ? 'Subject outcomes' : 'Class analysis');
                  }} /></View></View><View style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8
              }}>
      {(!layout.phone || expandedFilters) && <Picker label="Academic year" value={filters.academic_year_id} options={context?.years.map(y => ({
                  id: y.id,
                  label: y.code
                })) || []} onChange={id => update({
                  academic_year_id: id,
                  exam_id: undefined,
                  class_section_id: undefined,
                  subject_id: undefined,
                  student_id: undefined,
                  baseline_exam_id: undefined,
                  exam_type: undefined
                })} />}
      {(!layout.phone || expandedFilters) && <Picker label="Examination type" value={filters.exam_type || ''} options={[{
                  id: '',
                  label: 'All configured types'
                }, ...(context?.exam_types.map(id => ({
                  id,
                  label: id.replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\bFa\b/g, 'FA').replace(/\bSa\b/g, 'SA')
                })) || [])]} onChange={id => update({
                  exam_type: id || undefined,
                  exam_id: context?.exams.find(e => !id || e.exam_type === id)?.id,
                  student_id: undefined,
                  baseline_exam_id: undefined
                })} />}
      <Picker label="Examination" value={filters.exam_id} options={context?.exams.filter(e => !filters.exam_type || e.exam_type === filters.exam_type).map(e => ({
                  id: e.id,
                  label: `${e.name}${e.results_published ? '' : ' · unpublished'}`
                })) || []} onChange={id => update({
                  exam_id: id,
                  student_id: undefined,
                  baseline_exam_id: filters.baseline_exam_id === id ? undefined : filters.baseline_exam_id
                })} />
      <Picker label="Class & section" value={filters.class_section_id || ''} options={[{
                  id: '',
                  label: layout.phone ? 'All classes' : 'All scheduled classes'
                }, ...(context?.class_sections.map(c => ({
                  id: c.id,
                  label: `${c.class_name}-${c.section_name}`
                })) || [])]} onChange={id => update({
                  class_section_id: id || undefined,
                  student_id: undefined
                })} />
      {(!layout.phone || expandedFilters) && <Picker label="Subject detail" value={filters.subject_id || ''} options={[{
                  id: '',
                  label: layout.phone ? 'All subjects' : 'All scheduled subjects'
                }, ...(context?.subjects.map(s => ({
                  id: s.id,
                  label: s.name
                })) || [])]} onChange={id => update({
                  subject_id: id || undefined
                })} />}
    </View>{layout.phone && !expandedFilters && <Text style={{
                fontSize: 10,
                color: design.muted
              }}>{context?.years.find(y => y.id === filters.academic_year_id)?.code || 'Academic year'} · {context?.subjects.find(s => s.id === filters.subject_id)?.name || 'All scheduled subjects'}</Text>}</View><WorkspaceTabs tabs={TABS} selected={tab} onSelect={t => {
              setTab(t);
              router.setParams({
                workspace: t
              });
            }} />
    {busy && <Section title="Refreshing the evidence"><ActivityIndicator /><Text style={text}>Calculating a coherent school-scoped snapshot…</Text></Section>}
    {context && !context.exams.length && <Section title="No examinations match this scope"><Text style={text}>Select another examination type or year, or configure an examination through the existing Exams workspace.</Text></Section>}
    {report && reportScope === scope && !busy && <><View style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8
              }}><Text style={{
                  color: design.text,
                  fontSize: 13,
                  fontWeight: '700'
                }}>{report.exam.name} <Text style={{
                    color: design.muted,
                    fontWeight: '400'
                  }}> / {tab}</Text></Text><Text style={{
                  color: design.muted,
                  fontSize: 10
                }}>Snapshot · {new Date(report.provenance.data_as_of).toLocaleString()} · {report.provenance.publication}</Text></View>
      {!report.provenance.eligibility_confirmed && <ScopeNotice onConfigure={() => {
                setTab('Reports & views');
                router.setParams({
                  workspace: 'Reports & views'
                });
              }} />}
      <View key={`${authScope}:${tab}`} style={{
                gap: layout.gap
              }}>
      {tab === 'Command centre' && <OverviewPanel {...shared} />}
      {tab === 'Class analysis' && <><MetricCards {...shared} /><RecordsPanel {...shared} state={state} setState={value => {
                    setState(value);
                    router.setParams({
                      result_state: value
                    });
                  }} /><SubjectPanel {...shared} /><ScoreHistogram subjects={report.subjects.filter(s => !filters.subject_id || s.subject_id === filters.subject_id)} /></>}
      {tab === 'Comparison' && <ComparisonPanel {...shared} />}
      {tab === 'Subject outcomes' && <SubjectPanel {...shared} distributions />}
      {tab === 'Student 360' && <StudentPanel {...shared} />}
      {tab === 'Heatmaps' && <HeatmapPanel {...shared} />}
      {tab === 'Support plans' && <PlansPanel {...shared} />}
      {tab === 'Reports & views' && <ReportsPanel {...shared} capabilities={cap} onConfigure={value => {
                  setCap(value);
                  setRefresh(v => v + 1);
                }} />}
      </View><Text style={text}>Single-exam paper analysis. Subject selection filters subject panels; student comparisons show every subject. Headline KPIs retain the selected exam/class scope. Final-term weighted results remain in the existing result reports.</Text>
    </>}
    </>}
  </ScrollView></View></TourTarget></WorkspaceLayoutContext.Provider>;
}
