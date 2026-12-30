import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Platform, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { useSelfAttendance } from '../../hooks/useSelfAttendance';
import { api } from '../../services/apiClient';
import AttendanceActionButton from './AttendanceActionButton';
import type { AttendanceLocationState } from '../../services/attendanceLocation';

const LOCATION_COPY: Record<AttendanceLocationState, [string, string]> = {
  idle: ['Ready to verify location', 'Your location is checked when you swipe.'],
  permission_required: ['Allow location access', 'Location is used only to verify your campus presence.'],
  permission_denied: ['Location access denied', 'Allow location access to verify your campus presence.'],
  permission_blocked: ['Allow location in Settings', 'Open app settings, allow location, then return here.'],
  services_disabled: ['Device location is off', 'Turn on location services, then return here.'],
  acquiring: ['Finding your location', 'Keep this screen open while GPS finds an accurate reading.'],
  stale: ['Ready for a fresh location', 'A new GPS reading is taken when you swipe.'],
  poor_accuracy: ['GPS accuracy is too low', 'Move to an open area and retry, or request an exception.'],
  boundary_uncertain: ['Move further inside campus', 'Your GPS accuracy overlaps the attendance boundary.'],
  inside: ['You’re inside campus', 'A fresh GPS reading will verify your attendance.'],
  outside: ['You’re outside campus', 'Move inside your permitted work location and retry.'],
  unavailable: ['GPS is unavailable', 'Move to an open area, check location settings, and retry.'],
  unconfigured: ['Campus setup required', 'Ask your administrator to configure the attendance location.'],
};
interface HistoryRow { id: string; attendance_date: string; status: string; check_in_time?: string; check_out_time?: string; is_verified?: boolean }
const rowKey = (row: HistoryRow) => row.id;
const formatTime = (value: string | null | undefined, zone: string) => value
  ? new Date(value).toLocaleTimeString('en-IN', { timeZone: zone, hour: 'numeric', minute: '2-digit' }) : '—';
const statusName = (value: string) => value.replaceAll('_', ' ').replace(/^./, char => char.toUpperCase());

function QuietButton({ label, onPress, disabled = false, icon, iconOnly = false }: {
  label: string; onPress: () => void; disabled?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; iconOnly?: boolean;
}) {
  const { theme: { colors: c, spacing: s, shape, typography: t } } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    onPressIn={() => { scale.value = withTiming(0.97, { duration: 90, reduceMotion: ReduceMotion.System }); }}
    onPressOut={() => { scale.value = withTiming(1, { duration: 120, reduceMotion: ReduceMotion.System }); }}>
    <Animated.View style={[{ minHeight: 44, minWidth: 44, paddingHorizontal: iconOnly ? s.sm : s.md,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s.sm,
      borderRadius: shape.borderRadiusMD, backgroundColor: iconOnly ? c.borderLight : undefined, opacity: disabled ? 0.4 : 1 }, animated]}>
      {icon && <Ionicons name={icon} size={iconOnly ? 20 : 16} color={c.primary} />}
      {!iconOnly && <Text style={{ color: c.primary, fontSize: t.fontSizeSM, fontWeight: '600', flexShrink: 1 }}>{label}</Text>}
    </Animated.View>
  </Pressable>;
}

