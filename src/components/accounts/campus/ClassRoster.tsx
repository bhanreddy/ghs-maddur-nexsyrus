import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AppTextInput from '../../AppTextInput';
import { Avatar } from '../../Avatar';
import { useApiQuery } from '../../../hooks/useApiQuery';
import type { FeeDefaulterItem, FeeDefaultersResponse } from '../../../services/feeRecoveryService';
import type { StudentListPage } from '../../../services/studentService';
import { styles as inputStyles } from '../../../theme/styles';
import type { Student } from '../../../types/models';
import { type ClassDue, type Colors, money } from './model';

const STUDENT_ROW_HEIGHT = 58;
const MOBILE_PAGE_SIZE = 3;
const EXPANDED_PAGE_SIZE = 10;

type RosterProps = {
  item: ClassDue;
  userId: string;
  canBrowse: boolean;
  refresh: number;
  panelHeight?: number;
  compact: boolean;
  colors: Colors;
};

type StudentRow = {
  id: string;
  name: string;
  admission: string;
  section?: string;
  photo?: string;
  due?: number;
};

// Older servers may ignore a class filter. Only link ledgers from the requested roster.
function studentRow(row: Student | FeeDefaulterItem, classId: string, duesOnly: boolean): StudentRow | null {
  if (!row || typeof row !== 'object') return null;
  if ('student_id' in row) {
    if (!duesOnly || !row.student_id || row.class_id !== classId || !Number.isFinite(row.total_outstanding)) {
      return null;
    }
    return {
      id: row.student_id,
      name: row.student_name || row.admission_no,
      admission: row.admission_no,
      section: row.section_name,
      due: row.total_outstanding,
    };
  }
  const enrollment = row.current_enrollment;
  if (duesOnly || !row.id || enrollment?.class_id !== classId) return null;
  if (enrollment.status && enrollment.status !== 'active') return null;
  const fullName = [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(' ');
  return {
    id: row.id,
    name: row.display_name || fullName || row.admission_no,
    admission: row.admission_no,
    section: enrollment.section_name,
    photo: row.photo_url,
  };
}

function StudentPage({
  item,
  userId,
  colors,
  limit,
  compact,
  page,
  setPage,
  search,
  duesOnly,
  toggleSize,
}: Pick<RosterProps, 'item' | 'userId' | 'colors' | 'compact'> & {
  limit: number;
  page: number;
  setPage: (page: number) => void;
  search: string;
  duesOnly: boolean;
  toggleSize?: () => void;
}) {
  const router = useRouter();
  const { data, loading, error, refetch } = useApiQuery<StudentListPage | FeeDefaultersResponse>(
    duesOnly ? '/fees/recovery/defaulters' : '/students',
    duesOnly ? 'campus-students' : 'campus-directory',
    0,
    userId,
    {
      query: {
        class_id: item.id,
        page,
        limit,
        search: search || undefined,
        lifecycle: duesOnly ? undefined : 'active',
      },
      silent: true,
      revalidateOnMount: true,
    },
  );
  const students = Array.isArray(data?.data)
    ? data.data.map((row) => studentRow(row, item.id, duesOnly))
    : null;
  const pagination = data && students && ('pagination' in data ? data.pagination : data.meta);
  const fallbackCount = duesOnly && !search ? item.count : students?.length;
  const total = pagination?.total ?? fallbackCount ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;
  const valid = students?.every((student): student is StudentRow => student !== null);
  useEffect(() => {
    if (valid && !error && page > pages) setPage(pages);
  }, [error, valid, page, pages, setPage]);

  if (loading && !data) return <ActivityIndicator style={s.status} color={colors.accent} />;
  if (error || !valid) {
    return (
      <View style={s.status}>
        <Text style={{ color: colors.faint }}>Couldn’t load students.</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry students"
          onPress={() => void refetch()}
          style={s.control}
        >
          <Text style={[s.label, { color: colors.accent }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }
  if (!students.length) {
    const empty = search ? 'No matches' : 'No students';
    return (
      <Text accessibilityLiveRegion="polite" style={[s.status, { color: colors.faint }]}>
        {empty}
        {duesOnly ? ' with dues' : ''} in {item.label}.
      </Text>
    );
  }
  return (
    <View>
      {students.map((student) => {
        const { id, name, admission, section, photo, due } = student;
        const detail = [admission && `Adm. ${admission}`, section && `Sec. ${section}`]
          .filter(Boolean)
          .join(' · ');
        const amount = due == null ? null : money(due);
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${name} fee ledger${amount ? `, ${amount} due` : ''}`}
            accessibilityHint={detail}
            onPress={() =>
              router.push({ pathname: '/accounts/fees/details', params: { studentId: id, name } })
            }
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              s.row,
              {
                borderColor: colors.border,
                backgroundColor: pressed || hovered ? colors.tint : colors.paper,
              },
            ]}
          >
            {(!compact || !amount) && <Avatar name={name} photoUrl={photo} size={34} />}
            <View style={s.identity}>
              <Text numberOfLines={2} style={[s.name, { color: colors.ink }]}>
                {name}
              </Text>
              {!!detail && <Text style={[s.detail, { color: colors.faint }]}>{detail}</Text>}
            </View>
            {amount && (
              <Text style={[s.amount, compact && s.smallAmount, { color: colors.ink }]}>{amount}</Text>
            )}
            <Ionicons name="chevron-forward" size={16} color={colors.faint} />
          </Pressable>
        );
      })}
      {(pages > 1 || (toggleSize && total > MOBILE_PAGE_SIZE)) && (
        <View style={s.line}>
          <Text accessibilityLiveRegion="polite" style={[s.range, { color: colors.faint }]}>
            {offset + 1}–{offset + students.length} of {total}
          </Text>
          {toggleSize && (
            <Pressable accessibilityRole="button" onPress={toggleSize} style={s.control}>
              <Text style={[s.label, { color: colors.accent }]}>
                {limit === EXPANDED_PAGE_SIZE
                  ? 'Show less'
                  : total > EXPANDED_PAGE_SIZE
                    ? 'Show 10'
                    : 'View all'}
              </Text>
            </Pressable>
          )}
          {pages > 1 && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous students"
                disabled={page === 1}
                onPress={() => setPage(page - 1)}
                style={({ pressed }) => [s.control, pressed && s.pressed]}
              >
                <Ionicons name="chevron-back" size={18} color={page === 1 ? colors.border : colors.ink} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next students"
                disabled={page >= pages}
                onPress={() => setPage(page + 1)}
                style={({ pressed }) => [s.control, pressed && s.pressed]}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={page >= pages ? colors.border : colors.ink}
                />
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

export default function ClassRoster({
  item,
  userId,
  canBrowse,
  refresh,
  panelHeight,
  compact,
  colors,
}: RosterProps) {
  const hasDues = (item.count ?? 0) > 0;
  const [duesOnly, setDuesOnly] = useState(hasDues);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  // Reserve room for the class header, actions, search field, pager and desk links beside the map.
  const reservedHeight = item.amount != null ? 550 : 448;
  const mobileLimit = expanded ? EXPANDED_PAGE_SIZE : MOBILE_PAGE_SIZE;
  const pageSize = panelHeight
    ? Math.max(3, Math.floor((panelHeight - reservedHeight) / STUDENT_ROW_HEIGHT))
    : mobileLimit;
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const query = input.trim();
  useEffect(() => {
    if (query === search) return;
    const timer = setTimeout(() => setSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  function edit(text: string) {
    setInput(text);
    setPage(1);
    if (!text.trim()) setSearch('');
  }

  function toggleSize() {
    setExpanded(!expanded);
    setPage(1);
  }

  return (
    <View>
      <View style={[s.line, s.heading]}>
        <Text accessibilityRole="header" style={[s.title, { color: colors.ink }]}>
          {canBrowse ? 'Student ledgers' : 'Students with dues'}
        </Text>
        {hasDues && canBrowse && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="With dues only"
            accessibilityState={{ checked: duesOnly }}
            onPress={() => {
              setPage(1);
              setDuesOnly(!duesOnly);
            }}
            style={({ pressed }) => [s.control, s.line, pressed && s.pressed]}
          >
            <Ionicons
              name={duesOnly ? 'checkbox' : 'square-outline'}
              size={18}
              color={duesOnly ? colors.accent : colors.faint}
            />
            <Text style={[s.label, { color: colors.ink }]}>With dues only</Text>
          </Pressable>
        )}
      </View>
      <View style={[s.line, s.search, { borderColor: focused ? colors.accent : colors.border }]}>
        <Ionicons name="search-outline" size={18} color={colors.faint} />
        <AppTextInput
          accessibilityLabel={`Search students in ${item.label}`}
          placeholder="Name or admission number"
          placeholderTextColor={colors.faint}
          autoCorrect={false}
          returnKeyType="search"
          maxLength={100}
          value={input}
          onChangeText={edit}
          onSubmitEditing={() => setSearch(query)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[inputStyles.inputInChrome, { color: colors.ink }]}
        />
        {!!input && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear student search"
            style={s.control}
            onPress={() => edit('')}
          >
            <Ionicons name="close-circle" size={19} color={colors.faint} />
          </Pressable>
        )}
      </View>
      {query !== search ? (
        <ActivityIndicator style={s.status} color={colors.accent} />
      ) : (
        <StudentPage
          key={`${duesOnly}:${pageSize}:${page}:${refresh}:${search}`}
          item={item}
          userId={userId}
          colors={colors}
          limit={pageSize}
          compact={compact}
          toggleSize={panelHeight ? undefined : toggleSize}
          page={page}
          setPage={setPage}
          search={search}
          duesOnly={duesOnly}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heading: { justifyContent: 'space-between', minHeight: 40, flexWrap: 'wrap' },
  title: { fontSize: 18, fontWeight: '700', letterSpacing: -0.4 },
  label: { fontSize: 14, fontWeight: '600' },
  search: { minHeight: 46, paddingLeft: 12, gap: 10, borderRadius: 10, borderWidth: 1, marginBottom: 6 },
  control: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  status: { paddingVertical: 24, alignItems: 'center', textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: STUDENT_ROW_HEIGHT,
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 13 },
  amount: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  smallAmount: { fontSize: 14 },
  range: { flex: 1, fontSize: 14, fontVariant: ['tabular-nums'] },
});
