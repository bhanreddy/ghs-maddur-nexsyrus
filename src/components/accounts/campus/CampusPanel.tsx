import React, { useMemo, useState } from 'react';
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
import ClassRoster from './ClassRoster';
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
  icon,
  run,
  colors,
}: {
  label: string;
  detail: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  run: () => void;
  colors: Colors;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={detail}
      onPress={run}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.shortcut,
        { borderColor: colors.border, backgroundColor: pressed || hovered ? colors.tint : colors.paper },
      ]}
    >
      <Ionicons name={icon} size={18} color={colors.accent} />
      <Text style={[s.shortcutLabel, { color: colors.ink }]}>{label}</Text>
    </Pressable>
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
  const motion = useCampusMotion();
  const wide = width >= 890 && fontScale < 1.45;
  const inspectorWidth = Math.min(540, Math.max(330, width * 0.315));
  const compact = (wide ? inspectorWidth : width) / fontScale < 390;
  const reserved = !wide && width < 600 && !list && dues.items.length > perMap ? 34 : 0;
  const stageHeight = wide
    ? Math.max(620, Math.min(1000, height - 68, (width - inspectorWidth) * 0.96))
    : Math.min(560, width * 0.75 + 95);
  const group = useMemo(
    () => mapPage(dues.items, choice ?? dues.items.find((item) => item.count)?.id),
    [dues.items, choice],
  );
  const active = group.active;
  const pending = waiting || dues.loading;
  const hasDues = (active?.count ?? 0) > 0;
  const showRoster = hasDues || (dues.canBrowseStudents && !pending);
  function select(id: string) {
    motion.move();
    setChoice(id);
    if (Platform.OS === 'web' && campusClass !== id) router.setParams({ campusClass: id });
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
            <View style={s.heading}>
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
              {dues.items.length > 1 && (
                <View style={[s.segment, outline]}>
                  <Action
                    label="Previous class"
                    symbol="‹"
                    colors={colors}
                    disabled={group.index === 0}
                    run={() => select(dues.items[group.index - 1].id)}
                  />
                  <View style={[s.divider, outline]} />
                  <Action
                    label="Next class"
                    symbol="›"
                    colors={colors}
                    disabled={group.index === dues.items.length - 1}
                    run={() => select(dues.items[group.index + 1].id)}
                  />
                </View>
              )}
            </View>
          ) : (
            <Text accessibilityRole="header" style={title(24)}>
              {pending ? 'Loading classes…' : dues.failed ? 'Campus unavailable' : 'Accounts'}
            </Text>
          )}

          {active?.amount != null && active.count != null && (
            <View style={[s.balance, compact && s.compactBalance, outline, { backgroundColor: colors.tint }]}>
              <View style={[s.balanceMetric, compact && s.compactMetric]}>
                <Text style={[s.detail, faint]}>Open dues</Text>
                <Text style={[s.metricValue, compact && s.smallValue, ink]}>{money(active.amount)}</Text>
              </View>
              <View style={[s.balanceMetric, compact && s.compactMetric]}>
                <Text style={[s.detail, faint]}>Students with dues</Text>
                <Text style={[s.metricValue, compact && s.smallValue, ink]}>
                  {active.count.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          )}

          <View style={s.tools}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dues.canCollect ? 'Collect fees' : 'All tools'}
              accessibilityHint={
                dues.canCollect && active
                  ? `Find a student in ${active.label} to record a payment`
                  : undefined
              }
              onPress={dues.canCollect ? fees : onTools}
              style={({ pressed }) => [s.collect, { backgroundColor: pressed ? '#a5200e' : '#d9361d' }]}
            >
              <Text style={s.cta}>{dues.canCollect ? 'Collect fees' : 'All tools'}</Text>
              <Ionicons name="arrow-forward" color="#fff" size={21} />
            </Pressable>
            {dues.canView && (
              <View style={s.shortcuts}>
                <Shortcut
                  label="Due slips"
                  detail="Print fee notices"
                  icon="print-outline"
                  run={slips}
                  colors={colors}
                />
                {dues.canRemind && (
                  <Shortcut
                    label="Reminders"
                    detail="Follow up on unpaid fees"
                    icon="notifications-outline"
                    run={reminders}
                    colors={colors}
                  />
                )}
              </View>
            )}
          </View>

          {active && dues.userId && showRoster && (
            <ClassRoster
              key={`${dues.userId}:${active.id}:${hasDues}:${dues.canBrowseStudents}`}
              item={active}
              userId={dues.userId}
              canBrowse={dues.canBrowseStudents}
              refresh={dues.revision}
              panelHeight={wide ? stageHeight : undefined}
              compact={compact}
              colors={colors}
            />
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

          <View style={[s.desk, outline]}>
            {dues.canCollect && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    todayCollection ? `Today’s collection, ${todayCollection}` : 'Today’s collection'
                  }
                  onPress={() => router.push('/accounts/fees/today-collection')}
                  style={({ pressed }) => [s.deskLink, pressed && { opacity: 0.6 }]}
                >
                  <View style={s.deskLabel}>
                    <Text style={[s.detail, faint]}>Today’s collection</Text>
                    <Ionicons name="open-outline" size={14} color={colors.faint} />
                  </View>
                  <Text style={[s.value, ink]}>{todayCollection ?? 'View report'}</Text>
                </Pressable>
                <View style={[s.divider, outline]} />
              </>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Receipts"
              accessibilityHint="Find and reprint receipts"
              onPress={() => router.push('/accounts/receipts')}
              style={({ pressed }) => [s.deskLink, pressed && { opacity: 0.6 }]}
            >
              <View style={s.deskLabel}>
                <Text style={[s.detail, faint]}>Receipts</Text>
                <Ionicons name="open-outline" size={14} color={colors.faint} />
              </View>
              <Text style={[s.name, ink]}>Find or reprint</Text>
            </Pressable>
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  tab: { alignItems: 'center', justifyContent: 'center', minHeight: 36, paddingHorizontal: 8 },
  panel: { alignSelf: 'stretch' },
  inspector: { gap: 16 },
  sheet: { borderTopLeftRadius: 21, borderTopRightRadius: 21 },
  handle: { width: 48, height: 5, alignSelf: 'center', borderRadius: 4, marginBottom: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  classPicker: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 8, minHeight: 44 },
  balance: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, padding: 16, borderWidth: 1, borderRadius: 12 },
  compactBalance: { flexDirection: 'column', flexWrap: 'nowrap', padding: 12, gap: 6 },
  balanceMetric: { flexGrow: 1, gap: 4, maxWidth: '100%' },
  compactMetric: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricValue: { fontSize: 23, fontWeight: '700', fontVariant: ['tabular-nums'] },
  smallValue: { fontSize: 18 },
  tools: { gap: 10 },
  shortcuts: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  shortcut: {
    flexBasis: 132,
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
  },
  shortcutLabel: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  detail: { flexShrink: 1, fontSize: 13 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth },
  desk: { flexDirection: 'row', gap: 16, paddingTop: 16, borderTopWidth: 1 },
  deskLink: { flex: 1, minWidth: 0, gap: 4, minHeight: 44 },
  deskLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
    paddingVertical: 7,
  },
  name: { fontSize: 16, fontWeight: '600' },
  value: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  action: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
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
