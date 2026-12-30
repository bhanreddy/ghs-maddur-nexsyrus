import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppTextInput from '../../components/AppTextInput';
import type { TimetableTeacher } from '../../services/timetableService';
import { loadWeek, type Group, type Layout, type Week } from './week';

type Colors = Record<
  | 'surface'
  | 'surfaceSunken'
  | 'textPrimary'
  | 'textSecondary'
  | 'accentSoft'
  | 'accentText'
  | 'accent'
  | 'onAccent'
  | 'border'
  | 'overlay'
  | 'danger',
  string
>;
type Props = {
  c: Colors;
  yearId: string;
  year: string;
  current: string | null;
  staff: TimetableTeacher[];
  close: () => void;
};

const keyFor = (group: Group) => group.id;
const Choice = memo(function Choice({
  item,
  checked,
  toggle,
  layout,
  c,
}: {
  item: Group;
  checked: boolean;
  toggle: (id: string) => void;
  layout: Layout;
  c: Colors;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => toggle(item.id)}
      style={[s.row, { minHeight: 48, borderBottomWidth: 1, borderColor: c.border }]}
    >
      <Ionicons
        name={checked ? 'checkbox' : 'square-outline'}
        size={21}
        color={checked ? c.accentText : c.textSecondary}
      />
      <Text style={[s.label, { flex: 1, color: c.textPrimary }]}>
        {layout === 'class' && !/^class\s/i.test(item.label) ? 'Class ' + item.label : item.label}
      </Text>
      <Text style={{ color: c.textSecondary }}>
        {item.lessons.length} {item.lessons.length === 1 ? 'lesson' : 'lessons'}
      </Text>
    </TouchableOpacity>
  );
});

