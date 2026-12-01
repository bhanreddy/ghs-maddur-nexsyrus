import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExamIntelligenceService as api, Filters, StudentPage } from '../../services/examIntelligenceService';
import { useTheme } from '../../hooks/useTheme';
import { intelligenceTheme } from './palette';
import { Action, fmt, IntelligenceInput } from './IntelligencePrimitives';
import { useWorkspaceLayout } from './ResponsiveLayout';
export function useStudentDirectory(filters: Filters, options: {
  page: number;
  limit: number;
  search: string;
  sort?: string;
  state?: string;
  refresh: number;
  enabled?: boolean;
}) {
  const [attempt, setAttempt] = useState(0),
    [result, setResult] = useState<{
      key: string;
      data?: StudentPage;
      error?: string;
    }>({
      key: ''
    });
  const {
    refresh,
    enabled = true,
    ...query
  } = options;
  const scope = {
      ...filters,
      student_id: undefined
    },
    key = JSON.stringify({
      scope,
      ...query,
      refresh,
      attempt,
      enabled
    });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setResult({
      key
    });
    api.students(scope, query).then(data => {
      if (active) setResult({
        key,
        data
      });
    }).catch(error => {
      if (active) setResult({
        key,
        error: error instanceof Error ? error.message : 'Could not load students. Please retry.'
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = result.key === key ? result : undefined;
  return {
    data: current?.data || null,
    error: current?.error || '',
    loading: enabled && !current?.data && !current?.error,
    retry: () => setAttempt(v => v + 1)
  };
}
export function StudentPageBar({
  page,
  limit,
  total,
  loading,
  onPage
}: {
  page: number;
  limit: number;
  total: number;
  loading: boolean;
  onPage: (page: number) => void;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    pages = Math.max(1, Math.ceil(total / limit));
  const numbers = Array.from(new Set([1, ...Array.from({
    length: 3
  }, (_, i) => page + i - 1).filter(n => n > 1 && n < pages), pages])).sort((a, b) => a - b);
  return <View style={{
    gap: 8,
    paddingVertical: 8
  }}><View style={{
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap'
    }}>
    <Action label="Previous page" icon="chevron-back" iconOnly={layout.phone} compact={layout.phone} disabled={loading || page <= 1} onPress={() => onPage(page - 1)} />
    <Text accessibilityLiveRegion="polite" style={{
        color: t.text,
        fontSize: 12,
        fontWeight: '700'
      }}>{loading ? `Loading page ${page}…` : total ? `Page ${page} of ${pages}` : `Page ${page}`}</Text>
    <Action label="Next page" icon="chevron-forward" iconOnly={layout.phone} compact={layout.phone} disabled={loading || page >= pages || !total} onPress={() => onPage(page + 1)} />
  </View>{!layout.phone && pages > 1 && <View style={{
      flexDirection: 'row',
      gap: 6,
      alignItems: 'center'
    }}>{numbers.map((n, i) => <React.Fragment key={n}>{i > 0 && n > numbers[i - 1] + 1 && <Text style={{
          color: t.muted
        }}>…</Text>}<Action label={`Page ${n}`} selected={page === n} disabled={loading || page === n} onPress={() => onPage(n)} /></React.Fragment>)}</View>}
  <Text style={{
      color: t.muted,
      fontSize: 11
    }}>{loading ? 'Fetching matching students…' : total ? `Showing ${(page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total} students · ${limit} per page` : 'No matching students'}</Text></View>;
}
export function StudentDirectoryLoading({
  search,
  page
}: {
  search?: string;
  page: number;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark);
  return <View accessibilityLiveRegion="polite" style={{
    minHeight: 130,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    backgroundColor: t.inset,
    borderRadius: 14,
    padding: 18
  }}><ActivityIndicator accessibilityLabel={search ? 'Searching students' : 'Loading student page'} color={t.accent} /><Text style={{
      color: t.text,
      fontSize: 13,
      fontWeight: '700'
    }}>{search ? 'Searching students…' : `Loading students on page ${page}…`}</Text><Text style={{
      color: t.muted,
      fontSize: 11
    }}>Results are matched by name or admission number.</Text></View>;
}

export const subjectStudentFilters = {
  'Pass rate': { state: 'support', title: 'Students below the pass mark', empty: 'No students with assessed marks are below the pass mark.' },
  Participation: { state: 'nonparticipating', title: 'Students without an assessed result', empty: 'All eligible students have an assessed result.' },
  'Marks entry': { state: 'incomplete_entry', title: 'Students with incomplete marks entry', empty: 'No marks entries need completion.' }
} as const;

type SubjectStudentListProps = {
  filters: Filters;
  resultFilter: typeof subjectStudentFilters[keyof typeof subjectStudentFilters];
  sections: ReadonlyMap<string, string>;
  refresh: number;
  onStudent: (id: string) => void;
};

const subjectPageSize = 10;
const resultLabels: Record<string, string> = {
  absent: 'Absent',
  medical_absence: 'Medical absence',
  pending: 'Marks pending',
  withheld: 'Withheld',
  invalid: 'Marks need correction',
  unsubmitted: 'Marks missing'
};

export function SubjectStudents({ filters, resultFilter, sections, refresh, onStudent }: SubjectStudentListProps) {
  const { isDark } = useTheme();
  const t = intelligenceTheme(isDark);
  const [page, setPage] = useState(1);
  const { data, error, loading, retry } = useStudentDirectory(filters, {
    page,
    limit: subjectPageSize,
    search: '',
    state: resultFilter.state,
    refresh
  });
  useEffect(() => {
    if (!data) return;
    const lastPage = Math.max(1, Math.ceil(data.total / subjectPageSize));
    if (page > lastPage) setPage(lastPage);
  }, [data, page]);

  return <View style={subjectStudentsStyles.list}>
    <View style={subjectStudentsStyles.header}>
      <Text accessibilityRole="header" style={[subjectStudentsStyles.title, { color: t.text }]}>{resultFilter.title}</Text>
      {data && <Text accessibilityLiveRegion="polite" style={[subjectStudentsStyles.detail, { color: t.muted }]}>
        {`${data.total} ${data.total === 1 ? 'student' : 'students'}`}
      </Text>}
    </View>
    {loading && <ActivityIndicator accessibilityLabel="Loading matching students" color={t.accent} />}
    {!!error && <View style={subjectStudentsStyles.list}>
      <Text accessibilityRole="alert" style={{ color: t.text }}>{error}</Text>
      <View style={subjectStudentsStyles.header}><Action label="Retry loading matching students" onPress={retry} /></View>
    </View>}
    {data?.total === 0 && <Text style={[subjectStudentsStyles.detail, { color: t.muted }]}>{resultFilter.empty}</Text>}
    {data?.students.map(student => {
      const details = student.subjects.filter(subject => subject.matches_filter).map(subject => {
        const label = resultFilter.state === 'support' ? `${fmt(subject.score)} / ${fmt(subject.max_marks)}` : resultLabels[subject.state] ?? subject.state;
        const section = sections.size > 1 ? sections.get(subject.class_section_id) : undefined;
        return section ? `${section} · ${label}` : label;
      }).join('  |  ');
      return <Pressable key={student.student_id} accessibilityRole="button" onPress={() => onStudent(student.student_id)}
        accessibilityLabel={`Open student ${student.display_name}, admission ${student.admission_no}${details ? `, ${details}` : ''}`}
        style={({ pressed }) => [
          subjectStudentsStyles.student,
          { borderColor: t.border, backgroundColor: t.surface, opacity: pressed ? .75 : 1 }
        ]}>
        <View style={subjectStudentsStyles.identity}>
          <Text style={[subjectStudentsStyles.name, { color: t.text }]}>{student.display_name}</Text>
          <Text style={[subjectStudentsStyles.detail, { color: t.muted }]}>Admission {student.admission_no}</Text>
        </View>
        {!!details && <Text style={[subjectStudentsStyles.detail, { color: t.text }]}>{details}</Text>}
        <Ionicons name="chevron-forward" size={16} color={t.accent} />
      </Pressable>;
    })}
    {data && data.total > subjectPageSize && <StudentPageBar page={page} limit={subjectPageSize} total={data.total} loading={false} onPage={setPage} />}
  </View>;
}

const subjectStudentsStyles = StyleSheet.create({
  list: { gap: 8 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 15, lineHeight: 21, fontWeight: '800' },
  detail: { fontSize: 12, lineHeight: 17, flexShrink: 1 },
  name: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  student: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', minHeight: 52, gap: 8, padding: 10, borderWidth: 1, borderRadius: 10 },
  identity: { flexGrow: 1, flexShrink: 1, minWidth: 120, gap: 2 }
});

/** Direct lookup in Student 360; searches the entire scoped cohort, not only the visible page. */
export function StudentFinder({
  filters,
  refresh,
  onSelect
}: {
  filters: Filters;
  refresh: number;
  onSelect: (id: string) => void;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    [search, setSearch] = useState(''),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const active = search.trim().length >= 2,
    pending = search.trim() !== query;
  const directory = useStudentDirectory(filters, {
    search: query,
    page,
    limit: 10,
    refresh,
    enabled: query.length >= 2
  });
  const data = !pending ? directory.data : null,
    loading = active && (pending || directory.loading);
  useEffect(() => {
    if (data && page > Math.max(1, Math.ceil(data.total / 10))) setPage(Math.max(1, Math.ceil(data.total / 10)));
  }, [data, page]);
  return <View style={{
    gap: 10
  }}><View style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8
    }}><Ionicons name="search-outline" color={t.accent} size={20} /><IntelligenceInput accessibilityLabel="Find another student" placeholder="Search name or admission number" value={search} onChangeText={setSearch} maxLength={100} autoCorrect={false} style={{
        flex: 1,
        minWidth: 0,
        minHeight: 48
      }} />{!!search && <Action label="Clear student search" icon="close" iconOnly onPress={() => {
        setSearch('');
        setQuery('');
        setPage(1);
      }} />}</View>
  {!active && <Text style={{
      color: t.muted,
      fontSize: 11
    }}>Find any student in this exam/class. Enter at least 2 characters.</Text>}
  {loading && <StudentDirectoryLoading search={search} page={page} />}
  {active && !pending && !!directory.error && <View style={{
      gap: 8
    }}><Text accessibilityRole="alert" style={{
        color: t.muted
      }}>{directory.error}</Text><Action label="Retry student search" onPress={directory.retry} /></View>}
  {active && data && <><Text style={{
        color: t.muted,
        fontSize: 11
      }}>{data.total} matching students</Text>{data.students.map(student => <Pressable key={student.student_id} accessibilityRole="button" accessibilityLabel={`View analysis for ${student.display_name}, admission ${student.admission_no}`} onPress={() => {
        onSelect(student.student_id);
        setSearch('');
        setQuery('');
        setPage(1);
      }} style={{
        minHeight: 48,
        padding: 12,
        borderRadius: 12,
        backgroundColor: t.inset,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
      }}><View style={{
          flex: 1
        }}><Text style={{
            color: t.text,
            fontWeight: '700',
            fontSize: 13
          }}>{student.display_name}</Text><Text style={{
            color: t.muted,
            fontSize: 11
          }}>Admission {student.admission_no}</Text></View><Ionicons name="arrow-forward" color={t.accent} size={18} /></Pressable>)}{!data.total && <Text style={{
        color: t.muted,
        fontSize: 12
      }}>No student matches that name or admission number in the selected scope.</Text>}<StudentPageBar page={page} limit={10} total={data.total} loading={loading} onPage={setPage} /></>}
  </View>;
}
