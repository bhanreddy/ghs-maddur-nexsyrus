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

function Shortcut({
  label,
  detail,
  value,
  icon,
  run,
  colors,
}: {
  label: string;
  detail: string;
  value?: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  run: () => void;
  colors: Colors;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={detail}
      onPress={run}
      style={({ pressed }) => [s.shortcut, { backgroundColor: pressed ? colors.tint : colors.paper }]}
    >
      <View style={[s.shortcutIcon, { backgroundColor: colors.tint }]}>
        <Ionicons name={icon} size={19} color={colors.accent} />
      </View>
      <View style={s.shortcutText}>
        <Text style={[s.name, { color: colors.ink }]}>{label}</Text>
        <Text style={[s.detail, { color: colors.faint }]}>{detail}</Text>
        {value && <Text style={[s.value, { color: colors.ink }]}>{value}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.faint} />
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
  todayCollection,
}: {
  dues: CampusDues;
  dark: boolean;
  onTools: () => void;
  waiting: boolean;
  todayCollection?: string | null;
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
        <Animated.View style={[s.inspector, motion.reveal]}>
          {active ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Select class, ' + active.label}
              onPress={() => setPicker(true)}
              style={({ pressed }) => [s.classPicker, pressed && { opacity: 0.65 }]}
            >
              <Text numberOfLines={1} style={[title(wide ? 29 : 24), { flexShrink: 1 }]}>
                {active.label}
              </Text>
              <Ionicons name="chevron-down" size={19} color={colors.ink} />
            </Pressable>
          ) : (
            <Text accessibilityRole="header" style={title(24)}>
              {pending ? 'Loading classes…' : dues.failed ? 'Campus unavailable' : 'Accounts'}
            </Text>
          )}

          {active?.amount != null && active.count != null && (
            <View style={[s.balance, outline, { backgroundColor: colors.tint }]}>
              <View style={s.balanceMetric}>
                <Text style={[s.detail, faint]}>Open dues</Text>
                <Text style={[s.metricValue, ink]}>{money(active.amount)}</Text>
              </View>
              <View style={s.balanceMetric}>
                <Text style={[s.detail, faint]}>Students with dues</Text>
                <Text style={[s.metricValue, ink]}>{active.count.toLocaleString('en-IN')}</Text>
              </View>
            </View>
          )}

          <View style={s.tools}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dues.canCollect ? 'Collect fees' : 'All tools'}
              accessibilityHint={dues.canCollect && active ? `Find a student in ${active.label} to record a payment` : undefined}
              onPress={dues.canCollect ? fees : onTools}
              style={({ pressed }) => [s.collect, { backgroundColor: pressed ? '#a5200e' : '#d9361d' }]}
            >
              <Text style={s.cta}>{dues.canCollect ? 'Collect fees' : 'All tools'}</Text>
              <Ionicons name="arrow-forward" color="#fff" size={21} />
            </Pressable>
            {(dues.canView || dues.canRemind) && (
              <View style={[s.shortcuts, outline]}>
                {dues.canView && (
                  <Shortcut label="Due slips" detail="Print fee notices" icon="print-outline" run={slips} colors={colors} />
                )}
                {dues.canView && dues.canRemind && <View style={[s.divider, outline]} />}
                {dues.canRemind && (
                  <Shortcut label="Reminders" detail="Follow up on unpaid fees" icon="notifications-outline" run={reminders} colors={colors} />
                )}
              </View>
            )}
          </View>

          {active && (active.count ?? 0) > 0 && (
            <View>
              <View style={[s.heading, s.rosterHeading, outline]}>
                <Text accessibilityRole="header" style={[s.sectionTitle, ink]}>Student balances</Text>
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
              {(wide || expanded) && pages > 1 && (
                <View style={[s.line, s.rosterPager]}>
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
                  <Text style={faint}>{current} / {pages}</Text>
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
          )}
          {dues.failed && (
            <View style={s.heading}>
              {active && <Text style={[s.detail, faint]}>Couldn’t refresh class balances.</Text>}
              <Action label="Retry campus" colors={colors} run={() => void dues.refresh()} />
            </View>
          )}
          {dues.unassigned && (
            <Text style={faint}>Unassigned dues · {money(dues.unassigned.outstanding_amount)}</Text>
          )}

          <View style={s.tools}>
            <Text accessibilityRole="header" style={[s.sectionTitle, ink]}>Desk shortcuts</Text>
            <View style={[s.shortcuts, outline]}>
              {dues.canCollect && (
                <>
                  <Shortcut
                    label="Today’s collection"
                    detail="Review today’s payments"
                    value={todayCollection ?? undefined}
                    icon="calendar-outline"
                    run={() => router.push('/accounts/fees/today-collection')}
                    colors={colors}
                  />
                  <View style={[s.divider, outline]} />
                </>
              )}
              <Shortcut
                label="Receipts"
                detail="Find and reprint receipts"
                icon="receipt-outline"
                run={() => router.push('/accounts/receipts')}
                colors={colors}
              />
            </View>
          </View>
        </Animated.View>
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
  panel: { alignSelf: 'stretch' },
  inspector: { gap: 20 },
  sheet: { borderTopLeftRadius: 21, borderTopRightRadius: 21 },
  handle: { width: 48, height: 5, alignSelf: 'center', borderRadius: 4, marginBottom: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  classPicker: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44 },
  balance: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, padding: 16, borderWidth: 1, borderRadius: 12 },
  balanceMetric: { flexGrow: 1, flexBasis: 100, gap: 4 },
  metricValue: { fontSize: 23, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tools: { gap: 10 },
  sectionTitle: { flexShrink: 1, fontSize: 16, fontWeight: '700' },
  shortcuts: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, padding: 10 },
  shortcutIcon: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  shortcutText: { flex: 1, minWidth: 0, gap: 2 },
  detail: { flexShrink: 1, fontSize: 13 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  rosterHeading: { minHeight: 44, borderBottomWidth: 1 },
  rosterPager: { justifyContent: 'center', gap: 10 },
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
