import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { TourTarget } from '../../features/app-tour';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { ClassService, type ClassInfo } from '../../services/classService';
import { FeeDueSlipService as slips } from '../../services/feeDueSlipService';
import type {
  DocumentTemplate,
  FeeDueStudentsResponse,
  DocumentGenerationJob,
} from '../../types/documentTemplate';
import { printOrSaveSlips } from '../../utils/documentSlipPdf';
import AdminHeader from '../AdminHeader';
import { classLabel, money } from '../accounts/campus/model';

// The web editor and preview use HTML controls. On phones the server renders
// the same saved templates and the OS handles PDF preview, sharing and print.
export default function NativeDueSlips({ classId }: { classId?: string }) {
  const { user, schoolId } = useAuth();
  return <SlipWorkspace key={schoolId + ':' + user?.userId} initial={classId} />;
}

function SlipWorkspace({ initial }: { initial?: string }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const [classId, setClassId] = useState(initial);
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [template, setTemplate] = useState<string>();
  const [history, setHistory] = useState<DocumentGenerationJob[]>();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<FeeDueStudentsResponse>();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [working, setWorking] = useState(false);
  const busy = useRef(false);
  const focused = useRef(false);
  const [version, reload] = useState(0);
  useEffect(() => {
    let active = true;
    void ClassService.getClasses()
      .then((data) => {
        if (active) setClasses(data);
      })
      .catch(() => {});
    void slips
      .getTemplates()
      .then((data) => {
        if (!active) return;
        setTemplates(data);
        setTemplate(data.find((t) => t.is_default)?.id || data[0]?.id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const log = !!history;
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) return;
    focused.current = true;
    setWorking(busy.current);
    let active = true;
    setError(false);
    setList(undefined);
    setSelected([]);
    const timer = setTimeout(
      async () => {
        try {
          if (log) {
            const records = await slips.getHistory();
            if (active) setHistory(records);
          } else {
            const data = await slips.getDueStudents({
              class_id: classId,
              fee_status: 'Pending',
              page,
              limit: 25,
              search: query.trim() || undefined,
            });
            if (classId && data.students.some((row) => row.class_id !== classId))
              throw new Error('Invalid class');
            if (active) setList(data);
          }
        } catch {
          if (active) setError(true);
        }
      },
      query ? 300 : 0,
    );
    return () => {
      active = false;
      focused.current = false;
      clearTimeout(timer);
    };
  }, [classId, query, page, version, log, isFocused]);
  const generate = async () => {
    if (!selected.length || busy.current) return;
    busy.current = true;
    setWorking(true);
    try {
      const job = await slips.generateSlips({
        student_ids: selected,
        template_id: template,
        output_format: 'pdf',
        filters: { class_id: classId },
      });
      if (!focused.current) return;
      if (!job.html || job.student_count !== selected.length)
        throw new Error('Some records changed. Refresh the list before printing.');
      await printOrSaveSlips(job.html);
    } catch (err) {
      if (focused.current)
        Alert.alert('Fee due slips', err instanceof Error ? err.message : 'Unable to create PDF');
    } finally {
      busy.current = false;
      if (focused.current) setWorking(false);
    }
  };
  const ink = { color: colors.textPrimary };
  const button = (title: string, run: () => void, active = false, disabled = false, key = title) => (
    <Pressable
      accessibilityRole="button"
      key={key}
      onPress={run}
      disabled={disabled || working}
      style={[
        s.button,
        {
          borderColor: colors.border,
          opacity: disabled ? 0.45 : 1,
          backgroundColor: active ? colors.primary : colors.surface,
        },
      ]}
    >
      <Text style={{ color: active ? 'white' : colors.textPrimary, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
  const rows = list?.students ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TourTarget id="screen.accounts-fees-fee-due-slips.overview">
        <AdminHeader title="Fee due slips" showBackButton />
      </TourTarget>
      <TourTarget id="screen.accounts-fees-fee-due-slips.workspace" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <View style={s.line}>
            {button('Students', () => setHistory(undefined), !log)}
            {button('History', () => setHistory([]), log)}
            {button('Refresh', () => reload((v) => v + 1))}
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={ink}>
              Couldn’t load records. Tap Refresh to retry.
            </Text>
          ) : null}
          {history ? (
            history.map((job) => (
              <View style={[s.entry, { borderColor: colors.border }]} key={job.id}>
                <Text style={ink}>
                  {new Date(job.created_at).toLocaleDateString('en-IN')} · {job.student_count} slips ·{' '}
                  {job.status}
                </Text>
                <Text style={ink}>{money(job.total_due_amount)}</Text>
              </View>
            ))
          ) : (
            <>
              <ScrollView horizontal contentContainerStyle={s.line}>
                {button(
                  'All classes',
                  () => {
                    setClassId(undefined);
                    setPage(1);
                  },
                  !classId,
                )}
                {classes.map((c) =>
                  button(
                    classLabel(c.name),
                    () => {
                      setClassId(c.id);
                      setPage(1);
                    },
                    c.id === classId,
                    false,
                    c.id,
                  ),
                )}
              </ScrollView>
              <TextInput
                value={query}
                editable={!working}
                placeholder="Name or admission number"
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Search students"
                onChangeText={(text) => {
                  setQuery(text);
                  setPage(1);
                }}
                style={[s.button, ink, { borderColor: colors.border }]}
              />
              {templates.length > 0 && (
                <ScrollView horizontal contentContainerStyle={s.line}>
                  {templates.map((t) =>
                    button(t.name, () => setTemplate(t.id), template === t.id, false, t.id),
                  )}
                </ScrollView>
              )}
              {!list && !error && <ActivityIndicator />}
              {list && (
                <Text style={ink}>
                  {list.pagination.total} students · {money(list.summary.total_due)} due
                </Text>
              )}
              {rows.length > 0 && (
                <View style={s.line}>
                  {button(selected.length === rows.length ? 'Clear selection' : 'Select page', () =>
                    setSelected(selected.length === rows.length ? [] : rows.map((row) => row.student_id)),
                  )}
                  {button(
                    working ? 'Preparing…' : 'Create PDF (' + selected.length + ')',
                    () => void generate(),
                    true,
                    !selected.length,
                  )}
                </View>
              )}
              {rows.map((row) => {
                const checked = selected.includes(row.student_id);
                return (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    key={row.student_id}
                    disabled={working}
                    style={[s.entry, { borderColor: colors.border }]}
                    onPress={() =>
                      setSelected((ids) =>
                        checked ? ids.filter((id) => id !== row.student_id) : [...ids, row.student_id],
                      )
                    }
                  >
                    <Text style={{ color: colors.primary, fontSize: 20 }}>{checked ? '☑' : '☐'}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[ink, { fontWeight: '600' }]}>{row.student_name}</Text>
                      <Text style={ink}>
                        {row.class_name} {row.section_name} · {row.admission_no}
                      </Text>
                    </View>
                    <Text style={ink}>{money(row.due_amount)}</Text>
                  </Pressable>
                );
              })}
              {list && list.pagination.total_pages > 1 && (
                <View style={s.line}>
                  {button('Previous', () => setPage(page - 1), false, page === 1)}
                  <Text style={ink}>
                    {page} / {list.pagination.total_pages}
                  </Text>
                  {button('Next', () => setPage(page + 1), false, page >= list.pagination.total_pages)}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </TourTarget>
    </View>
  );
}
const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    minHeight: 52,
    borderBottomWidth: 1,
  },
  button: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 10,
  },
});
