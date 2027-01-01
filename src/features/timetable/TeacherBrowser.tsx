import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppTextInput from '../../components/AppTextInput';
import { styles as ds } from '../../theme/styles';
import type { ClassSection } from '../../services/classService';
import {
  TIMETABLE_DAYS,
  TIMETABLE_DAY_LABELS,
  TimetableService,
  type DayOfWeek,
  type TimetableMode,
  type TimetableTeacher,
} from '../../services/timetableService';
import { sidebarWidth, workspaceGutter, type Tokens } from './theme';
import {
  groupTeacherAssignments,
  personInitials,
  searchTeachers,
  teacherName,
  type AssignedClass,
} from './teacherAssignments';

const teacherKey = (item: TimetableTeacher) => item.id;
const layout = (_: unknown, index: number) => ({ length: 64, offset: index * 64, index });

type SidebarProps = {
  c: Tokens;
  staff: TimetableTeacher[];
  activeId: string;
  onSelect: (id: string) => void;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  docked: boolean;
  open: boolean;
  close: () => void;
};

function Avatar({ name, active, c }: { name: string; active: boolean; c: Tokens }) {
  return (
    <View style={[s.avatar, { backgroundColor: active ? c.accent : c.trackBg }]}>
      <Text style={[s.strong, { color: active ? c.onAccent : c.textSecondary }]}>{personInitials(name)}</Text>
    </View>
  );
}

const TeacherRow = memo(function TeacherRow({
  item,
  active,
  c,
  onSelect,
}: {
  item: TimetableTeacher;
  active: boolean;
  c: Tokens;
  onSelect: SidebarProps['onSelect'];
}) {
  const name = teacherName(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`View classes for ${name}, ${item.staff_code || item.id.slice(-6)}`}
      onPress={() => onSelect(item.id)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.teacher,
        { backgroundColor: active ? c.accentSoft : hovered ? c.surfaceSunken : c.surface },
        pressed && s.pressed,
      ]}
    >
      <Avatar name={name} active={active} c={c} />
      <View style={s.grow}>
        <Text style={[s.strong, { color: active ? c.accentText : c.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[s.caption, { color: c.textSecondary }]} numberOfLines={1}>
          {item.staff_code || item.id.slice(-6)}
        </Text>
      </View>
      <Ionicons
        name={active ? 'checkmark-circle' : 'chevron-forward'}
        size={active ? 19 : 15}
        color={active ? c.accentText : c.textMuted}
      />
    </Pressable>
  );
});

function LoadingRows({ c, label }: { c: Tokens; label: string }) {
  return (
    <View style={s.placeholder} accessible accessibilityLabel={label} accessibilityState={{ busy: true }}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[s.skeleton, { backgroundColor: c.trackBg }]} />
      ))}
    </View>
  );
}

