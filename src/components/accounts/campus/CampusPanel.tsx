import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApiQuery } from '../../../hooks/useApiQuery';
import type { FeeDefaultersResponse } from '../../../services/feeRecoveryService';
import type { CampusDues } from './useCampusDues';
import { type ClassDue, type Colors, campusColors, mapPage, money, perMap } from './model';
import { useCampusMotion } from './useCampusMotion';
import ClassMap from './ClassMap';

type ActionProps = { label: string; run: () => void; colors: Colors; symbol?: string; disabled?: boolean };
function Action({ label, run, colors, symbol, disabled }: ActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={run}
      style={({ pressed }) => [s.action, { opacity: disabled ? 0.35 : pressed ? 0.55 : 1 }]}
    >
      <Text
        style={{
          color: colors.ink,
          fontWeight: '600',
          fontSize: symbol ? 22 : 15,
          textDecorationLine: symbol ? 'none' : 'underline',
        }}
      >
        {symbol || label}
      </Text>
    </Pressable>
  );
}
function Roster({
  item,
  userId,
  page,
  limit,
  colors,
  refresh,
  compact,
}: {
  item: ClassDue;
  userId: string | null;
  page: number;
  limit: number;
  colors: Colors;
  refresh: number;
  compact: boolean;
}) {
  const router = useRouter();
  const { data, loading, error, refetch } = useApiQuery<FeeDefaultersResponse>(
    '/fees/recovery/defaulters',
    'campus-students',
    0,
    userId,
    { query: { class_id: item.id, page, limit }, silent: true, revalidateOnMount: true },
  );
  const lastRefresh = React.useRef(refresh);
  useEffect(() => {
    if (lastRefresh.current !== refresh) {
      lastRefresh.current = refresh;
      void refetch();
    }
  }, [refresh, refetch]);
  const rows = data?.data;
  if (loading && !data) return <ActivityIndicator style={s.state} color={colors.accent} />;
  // Never display another class in the inspector if an old API ignores its filter.
  if (
    error ||
    !Array.isArray(rows) ||
    rows.some(
      (row) => !row?.student_id || row.class_id !== item.id || !Number.isFinite(row.total_outstanding),
    )
  ) {
    return (
      <View style={s.state}>
        <Text style={{ color: colors.faint }}>Couldn’t load students.</Text>
        <Action label="Retry students" run={() => void refetch()} colors={colors} />
      </View>
    );
  }
  if (!rows.length)
    return <Text style={[s.state, { color: colors.faint }]}>No current dues on this page.</Text>;
  return (
    <>
      {rows.map((row) => (
        <Pressable
          key={row.student_id}
          accessibilityRole="button"
          accessibilityLabel={`Open ${row.student_name} fee ledger, ${money(row.total_outstanding)} due`}
          onPress={() =>
            router.push({
              pathname: '/accounts/fees/details',
              params: { studentId: row.student_id, name: row.student_name },
            })
          }
          style={({ pressed }) => [
            s.row,
            {
              backgroundColor: pressed ? colors.tint : colors.paper,
              borderColor: colors.border,
              minHeight: compact ? 44 : 60,
            },
          ]}
        >
          <View style={[{ flex: 1, minWidth: 0 }, compact && s.line]}>
            <Text numberOfLines={1} style={[s.name, { color: colors.ink, flexShrink: 1 }]}>
              {row.student_name}
            </Text>
            <Text
              numberOfLines={1}
              style={{ color: colors.faint, fontSize: 14, marginLeft: compact ? 8 : 0 }}
            >
              {[row.class_name, row.section_name].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Text style={[s.value, { color: colors.ink }]}>{money(row.total_outstanding)}</Text>
        </Pressable>
      ))}
    </>
  );
}
function ClassList({
  classes,
  selected,
  onSelect,
  colors,
}: {
  classes: ClassDue[];
  selected?: string;
  onSelect: (id: string) => void;
  colors: Colors;
}) {
  return (
    <ScrollView nestedScrollEnabled contentContainerStyle={{ padding: 16, paddingTop: 6 }}>
      {classes.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          accessibilityState={{ selected: c.id === selected }}
          onPress={() => onSelect(c.id)}
          style={({ pressed }) => [
            s.row,
            {
              paddingHorizontal: 12,
              minHeight: 54,
              borderColor: colors.border,
              backgroundColor: c.id === selected || pressed ? colors.tint : colors.paper,
            },
          ]}
        >
          <Text style={[s.name, { color: colors.ink, flex: 1 }]}>{c.label}</Text>
          {c.amount != null && <Text style={[s.value, { color: colors.ink }]}>{money(c.amount)}</Text>}
          <Ionicons
            name={c.id === selected ? 'checkmark-circle' : 'chevron-forward'}
            size={19}
            color={c.id === selected ? colors.accent : colors.faint}
          />
        </Pressable>
      ))}
    </ScrollView>
  );
}