export default function ExportDialog({ c, yearId, year, staff, current, close }: Props) {
  const [week, setWeek] = useState<Week>();
  const [progress, setProgress] = useState('Loading timetable…');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [layout, setLayout] = useState<Layout>('class');
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<Record<Layout, Set<string>>>({
    class: new Set(),
    teacher: new Set(),
  });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setError('');
    setWeek(undefined);
    setProgress('Loading timetable…');
    loadWeek(yearId, staff, () => active, setProgress)
      .then((data) => {
        if (!active || !data) return;
        setSelection({
          class: new Set(data.groups.class.map(keyFor)),
          teacher: new Set(data.groups.teacher.map(keyFor)),
        });
        setWeek(data);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load the complete week.');
      });
    return () => {
      active = false;
    };
  }, [yearId, staff, attempt]);

  const groups = useMemo(() => week?.groups[layout] || [], [week, layout]);
  const visible = useMemo(
    () => groups.filter((g) => g.label.toLowerCase().includes(query.trim().toLowerCase())),
    [groups, query],
  );
  const selected = groups.filter((g) => selection[layout].has(g.id));
  const hiddenCount = selected.length - visible.filter((g) => selection[layout].has(g.id)).length;
  const count = selected.reduce((n, g) => n + g.lessons.length, 0);
  const choose = (ids: string[]) => setSelection((prev) => ({ ...prev, [layout]: new Set(ids) }));
  const toggle = useCallback(
    (id: string) =>
      setSelection((prev) => {
        const next = new Set(prev[layout]);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return { ...prev, [layout]: next };
      }),
    [layout],
  );
  const renderItem = useCallback(
    ({ item }: { item: Group }) => (
      <Choice item={item} layout={layout} c={c} checked={selection[layout].has(item.id)} toggle={toggle} />
    ),
    [c, selection, layout, toggle],
  );

  async function save() {
    if (!week || busy || !count) return;
    setBusy(true);
    setError('');
    try {
      const { downloadWeek } = await import('./workbook');
      await downloadWeek(selected, week.periods, layout, year);
      close();
    } catch (err: any) {
      setError(err.message || 'Export failed. Please try again.');
      setBusy(false);
    }
  }

  const action = (label: string, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={s.action}>
      <Text style={[s.label, { color: c.accentText }]}>{label}</Text>
    </TouchableOpacity>
  );
  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) close();
      }}
    >
      <View style={[s.overlay, { backgroundColor: c.overlay }]}>
        <View style={[s.card, { backgroundColor: c.surface }]}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.textPrimary, fontSize: 20, fontWeight: '700' }}>Export to Excel</Text>
              <Text style={{ color: c.textSecondary, marginTop: 4 }}>{year} · Monday–Saturday</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close export"
              disabled={busy}
              onPress={close}
              style={[s.action, { width: 44 }]}
            >
              <Ionicons name="close" size={24} color={c.textPrimary} />
            </TouchableOpacity>
          </View>
          {!week ? (
            <View style={s.center}>
              {error ? (
                <>
                  <Text style={{ color: c.danger }}>{error}</Text>
                  {action('Retry', () => setAttempt((n) => n + 1))}
                </>
              ) : (
                <>
                  <ActivityIndicator color={c.accent} />
                  <Text style={{ color: c.textSecondary }}>{progress}</Text>
                </>
              )}
            </View>
          ) : (
            <>
              <View style={{ flex: 1 }} pointerEvents={busy ? 'none' : 'auto'}>
                <View
                  style={[s.row, { backgroundColor: c.surfaceSunken, borderRadius: 14, marginVertical: 12 }]}
                >
                  {(['class', 'teacher'] as const).map((mode) => (
                    <TouchableOpacity
                      key={mode}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: mode === layout }}
                      style={[
                        s.action,
                        { flex: 1, borderRadius: 14 },
                        mode === layout && { backgroundColor: c.accent },
                      ]}
                      onPress={() => {
                        setLayout(mode);
                        setQuery('');
                        setError('');
                      }}
                    >
                      <Text style={[s.label, { color: mode === layout ? c.onAccent : c.textSecondary }]}>
                        {mode === 'class' ? 'By class' : 'By teacher'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View
                  style={[
                    s.row,
                    {
                      borderColor: c.border,
                      borderWidth: 1,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      backgroundColor: c.surfaceSunken,
                    },
                  ]}
                >
                  <Ionicons name="search-outline" size={18} color={c.textSecondary} />
                  <AppTextInput
                    value={query}
                    onChangeText={setQuery}
                    accessibilityLabel={layout === 'class' ? 'Search classes' : 'Search teachers'}
                    placeholder={
                      layout === 'class' ? 'Search class or section' : 'Search teacher or staff code'
                    }
                    placeholderTextColor={c.textSecondary}
                    style={{
                      color: c.textPrimary,
                      backgroundColor: c.surfaceSunken,
                      flex: 1,
                      paddingHorizontal: 0,
                      borderWidth: 0,
                      minHeight: 44,
                    }}
                  />
                  {!!query && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                      onPress={() => setQuery('')}
                      style={s.action}
                    >
                      <Ionicons name="close-circle" size={20} color={c.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>
                <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
                  {action('Select all', () => choose(groups.map(keyFor)))}
                  {query.trim()
                    ? action('Only matches', () => choose(visible.map(keyFor)))
                    : layout === 'class' && current && groups.some((g) => g.id === current)
                      ? action('Current section only', () => choose([current]))
                      : null}
                  {action('Clear', () => choose([]))}
                </View>
                <FlatList
                  key={layout}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  data={visible}
                  renderItem={renderItem}
                  keyExtractor={keyFor}
                  ListEmptyComponent={
                    <Text style={{ color: c.textSecondary }}>
                      {query ? 'No matches' : 'No scheduled lessons'}
                    </Text>
                  }
                />
              </View>
              <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 12, gap: 5 }}>
                <Text style={[s.label, { color: c.textPrimary }]} accessibilityLiveRegion="polite">
                  {selected.length === groups.length && groups.length
                    ? layout === 'class'
                      ? 'All classes'
                      : 'All teachers'
                    : `${selected.length} of ${groups.length} selected`}{' '}
                  · {count} {count === 1 ? 'lesson' : 'lessons'}
                </Text>
                {hiddenCount > 0 && (
                  <Text style={{ color: c.accentText }}>{hiddenCount} selected outside this search</Text>
                )}
                <Text style={{ color: error ? c.danger : c.textSecondary, fontSize: 13 }}>
                  {error ||
                    (count
                      ? `1 lesson list + ${selected.length} weekly ${selected.length === 1 ? 'sheet' : 'sheets'}`
                      : selected.length
                        ? 'No lessons in this selection.'
                        : 'Choose at least one timetable.')}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={!count || busy}
                onPress={save}
                style={[
                  s.row,
                  s.action,
                  { backgroundColor: c.accent, borderRadius: 14, opacity: count ? 1 : 0.4 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={c.onAccent} />
                ) : (
                  <Ionicons name="download-outline" size={18} color={c.onAccent} />
                )}
                <Text style={[s.label, { color: c.onAccent }]}>
                  {busy
                    ? 'Preparing Excel…'
                    : Platform.OS === 'web'
                      ? 'Download Excel (.xlsx)'
                      : 'Save or share Excel (.xlsx)'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, padding: 12, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 540, height: '92%', maxHeight: 700, borderRadius: 22, padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontWeight: '600', fontSize: 14 },
  action: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