function Notice({
  c,
  title,
  hint,
  action,
  label,
}: {
  c: Tokens;
  title: string;
  hint: string;
  action?: () => void;
  label?: string;
}) {
  return (
    <View style={s.notice}>
      <Ionicons name="people-outline" size={26} color={c.accentText} />
      <Text style={[s.strong, { color: c.textPrimary }]}>{title}</Text>
      <Text style={[s.hint, { color: c.textSecondary }]}>{hint}</Text>
      {!!action && (
        <TouchableOpacity accessibilityRole="button" onPress={action} style={s.action}>
          <Text style={[s.strong, { color: c.accentText }]}>{label || 'Retry'}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export const TeacherSidebar = memo(function TeacherSidebar({
  staff,
  c,
  activeId,
  onSelect,
  loading,
  failed,
  retry,
  docked,
  open,
  close,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!docked && !open) {
      setQuery('');
      setFocused(false);
    }
  }, [docked, open]);
  const visible = useMemo(() => searchTeachers(staff, query), [staff, query]);
  const renderItem = useCallback(
    ({ item }: { item: TimetableTeacher }) => (
      <TeacherRow item={item} c={c} active={activeId === item.id} onSelect={onSelect} />
    ),
    [activeId, c, onSelect],
  );
  if (!docked && !open) return null;

  const panel = (
    <View style={[docked ? s.sidebar : s.drawer, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={[s.directoryHeader, { borderColor: c.border }]}>
        <View style={s.line}>
          <Ionicons name="people-outline" size={20} color={c.accentText} />
          <Text accessibilityRole="header" style={[s.heading, { color: c.textPrimary }]}>
            Teachers
          </Text>
          {!loading && !failed && (
            <Text style={[s.badge, { backgroundColor: c.accentSoft, color: c.accentText }]}>
              {visible.length === staff.length ? staff.length : `${visible.length} of ${staff.length}`}
            </Text>
          )}
          <View style={s.grow} />
          {!docked && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close teachers"
              onPress={close}
              style={s.iconButton}
            >
              <Ionicons name="close" size={22} color={c.textPrimary} />
            </TouchableOpacity>
          )}
        </View>
        <View style={[s.search, { backgroundColor: c.surfaceSunken, borderColor: focused ? c.accent : c.border }]}>
          <Ionicons name="search-outline" size={17} color={c.textSecondary} />
          <AppTextInput
            style={[ds.inputInChrome, { flex: 1, minWidth: 0, color: c.textPrimary, fontSize: 14 }]}
            placeholder="Search name or staff code"
            accessibilityLabel="Search teachers by name or staff code"
            placeholderTextColor={c.textSecondary}
            value={query}
            autoCorrect={false}
            autoCapitalize="none"
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          {!!query && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Clear teacher search"
              style={s.iconButton}
              onPress={() => setQuery('')}
            >
              <Ionicons name="close-circle" size={18} color={c.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      {loading ? (
        <LoadingRows c={c} label="Loading teachers" />
      ) : failed ? (
        <Notice c={c} title="Could not load teachers" hint="Check your connection and try again." action={retry} />
      ) : (
        <FlatList
          style={s.grow}
          contentContainerStyle={s.list}
          data={visible}
          renderItem={renderItem}
          keyExtractor={teacherKey}
          getItemLayout={layout}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          windowSize={5}
          ListEmptyComponent={
            staff.length ? (
              <Notice
                c={c}
                title="No matching teachers"
                hint="Try a different name or staff code."
                action={() => setQuery('')}
                label="Clear search"
              />
            ) : (
              <Notice
                c={c}
                title="No teachers available"
                hint="Check the active staff list in Manage Staff."
                action={retry}
                label="Refresh"
              />
            )
          }
        />
      )}
    </View>
  );
  if (docked) return panel;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.overlay, { backgroundColor: c.overlay }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Dismiss teacher list" />
        {panel}
      </KeyboardAvoidingView>
    </Modal>
  );
});

type ScheduleProps = {
  teacher: TimetableTeacher;
  yearId: string;
  year: string;
  mode: TimetableMode;
  compact: boolean;
  c: Tokens;
  loadMappings: (yearId: string) => Promise<ClassSection[]>;
  retry: () => void;
  openClass: (section: ClassSection, day?: DayOfWeek) => void;
};

function ClassRow({
  group,
  teacher,
  compact,
  c,
  openClass,
  uniform,
}: Pick<ScheduleProps, 'teacher' | 'compact' | 'c' | 'openClass'> & {
  group: AssignedClass;
  uniform: boolean;
}) {
  const { section, days, subjects } = group;
  const name = `${/^class\s/i.test(section.class_name) ? '' : 'Class '}${section.class_name} · Section ${section.section_name}`;
  const firstDay = TIMETABLE_DAYS.find((day) => days[day]?.length);
  const isClassTeacher = section.class_teacher_id === teacher.id;
  return (
    <View style={[s.classRow, compact && s.stacked, { borderColor: c.border }]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Open ${name} timetable`}
        style={[s.className, !compact && s.grow]}
        onPress={() => openClass(section, firstDay)}
      >
        <View style={s.grow}>
          <View style={s.classTitle}>
            <Text style={[s.strong, { color: c.textPrimary }]}>{name}</Text>
            {isClassTeacher && (
              <Text style={[s.role, { color: c.successText, backgroundColor: c.successSoft }]}>Class teacher</Text>
            )}
          </View>
          {!!subjects.size && (
            <Text style={[s.subjects, { color: c.textSecondary }]}>{[...subjects.values()].join(' · ')}</Text>
          )}
        </View>
        <Ionicons name="chevron-forward" size={16} color={c.accentText} />
      </TouchableOpacity>
      {!firstDay ? (
        <Text style={[s.unscheduled, !compact && !uniform && s.week, { color: c.textSecondary }]}>
          No periods scheduled
        </Text>
      ) : (
        <View style={[s.periods, !compact && !uniform && s.week, (compact || uniform) && s.wrap]}>
          {(uniform ? (['monday'] as const) : TIMETABLE_DAYS).map((day) => {
            const lessons = days[day] || [];
            if (!lessons.length)
              return compact ? null : (
                <Text key={day} style={[s.dash, { color: c.textMuted }]}>
                  –
                </Text>
              );
            const dayName = uniform ? 'Mon–Sat' : TIMETABLE_DAY_LABELS[day];
            return (
              <TouchableOpacity
                key={day}
                accessibilityRole="button"
                accessibilityLabel={`Open ${name}, ${dayName}, ${lessons.map((l) => `${l.subject_name}, period ${l.period_number}, ${l.start_time?.slice(0, 5) || ''}`).join(', ')}`}
                onPress={() => openClass(section, day)}
                style={[s.period, !(compact || uniform) && s.grow, { backgroundColor: c.accentSoft }]}
              >
                {(compact || uniform) && <Text style={[s.small, { color: c.textSecondary }]}>{dayName}</Text>}
                <Text style={[s.periodText, { color: c.accentText }]}>
                  {lessons.map((l) => 'P' + l.period_number).join(' ')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

export function TeacherSchedule({
  teacher,
  yearId,
  year,
  mode,
  compact,
  c,
  loadMappings,
  openClass,
  retry,
}: ScheduleProps) {
  const [data, setData] = useState<ReturnType<typeof groupTeacherAssignments>>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setData(undefined);
    if (!yearId) return;
    Promise.all([loadMappings(yearId), TimetableService.getTeacherAssignments(yearId, teacher.id)])
      .then(([sections, assignments]) => {
        if (active) setData(groupTeacherAssignments(teacher.id, sections, assignments, mode));
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Check your connection and try again.');
      });
    return () => {
      active = false;
    };
  }, [teacher.id, yearId, mode, loadMappings]);

  return (
    <View style={[s.schedule, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={[s.profile, { borderColor: c.border }]}>
        <Avatar name={teacherName(teacher)} active c={c} />
        <View style={s.grow}>
          <Text accessibilityRole="header" style={[s.heading, { color: c.textPrimary }]}>
            {teacherName(teacher)}
          </Text>
          <Text style={[s.subjects, { color: c.textSecondary }]} accessibilityLiveRegion="polite">
            {[
              teacher.staff_code,
              data && `${data.classes.length} ${data.classes.length === 1 ? 'class' : 'classes'}`,
              data && `${data.weeklyCount} ${data.weeklyCount === 1 ? 'period' : 'periods'} per week`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>
      {!yearId ? (
        <Notice c={c} title="Select an academic year" hint="Choose a year to see this teacher’s classes." />
      ) : error ? (
        <Notice c={c} title="Could not load classes" hint={error} action={retry} />
      ) : !data ? (
        <LoadingRows c={c} label="Loading assigned classes" />
      ) : !data.classes.length ? (
        <Notice
          c={c}
          title="No assigned classes"
          hint={`${teacherName(teacher)} has no classes in ${year}. Choose another teacher or year.`}
        />
      ) : (
        <>
          <View style={[s.columns, { backgroundColor: c.surfaceSunken }]}>
            <Text style={[s.strong, s.grow, { color: c.textSecondary }]}>Assigned classes</Text>
            {!compact && !data.uniform && (
              <View style={[s.periods, s.week]}>
                {TIMETABLE_DAYS.map((day) => (
                  <Text key={day} style={[s.day, { color: c.textSecondary }]}>
                    {TIMETABLE_DAY_LABELS[day]}
                  </Text>
                ))}
              </View>
            )}
          </View>
          {data.classes.map((group) => (
            <ClassRow
              key={group.section.id}
              group={group}
              teacher={teacher}
              c={c}
              compact={compact}
              openClass={openClass}
              uniform={data.uniform}
            />
          ))}
          {!!data.weeklyCount && (
            <Text style={[s.footnote, { color: c.textSecondary }]}>
              P1 = Period 1. Select a class or period to open its timetable.
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { fontSize: 18, fontWeight: '700', letterSpacing: -0.4 },
  strong: { fontSize: 14, fontWeight: '700' },
  small: { fontSize: 12, fontWeight: '600' },
  caption: { fontSize: 12, marginTop: 3 },
  sidebar: {
    width: sidebarWidth,
    marginRight: workspaceGutter,
    marginVertical: 16,
    borderWidth: 1,
    borderRadius: 18,
    overflow: 'hidden',
  },
  overlay: {
    flex: 1,
    alignItems: 'flex-end',
    paddingTop: Platform.OS === 'ios' ? 50 : 16,
    paddingBottom: 16,
    paddingHorizontal: 10,
  },
  drawer: { flex: 1, width: '100%', maxWidth: 360, borderRadius: 18, overflow: 'hidden' },
  directoryHeader: { padding: 14, gap: 12, borderBottomWidth: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, fontSize: 12, fontWeight: '700' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 12,
    paddingLeft: 10,
    borderWidth: 1,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 8 },
  teacher: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.66, transform: [{ scale: 0.98 }] },
  placeholder: { padding: 16, gap: 16 },
  skeleton: { height: 48, borderRadius: 12 },
  notice: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 32, gap: 8 },
  hint: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  schedule: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  profile: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 12, borderBottomWidth: 1 },
  columns: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 14 },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  className: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 4 },
  classTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  role: { paddingVertical: 3, paddingHorizontal: 6, borderRadius: 6, fontSize: 11, fontWeight: '600' },
  subjects: { fontSize: 13, lineHeight: 18, marginTop: 3 },
  periods: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  week: { width: '62%' },
  day: { flex: 1, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  dash: { flex: 1, textAlign: 'center' },
  wrap: { flexWrap: 'wrap', flexShrink: 1 },
  period: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 10,
    padding: 5,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  periodText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  unscheduled: { fontSize: 13 },
  footnote: { fontSize: 12, lineHeight: 18, padding: 16 },
});