export default function CampusPanel({
  dues,
  dark,
  onTools,
  waiting,
}: {
  dues: CampusDues;
  dark: boolean;
  onTools: () => void;
  waiting: boolean;
}) {
  const colors = campusColors(dark);
  const { width, height, fontScale } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const router = useRouter();
  // Expo Router may remount this screen on browser Back. Keep only the
  // class identifier in the URL and resolve it against the current school.
  const { campusClass } = useLocalSearchParams<{ campusClass?: string }>();
  const [choice, setChoice] = useState<string | undefined>(
    typeof campusClass === 'string' ? campusClass : undefined,
  );
  const [list, setList] = useState(false);
  const [picker, setPicker] = useState(false);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const motion = useCampusMotion();
  const wide = width >= 890 && fontScale < 1.45;
  const dense = !wide || height < 810;
  const inspectorWidth = Math.min(540, Math.max(330, width * 0.315));
  const reserved = !wide && width < 600 && !list && dues.items.length > perMap ? 34 : 0;
  const stageHeight = wide
    ? Math.max(620, Math.min(1000, height - 68, (width - inspectorWidth) * 0.96))
    : Math.min(560, width * 0.75 + 95);
  const limit = wide ? 6 : expanded ? 10 : 3;
  const group = useMemo(
    () => mapPage(dues.items, choice ?? dues.items.find((item) => item.count)?.id),
    [dues.items, choice],
  );
  const active = group.active;
  const pages = Math.ceil((active?.count ?? 0) / limit);
  const current = Math.min(page, Math.max(pages, 1));
  const pending = waiting || dues.loading;
  function select(id: string) {
    motion.move();
    setChoice(id);
    if (Platform.OS === 'web' && campusClass !== id) router.setParams({ campusClass: id });
    setPage(1);
    setExpanded(false);
    setPicker(false);
    if (!wide) setList(false);
  }
  const params = active ? { classId: active.id } : {};
  const fees = () => router.push({ pathname: '/accounts/fees', params });
  const reminders = () =>
    router.push({ pathname: '/accounts/fees', params: { ...params, view: 'recovery' } });
  const slips = () => router.push({ pathname: '/accounts/fees/fee-due-slips', params });
  const title = (size: number) => ({
    fontSize: size,
    fontWeight: '700' as const,
    letterSpacing: -size * 0.035,
    color: colors.ink,
  });
  const ink = { color: colors.ink },
    faint = { color: colors.faint };
  const outline = { borderColor: colors.border };
  const classList = (
    <ClassList colors={colors} classes={dues.items} selected={active?.id} onSelect={select} />
  );
  return (
    <View style={[s.outer, wide && s.wide, outline, { backgroundColor: colors.map }]}>
      <View
        style={{
          height: stageHeight + reserved,
          paddingBottom: reserved,
          flex: wide ? 1 : undefined,
          minWidth: 0,
        }}
      >
        <View style={[s.top, { paddingHorizontal: wide ? 28 : 17, paddingTop: wide ? 23 : 14 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={title(wide ? 26 : 19)}>
              {dues.total != null || pending ? 'Open dues' : 'Classes'}
            </Text>
            {dues.total != null ? (
              <>
                <Text adjustsFontSizeToFit numberOfLines={1} style={title(wide ? 42 : 29)}>
                  {money(dues.total)}
                </Text>
                <Text style={[faint, { fontSize: wide ? 15 : 13 }]}>
                  {dues.failed ? 'School fees · Refresh failed' : 'School fees · Active students'}
                </Text>
              </>
            ) : pending ? (
              <ActivityIndicator
                style={{ alignSelf: 'flex-start', marginVertical: 10 }}
                color={colors.accent}
              />
            ) : (
              <Text style={[faint, { fontSize: 14 }]}>
                {dues.failed ? 'Dues unavailable' : 'School campus'}
              </Text>
            )}
          </View>
          <View style={[s.segment, outline, { backgroundColor: colors.paper }]}>
            {['Map', 'List'].map((v, i) => (
              <Pressable
                key={v}
                accessibilityRole="button"
                accessibilityState={{ selected: list === !!i }}
                accessibilityLabel={v}
                onPress={() => {
                  if (list !== !!i) {
                    motion.move();
                    setList(!!i);
                  }
                }}
                style={[
                  s.tab,
                  { backgroundColor: list === !!i ? colors.ink : colors.paper, minWidth: wide ? 75 : 52 },
                ]}
              >
                <Text
                  style={[
                    s.name,
                    { fontSize: wide ? 16 : 14, color: list === !!i ? colors.paper : colors.ink },
                  ]}
                >
                  {v}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        {list && dues.items.length ? (
          <Animated.View style={[{ flex: 1 }, motion.reveal]}>{classList}</Animated.View>
        ) : (
          <ClassMap dark={dark} colors={colors} motion={motion} group={group} select={select} />
        )}
        {dues.items.length > perMap && !list && (
          <View style={[s.pager, outline, { backgroundColor: colors.paper }]}>
            <Action
              symbol="‹"
              label="Previous classes"
              colors={colors}
              disabled={group.start === 0}
              run={() => select(dues.items[group.start - perMap].id)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose any class"
              onPress={() => setPicker(true)}
              style={s.action}
            >
              <Text style={[ink, { fontSize: 13, fontWeight: '600' }]}>
                {group.start + 1}–{group.start + group.page.length} of {dues.items.length}
              </Text>
            </Pressable>
            <Action
              symbol="›"
              label="Next classes"
              colors={colors}
              disabled={group.start + perMap >= dues.items.length}
              run={() => select(dues.items[group.start + perMap].id)}
            />
          </View>
        )}
      </View>
      <View
        style={[
          s.panel,
          outline,
          {
            backgroundColor: colors.paper,
            width: wide ? inspectorWidth : undefined,
            minHeight: wide ? stageHeight : undefined,
            borderLeftWidth: wide ? 1 : 0,
            borderTopWidth: wide ? 0 : 1,
            paddingHorizontal: wide ? 24 : 18,
            paddingVertical: wide ? 24 : 14,
          },
          !wide && s.sheet,
        ]}
      >
        {!wide && <View style={[s.handle, { backgroundColor: colors.border }]} />}
        <Animated.View style={[{ flexGrow: 1 }, motion.reveal]}>
          {active ? (
            <View style={{ flexGrow: 1 }}>
              <View style={[s.heading, !dense && { flexDirection: 'column', alignItems: 'flex-start' }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Select class, ' + active.label}
                  onPress={() => setPicker(true)}
                  style={[s.line, { flexShrink: 1, minHeight: 42, gap: 6 }]}
                >
                  <Text numberOfLines={1} style={[title(wide ? 29 : 24), { flexShrink: 1 }]}>
                    {active.label}
                  </Text>
                  <Ionicons name="chevron-down" size={19} color={colors.ink} />
                </Pressable>
                {active.amount != null && (
                  <Text
                    adjustsFontSizeToFit
                    numberOfLines={1}
                    style={[title(dense ? 23 : 36), { maxWidth: dense ? '53%' : '100%' }]}
                  >
                    {money(active.amount)}
                  </Text>
                )}
              </View>
              <View style={[s.heading, outline, { minHeight: 40, borderBottomWidth: 1, paddingBottom: 5 }]}>
                <Text style={[faint, { flexShrink: 1, fontSize: 15 }]}>
                  {active.count != null
                    ? `${active.count} student${active.count === 1 ? '' : 's'} with dues`
                    : pending
                      ? 'Loading balances…'
                      : 'Class tools'}
                </Text>
                {!wide && (active.count ?? 0) > 3 && (
                  <Action
                    label={expanded ? 'Show less' : 'View all'}
                    colors={colors}
                    run={() => {
                      motion.move();
                      setPage(1);
                      setExpanded(!expanded);
                    }}
                  />
                )}
              </View>
              {active.count != null && active.count > 0 ? (
                <Roster
                  key={active.id + ':' + current + ':' + limit}
                  page={current}
                  limit={limit}
                  item={active}
                  compact={dense}
                  userId={dues.userId}
                  refresh={dues.revision}
                  colors={colors}
                />
              ) : (
                <Text style={[s.state, faint]}>
                  {active.count === 0
                    ? 'No open school fees in this class.'
                    : pending
                      ? ''
                      : dues.failed
                        ? 'Class balances could not be loaded.'
                        : 'Choose an action for this class.'}
                </Text>
              )}
              {(wide || expanded) && pages > 1 && (
                <View style={[s.line, { justifyContent: 'center', gap: 10 }]}>
                  <Action
                    colors={colors}
                    label="Previous students"
                    symbol="‹"
                    disabled={current <= 1}
                    run={() => {
                      motion.move();
                      setPage(current - 1);
                    }}
                  />
                  <Text style={faint}>
                    {current} / {pages}
                  </Text>
                  <Action
                    colors={colors}
                    label="Next students"
                    symbol="›"
                    disabled={current >= pages}
                    run={() => {
                      motion.move();
                      setPage(current + 1);
                    }}
                  />
                </View>
              )}
            </View>
          ) : (
            <View style={[s.state, { flexGrow: 1 }]}>
              <Ionicons name="school-outline" size={36} color={colors.accent} />
              <Text style={title(22)}>
                {pending
                  ? 'Loading classes…'
                  : dues.failed
                    ? 'Campus unavailable'
                    : dues.total === 0
                      ? 'No open dues'
                      : 'Accounts'}
              </Text>
              {!pending && <Action label="All tools" run={onTools} colors={colors} />}
            </View>
          )}
          {dues.failed && <Action label="Retry campus" colors={colors} run={() => void dues.refresh()} />}
          {dues.unassigned && (
            <Text style={faint}>Unassigned dues · {money(dues.unassigned.outstanding_amount)}</Text>
          )}
        </Animated.View>
        <View style={[s.heading, { paddingVertical: wide ? 14 : 6 }]}>
          {dues.canView && <Action label="Due slips ↗" run={slips} colors={colors} />}
          {dues.canRemind && <Action label="Reminders ↗" run={reminders} colors={colors} />}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dues.canCollect ? 'Collect fees' : 'All tools'}
          onPress={dues.canCollect ? fees : onTools}
          style={({ pressed }) => [s.collect, { backgroundColor: pressed ? '#a5200e' : '#d9361d' }]}
        >
          <Text style={s.cta}>{dues.canCollect ? 'Collect fees' : 'All tools'}</Text>
          <Ionicons name="arrow-forward" color="#fff" size={21} />
        </Pressable>
      </View>
      {picker && (
        <Modal
          transparent
          visible
          animationType={motion.duration ? 'fade' : 'none'}
          onRequestClose={() => setPicker(false)}
        >
          <View style={[s.backdrop, { paddingTop: inset.top + 12, paddingBottom: inset.bottom + 12 }]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityLabel="Dismiss class picker"
              onPress={() => setPicker(false)}
            />
            <View style={[s.dialog, { backgroundColor: colors.paper }]}>
              <View style={[s.heading, { padding: 16 }]}>
                <Text style={title(22)}>Classes</Text>
                <Action label="Close" symbol="×" run={() => setPicker(false)} colors={colors} />
              </View>
              {classList}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  outer: { borderBottomWidth: 1 },
  wide: { flexDirection: 'row' },
  line: { flexDirection: 'row', alignItems: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  tab: { alignItems: 'center', justifyContent: 'center', minHeight: 36, paddingHorizontal: 8 },
  panel: { justifyContent: 'space-between' },
  sheet: { borderTopLeftRadius: 21, borderTopRightRadius: 21 },
  handle: { width: 48, height: 5, alignSelf: 'center', borderRadius: 4, marginBottom: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
    paddingVertical: 7,
  },
  name: { fontSize: 16, fontWeight: '600' },
  value: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  action: { alignItems: 'center', justifyContent: 'center', minHeight: 40, minWidth: 36 },
  state: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 25,
    textAlign: 'center',
  },
  pager: {
    position: 'absolute',
    bottom: 9,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
  },
  collect: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    borderRadius: 9,
    minHeight: 52,
  },
  cta: { color: '#fff', fontSize: 18, fontWeight: '700' },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#14141470',
    paddingHorizontal: 16,
  },
  dialog: { maxWidth: 460, width: '100%', maxHeight: '86%', borderRadius: 18, overflow: 'hidden' },
});