function SchoolClock({ zone = 'Asia/Kolkata', serverTime }: { zone?: string; serverTime?: string }) {
  const { theme } = useTheme();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const parsed = serverTime ? new Date(serverTime).getTime() : Date.now();
    const offset = Number.isFinite(parsed) ? parsed - Date.now() : 0;
    setNow(new Date(Date.now() + offset));
    const timer = setInterval(() => setNow(new Date(Date.now() + offset)), 30_000);
    return () => clearInterval(timer);
  }, [serverTime]);
  return <Text style={{ color: theme.colors.textSecondary, fontSize: theme.typography.fontSizeSM }}>
    {now.toLocaleString('en-IN', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
  </Text>;
}

const HistoryItem = memo(function HistoryItem({ item, zone }: { item: HistoryRow; zone: string }) {
  const { theme: { colors: c, spacing: s, shape, typography: t } } = useTheme();
  return <View style={{ padding: s.lg, borderRadius: shape.borderRadiusLG, backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderLight, gap: s.sm }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: s.sm }}>
      <Text style={{ color: c.textPrimary, fontSize: t.fontSizeMD, fontWeight: '600' }}>{new Date(`${item.attendance_date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })}</Text>
      <Text style={{ color: c.textSecondary, fontSize: t.fontSizeSM }}>{statusName(item.status)}</Text>
    </View>
    <Text style={{ color: c.textSecondary, fontSize: t.fontSizeSM }}>In {formatTime(item.check_in_time, zone)}  ·  Out {formatTime(item.check_out_time, zone)}</Text>
  </View>;
});

export default function AttendancePanel({ embedded = false, isViewingAsAdmin = false, onAttendanceSuccess }: {
  embedded?: boolean; isViewingAsAdmin?: boolean; onAttendanceSuccess?: () => void;
}) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const state = useSelfAttendance(!isViewingAsAdmin, onAttendanceSuccess);
  const [reason, setReason] = useState('');
  const [showException, setShowException] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const historyGeneration = useRef(0);
  const identity = `${user?.schoolId}:${user?.userId}:${user?.portalContexts?.activeContextId}`;
  const historyIdentity = useRef(identity);
  historyIdentity.current = identity;
  const dateParts = (state.status?.attendance_date || new Date().toISOString().slice(0, 10)).split('-');
  const month = new Date(Date.UTC(Number(dateParts[0]), Number(dateParts[1]) - 1 + monthOffset, 1));
  const fromDate = month.toISOString().slice(0, 10);
  const toDate = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const loadHistory = useCallback(async () => {
    if (embedded || isViewingAsAdmin || !state.eligible || state.errorCode === 'STAFF_PROFILE_REQUIRED') return;
    const version = ++historyGeneration.current;
    setHistoryLoading(true); setHistoryError('');
    try {
      const rows = await api.get<HistoryRow[]>('/attendance/staff/me', { from_date: fromDate, to_date: toDate, limit: 100 });
      if (version === historyGeneration.current && historyIdentity.current === identity) setHistory(rows);
    } catch { if (version === historyGeneration.current) setHistoryError('Could not load attendance history. Retry when connected.'); }
    finally { if (version === historyGeneration.current) setHistoryLoading(false); }
  }, [embedded, isViewingAsAdmin, state.eligible, state.errorCode, fromDate, toDate, identity]);
  const invalidateHistory = useCallback(() => { historyGeneration.current++; }, []);
  useEffect(() => { setHistory([]); void loadHistory(); return invalidateHistory; }, [loadHistory, state.status?.last_updated_at, invalidateHistory]);
  const refresh = state.refresh;
  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try { await Promise.all([refresh(), loadHistory()]); }
    finally { setRefreshing(false); }
  }, [refresh, loadHistory]);
  const zone = state.status?.school_timezone || 'Asia/Kolkata';
  const renderHistory = useCallback(({ item }: { item: HistoryRow }) => <HistoryItem item={item} zone={zone} />, [zone]);
  const c = theme.colors, t = theme.typography, s = theme.spacing, shape = theme.shape;
  const card = { backgroundColor: c.surface, padding: s.lg + s.xs, borderRadius: shape.borderRadiusXL, borderWidth: 1, borderColor: c.borderLight, gap: s.md } as const;
  const title = { color: c.textStrong, fontSize: t.fontSizeLG, fontWeight: '700' as const };
  const body = { color: c.textSecondary, fontSize: t.fontSizeMD, lineHeight: t.fontSizeMD * 1.5 };
  const caption = { color: c.textSecondary, fontSize: t.fontSizeSM, lineHeight: t.fontSizeSM * 1.5 };
  const link = (label: string, onPress: () => void, disabled = false) => <QuietButton label={label} onPress={onPress} disabled={disabled} />;
  if (isViewingAsAdmin) return <View style={card}><Text style={title}>Attendance is personal</Text><Text style={body}>View As can display history. Punches and phone registration require the account holder’s approved phone.</Text></View>;
  if (!state.eligible) return <View style={card}><Text style={body}>This portal cannot access employee self-attendance.</Text></View>;

  const status = state.status;
  const phoneInUse = status?.blocking_reasons?.includes('DEVICE_OWNED_BY_ANOTHER_STAFF');
  const configured = typeof status?.campus === 'object' && status.campus.configured;
  const locationState = status && !configured ? 'unconfigured' : state.locationState;
  const [locationTitle, locationDetail] = LOCATION_COPY[locationState];
  const locationColor = locationState === 'outside' ? c.danger : c.primary;
  const action = state.pendingAction || (status?.can_check_in ? 'check_in' : status?.can_check_out || status?.check_in_at ? 'check_out' : 'check_in');
  const canPunch = Boolean(status && (state.pendingAction || (!status.is_finalized && !status.check_out_at &&
    (status.can_check_in || status.can_check_out) && status.device_registration_status === 'approved' && configured && status.enforcement_mode !== 'disabled')));
  const blockedLocation = ['permission_blocked', 'services_disabled', 'outside', 'poor_accuracy', 'boundary_uncertain', 'unconfigured'].includes(locationState);
  const disabled = !canPunch || phoneInUse || (!state.pendingAction && blockedLocation) || Platform.OS === 'web';
  const blockedLabel = !status ? 'Attendance unavailable'
    : status.check_out_at ? 'Attendance complete'
    : status.is_finalized ? 'Attendance finalized'
    : phoneInUse ? 'Use your own phone'
    : status.enforcement_mode === 'disabled' ? 'Mobile attendance is off'
    : !configured ? 'Campus setup required'
    : status.device_registration_status === 'pending' ? 'Phone approval pending'
    : status.device_registration_status !== 'approved' ? 'Set up this phone first'
    : Platform.OS === 'web' ? 'Mobile app required'
    : blockedLocation ? locationTitle
    : status.blocking_reasons?.includes('OUTSIDE_ATTENDANCE_WINDOW') ? 'Outside attendance hours'
    : 'Attendance unavailable';
  const label = state.working ? state.progress || 'Verifying attendance…' : state.pendingAction ? 'Retry confirmation' : disabled ? blockedLabel : action === 'check_in' ? 'Check in' : 'Check out';
  const helper = Platform.OS === 'web' ? 'Check in and out in your approved mobile app.'
    : phoneInUse ? 'This phone is registered for another staff member’s attendance. You can still view your records and request an exception.'
    : state.pendingAction ? 'Confirm your saved request. A new punch will not be created.'
    : disabled ? status?.check_out_at ? 'Both attendance times are recorded for today.'
      : status?.is_finalized ? 'Contact your administrator if this record needs a correction.'
      : status?.enforcement_mode === 'disabled' ? 'Your school administrator must enable mobile attendance.'
      : !configured ? 'Your school administrator must set the campus location.'
      : 'Resolve the requirement above to continue.'
    : 'Swipe right, then verify with your biometrics.';
  const primary = <View style={{ gap: s.sm, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
    {Boolean(state.error || state.success) && status && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: s.sm, paddingBottom: s.xs, alignItems: 'flex-start' }}>
      <Ionicons name={state.error ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={18} color={state.error ? c.alertTextDanger : c.primary} />
      <Text style={[caption, { color: state.error ? c.alertTextDanger : c.textPrimary, flex: 1 }]}>{state.error || state.success}</Text>
    </View>}
    <AttendanceActionButton interaction={state.pendingAction ? 'press' : 'swipe'} label={label} loading={state.working} disabled={disabled} onPress={() => state.act(action)} />
    <Text style={[caption, { textAlign: 'center' }]}>{helper}</Text>
  </View>;
  const dailyLabel = status?.is_finalized ? 'Attendance finalized' : status?.check_out_at ? 'Day completed' : status?.check_in_at ? 'You’re checked in'
    : status?.daily_status && status.daily_status !== 'not_marked' ? statusName(status.daily_status) : 'Ready for your day';
  const content = <View style={{ gap: s.lg }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: s.md }}>
      {!embedded && <QuietButton label="Back" icon="chevron-back" iconOnly onPress={() => router.canGoBack() ? router.back() : router.replace('/welcome')} />}
      <View style={{ flex: 1, gap: s.xs }}>
        <Text style={[title, { fontSize: t.fontSizeXXL, letterSpacing: -0.5 }]}>My Attendance</Text>
        <SchoolClock zone={zone} serverTime={status?.server_time} />
      </View>
      <QuietButton label="Refresh attendance" icon="refresh-outline" iconOnly disabled={state.working || refreshing} onPress={() => { void refreshAll(); }} />
    </View>
    {state.loading && !status ? <View accessibilityLabel="Loading attendance" style={card}>
      {[1, 0.65, 0.4].map((width, i) => <View key={i} style={{ height: i ? 16 : 32, width: `${width * 100}%`, borderRadius: shape.borderRadiusSM, backgroundColor: c.borderLight }} />)}
    </View> : state.errorCode === 'STAFF_PROFILE_REQUIRED' ? <View style={card}>
      <Ionicons name="person-add-outline" size={24} color={c.primary} /><Text style={title}>Complete your staff profile</Text>
      <Text style={body}>Ask your school administrator to link this account to a staff profile before registering your phone.</Text>
      {user?.role.code === 'admin' && link('Complete existing staff profiles', () => router.push('/admin/attendance-profiles' as import('expo-router').Href))}
    </View> : status && <>
      <View style={card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s.sm }}>
          <Text style={[caption, { fontWeight: '600' }]}>TODAY’S RECORD</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s.xs }}>
            <Ionicons name={status.is_verified ? 'shield-checkmark-outline' : 'time-outline'} size={14} color={c.primary} />
            <Text style={[caption, { color: c.textPrimary }]}>{status.is_verified ? 'Verified' : 'Daily status'}</Text>
          </View>
        </View>
        <View style={{ gap: s.xs }}>
          <Text accessibilityLiveRegion="polite" style={[title, { fontSize: t.fontSizeXXL, letterSpacing: -0.5 }]}>{dailyLabel}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s.xs }}>
            <Ionicons name="location-outline" size={14} color={c.textSecondary} />
            <Text style={[caption, { flex: 1 }]}>{configured ? typeof status.campus === 'string' ? status.campus : status.campus.name || 'School campus' : 'Campus not configured'}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s.sm }}>
          {(['check_in', 'check_out'] as const).map(kind => {
            const isIn = kind === 'check_in';
            const time = isIn ? status.check_in_at : status.check_out_at;
            const windows = status.attendance_windows;
            return <View key={kind} style={{ flex: 1, minWidth: 112, padding: s.md, gap: s.sm, backgroundColor: c.background, borderRadius: shape.borderRadiusLG }}>
              <View style={{ flexDirection: 'row', gap: s.xs, alignItems: 'center' }}>
                <Ionicons name={isIn ? 'log-in-outline' : 'log-out-outline'} size={16} color={c.primary} />
                <Text style={caption}>{isIn ? 'Check in' : 'Check out'}</Text>
              </View>
              <Text style={{ ...title, fontSize: t.fontSizeXL, fontVariant: ['tabular-nums'] }}>{formatTime(time, zone)}</Text>
              <Text style={caption}>{time ? 'Recorded' : 'Not recorded'}</Text>
              {windows && <Text style={[caption, { fontSize: t.fontSizeXS }]}>{(isIn ? windows.check_in_start : windows.check_out_start).slice(0, 5)}–{(isIn ? windows.check_in_end : windows.check_out_end).slice(0, 5)}</Text>}
            </View>;
          })}
        </View>
        {status.attendance_windows && <Text style={[caption, { fontSize: t.fontSizeXS }]}>Attendance hours · {zone}</Text>}
        {status.is_finalized && <Text style={caption}>This record is finalized. Contact administration for a correction.</Text>}
        {status.enforcement_mode === 'disabled' && <View style={{ flexDirection: 'row', gap: s.sm, alignItems: 'flex-start', paddingTop: s.md, borderTopWidth: 1, borderTopColor: c.borderLight }}>
          <Ionicons name="information-circle-outline" size={18} color={c.textSecondary} />
          <Text style={[caption, { flex: 1 }]}>Mobile attendance is disabled by your school.</Text>
        </View>}
        {status.blocking_reasons?.includes('OUTSIDE_ATTENDANCE_WINDOW') && <Text style={caption}>Check in or out during your school’s attendance hours.</Text>}
      </View>
      {!phoneInUse && <View style={card}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: s.md }}>
          <View style={{ width: 40, height: 40, borderRadius: shape.borderRadiusMD, backgroundColor: c.borderLight, alignItems: 'center', justifyContent: 'center' }}>
            {locationState === 'acquiring' ? <ActivityIndicator color={c.primary} /> : <Ionicons name={locationState === 'inside' ? 'location' : 'location-outline'} size={22} color={locationColor} />}
          </View>
          <View style={{ flex: 1, gap: s.xs }}>
            <Text accessibilityLiveRegion="polite" style={title}>{locationTitle}</Text>
            <Text style={caption}>{locationDetail}</Text>
          </View>
        </View>
        {state.fix && <Text style={caption}>Accuracy {Number.isFinite(state.fix.accuracy) ? `±${Math.round(state.fix.accuracy)} m` : 'unavailable'}{state.distance != null ? ` · ${Math.round(state.distance)} m from campus centre` : ''}</Text>}
        {Platform.OS !== 'web' && configured && (locationState === 'permission_blocked' ? link('Open app settings', () => { void Linking.openSettings(); })
          : locationState === 'services_disabled' ? link('Open location settings', () => { void (Platform.OS === 'android' ? Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS') : Linking.openSettings()); })
          : link(locationState === 'permission_required' || locationState === 'permission_denied' ? 'Allow location & check' : 'Refresh location', () => { void state.locate(); }, state.working || locationState === 'acquiring'))}
      </View>}
      {!phoneInUse && status.device_registration_status !== 'approved' && <View style={card}>
        <View style={{ flexDirection: 'row', gap: s.md, alignItems: 'flex-start' }}>
          <View style={{ width: 40, height: 40, borderRadius: shape.borderRadiusMD, backgroundColor: c.borderLight, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="finger-print-outline" size={22} color={c.primary} /></View>
          <View style={{ flex: 1, gap: s.xs }}>
            <Text style={title}>{status.device_registration_status === 'pending' ? 'Phone approval pending' : 'Set up this phone'}</Text>
            <Text style={caption}>{status.device_registration_status === 'pending' ? 'Your administrator needs to approve this phone before your first punch.' : 'Register this phone for biometric attendance, then ask your administrator to approve it.'}</Text>
          </View>
        </View>
        {status.device_registration_status !== 'pending' && Platform.OS !== 'web' && link('Register this phone', () => Alert.alert('Register this phone?', 'An administrator must approve this phone. An approved replacement will deactivate your previous phone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Register', onPress: () => { void state.act('register'); } }]), state.working)}
      </View>}
      {status.exception_status && <Text style={caption}>Attendance exception: {statusName(status.exception_status)}</Text>}
      {Platform.OS !== 'web' && link(showException ? 'Close exception request' : 'Need an attendance exception?', () => setShowException(!showException), state.working)}
      {showException && <View style={card}><Text style={title}>Request an exception</Text>
        <TextInput accessibilityLabel="Attendance exception reason" value={reason} onChangeText={setReason} multiline maxLength={1000} placeholder="Describe the location or device issue" placeholderTextColor={c.textMuted} style={[body, { minHeight: 88, padding: s.md, borderWidth: 1, borderColor: c.border, borderRadius: shape.borderRadiusMD }]} />
        {link('Send to administration', () => { void state.act('exception', reason); }, state.working || !reason.trim())}
      </View>}
    </>}
    {!status && Boolean(state.error) && <View accessibilityLiveRegion="polite" style={[card, { borderColor: c.alertBorderDanger }]}><Text style={body}>{state.error}</Text>{link('Retry', () => { void state.refresh(); })}</View>}
    {embedded && primary}
    {!embedded && <View style={{ gap: s.sm, paddingTop: s.sm }}>
      <View style={{ flexDirection: 'row', gap: s.sm, alignItems: 'center' }}><Ionicons name="calendar-outline" size={18} color={c.primary} /><Text style={title}>Previous activity</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s.xs }}>
        <QuietButton label="Previous month" icon="chevron-back" iconOnly onPress={() => setMonthOffset(value => value - 1)} />
        <Text style={[body, { color: c.textPrimary, fontWeight: '600', flexShrink: 1, textAlign: 'center' }]}>{month.toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</Text>
        <QuietButton label="Next month" icon="chevron-forward" iconOnly onPress={() => setMonthOffset(value => value + 1)} disabled={monthOffset >= 0} />
      </View>
      {historyLoading && <ActivityIndicator accessibilityLabel="Loading attendance history" color={c.primary} />}
      {Boolean(historyError) && <><Text style={body}>{historyError}</Text>{link('Retry history', () => { void loadHistory(); })}</>}
    </View>}
  </View>;
  if (embedded) return content;
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList data={history} keyExtractor={rowKey} ListHeaderComponent={content} renderItem={renderHistory}
      initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
      contentContainerStyle={{ padding: s.lg, paddingBottom: s.xl, gap: s.md, maxWidth: 680, width: '100%', alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void refreshAll(); }} tintColor={c.primary} />}
      ListEmptyComponent={!historyLoading && !historyError && !state.loading ? <View style={{ padding: s.lg, alignItems: 'center', gap: s.sm }}>
        <Ionicons name="calendar-clear-outline" size={24} color={c.textSecondary} /><Text style={caption}>No attendance recorded this month.</Text>
      </View> : null}
    />
    <View style={{ paddingHorizontal: s.lg, paddingTop: s.md, paddingBottom: s.md, borderTopWidth: 1, borderTopColor: c.borderLight, backgroundColor: c.surface }}>{primary}</View>
  </View>;
}
