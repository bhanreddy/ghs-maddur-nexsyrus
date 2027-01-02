import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { useSelfAttendance } from '../../hooks/useSelfAttendance';
import { api } from '../../services/apiClient';
import AttendanceActionButton from './AttendanceActionButton';
import GeofenceRadar from './GeofenceRadar';
import {
  getGlassPalette,
  GlassIconButton,
  GlassPillButton,
  GlassSkeletonBar,
  GlassStatusPill,
  LiquidGlassBackdrop,
  LiquidGlassCard,
  LiquidGlassDock,
  useGlassShimmer,
  type GlassPalette,
} from './LiquidGlassPrimitives';
import type { AttendanceLocationState } from '../../services/attendanceLocation';
import { formatAttendanceTime, IST, todayInIST } from '../../utils/staffAttendanceTime';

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

interface HistoryRow {
  id: string;
  attendance_date: string;
  status: string;
  check_in_time?: string;
  check_out_time?: string;
  is_verified?: boolean;
}

const rowKey = (row: HistoryRow) => row.id;
const statusName = (value: string) => value.replaceAll('_', ' ').replace(/^./, char => char.toUpperCase());

function statusTone(status: string): 'emerald' | 'amber' | 'coral' | 'primary' | 'neutral' {
  const s = status.toLowerCase();
  if (s === 'present' || s === 'verified') return 'emerald';
  if (s.includes('late') || s.includes('half') || s.includes('pending')) return 'amber';
  if (s.includes('absent') || s.includes('reject') || s.includes('missed')) return 'coral';
  if (s.includes('leave') || s.includes('holiday') || s.includes('duty')) return 'primary';
  return 'neutral';
}

function locationTone(state: AttendanceLocationState): 'emerald' | 'amber' | 'coral' | 'primary' | 'cyan' {
  if (state === 'inside') return 'emerald';
  if (state === 'outside') return 'coral';
  if (state === 'boundary_uncertain' || state === 'poor_accuracy' || state === 'services_disabled' || state === 'permission_blocked') return 'amber';
  if (state === 'acquiring') return 'cyan';
  return 'primary';
}

function SchoolClockPill({ zone, serverTime, palette }: { zone: string; serverTime?: string; palette: GlassPalette }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const parsed = serverTime ? new Date(serverTime).getTime() : Date.now();
    const offset = Number.isFinite(parsed) ? parsed - Date.now() : 0;
    setNow(new Date(Date.now() + offset));
    const timer = setInterval(() => setNow(new Date(Date.now() + offset)), 30_000);
    return () => clearInterval(timer);
  }, [serverTime]);

  return (
    <View style={[styles.clockPill, { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder }]}>
      <View style={[styles.clockDot, { backgroundColor: palette.emerald }]} />
      <Text style={[styles.clockText, { color: palette.body }]} numberOfLines={1}>
        {now.toLocaleString('en-IN', {
          timeZone: zone,
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })}
      </Text>
    </View>
  );
}

const HistoryItem = memo(function HistoryItem({
  item,
  zone,
  palette,
}: {
  item: HistoryRow;
  zone: string;
  palette: GlassPalette;
}) {
  const dateObj = new Date(`${item.attendance_date.slice(0, 10)}T12:00:00Z`);
  const dayNum = dateObj.toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit' });
  const weekdayShort = dateObj.toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short' });
  const dateLabel = dateObj.toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
  const tone = statusTone(item.status);
  const inTime = formatAttendanceTime(item.check_in_time, zone) || '—';
  const outTime = formatAttendanceTime(item.check_out_time, zone) || '—';

  return (
    <LiquidGlassCard palette={palette} subtle radius={18} padded={false} style={styles.historyCard}>
      <View style={styles.historyRow}>
        <View
          style={[
            styles.dateTile,
            {
              backgroundColor: palette.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)',
              borderColor: palette.cardBorder,
            },
          ]}
        >
          <Text style={[styles.dateTileDay, { color: palette.ink }]}>{dayNum}</Text>
          <Text style={[styles.dateTileWeekday, { color: palette.muted }]}>{weekdayShort}</Text>
        </View>

        <View style={styles.historyCopy}>
          <View style={styles.historyTopRow}>
            <Text style={[styles.historyDate, { color: palette.ink }]} numberOfLines={1}>
              {dateLabel}
            </Text>
            <GlassStatusPill
              label={statusName(item.status)}
              tone={tone}
              dot
              palette={palette}
            />
          </View>
          <View style={styles.historyMetaRow}>
            <Ionicons name="time-outline" size={13} color={palette.muted} />
            <Text style={[styles.historyTimes, { color: palette.muted }]}>
              {`In ${inTime}  ·  Out ${outTime}`}
            </Text>
            {item.is_verified && (
              <Ionicons name="shield-checkmark" size={13} color={palette.emerald} style={{ marginLeft: 'auto' }} />
            )}
          </View>
        </View>
      </View>
    </LiquidGlassCard>
  );
});

function HistorySkeleton({ palette }: { palette: GlassPalette }) {
  const shimmer = useGlassShimmer();
  return (
    <View accessibilityLabel="Loading attendance history" style={{ gap: 10 }}>
      {[0, 1, 2].map(idx => (
        <LiquidGlassCard key={idx} palette={palette} subtle radius={18} padded={false}>
          <View style={styles.historyRow}>
            <GlassSkeletonBar shimmer={shimmer} width={48} height={48} radius={14} palette={palette} />
            <View style={{ flex: 1, gap: 8 }}>
              <GlassSkeletonBar shimmer={shimmer} width="58%" height={15} radius={8} palette={palette} />
              <GlassSkeletonBar shimmer={shimmer} width="76%" height={13} radius={7} palette={palette} />
            </View>
          </View>
        </LiquidGlassCard>
      ))}
    </View>
  );
}

function HeroSkeleton({ palette }: { palette: GlassPalette }) {
  const shimmer = useGlassShimmer();
  return (
    <View accessibilityLabel="Loading attendance" style={{ gap: 14 }}>
      <LiquidGlassCard palette={palette} strong radius={26} style={{ gap: 16 }}>
        <View style={styles.betweenRow}>
          <GlassSkeletonBar shimmer={shimmer} width="36%" height={18} radius={9} palette={palette} />
          <GlassSkeletonBar shimmer={shimmer} width={86} height={24} radius={999} palette={palette} />
        </View>
        <GlassSkeletonBar shimmer={shimmer} width="68%" height={30} radius={12} palette={palette} />
        <View style={styles.twinRow}>
          <View style={{ flex: 1 }}><GlassSkeletonBar shimmer={shimmer} width="100%" height={84} radius={18} palette={palette} /></View>
          <View style={{ flex: 1 }}><GlassSkeletonBar shimmer={shimmer} width="100%" height={84} radius={18} palette={palette} /></View>
        </View>
      </LiquidGlassCard>
      <LiquidGlassCard palette={palette} radius={24} style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <GlassSkeletonBar shimmer={shimmer} width={96} height={96} radius={48} palette={palette} />
          <View style={{ flex: 1, gap: 10 }}>
            <GlassSkeletonBar shimmer={shimmer} width="72%" height={18} radius={9} palette={palette} />
            <GlassSkeletonBar shimmer={shimmer} width="95%" height={14} radius={7} palette={palette} />
            <GlassSkeletonBar shimmer={shimmer} width="54%" height={28} radius={999} palette={palette} />
          </View>
        </View>
      </LiquidGlassCard>
    </View>
  );
}

export default function AttendancePanel({
  embedded = false,
  isViewingAsAdmin = false,
  onAttendanceSuccess,
}: {
  embedded?: boolean;
  isViewingAsAdmin?: boolean;
  onAttendanceSuccess?: () => void;
}) {
  const { theme } = useTheme();
  const palette = useMemo(() => getGlassPalette(theme), [theme]);
  const { user } = useAuth();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const stackRadar = width < 380 || fontScale > 1.35;

  const state = useSelfAttendance(!isViewingAsAdmin, onAttendanceSuccess);
  const [reason, setReason] = useState('');
  const [showException, setShowException] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const hasAnimated = useRef(false);
  useEffect(() => {
    hasAnimated.current = true;
  }, []);

  const historyGeneration = useRef(0);
  const identity = `${user?.schoolId}:${user?.userId}:${user?.portalContexts?.activeContextId}`;
  const historyIdentity = useRef(identity);
  historyIdentity.current = identity;

  const dateParts = (state.status?.attendance_date || todayInIST()).split('-');
  const month = new Date(Date.UTC(Number(dateParts[0]), Number(dateParts[1]) - 1 + monthOffset, 1));
  const fromDate = month.toISOString().slice(0, 10);
  const toDate = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);

  const loadHistory = useCallback(async () => {
    if (embedded || isViewingAsAdmin || !state.eligible || state.errorCode === 'STAFF_PROFILE_REQUIRED') return;
    const version = ++historyGeneration.current;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const rows = await api.get<HistoryRow[]>('/attendance/staff/me', { from_date: fromDate, to_date: toDate, limit: 100 });
      if (version === historyGeneration.current && historyIdentity.current === identity) setHistory(rows);
    } catch {
      if (version === historyGeneration.current) setHistoryError('Could not load attendance history. Retry when connected.');
    } finally {
      if (version === historyGeneration.current) setHistoryLoading(false);
    }
  }, [embedded, isViewingAsAdmin, state.eligible, state.errorCode, fromDate, toDate, identity]);

  const invalidateHistory = useCallback(() => {
    historyGeneration.current++;
  }, []);

  useEffect(() => {
    setHistory([]);
    void loadHistory();
    return invalidateHistory;
  }, [loadHistory, state.status?.last_updated_at, invalidateHistory]);

  const refresh = state.refresh;
  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refresh(), loadHistory()]);
    } finally {
      setRefreshing(false);
    }
  }, [refresh, loadHistory]);

  const zone = state.status?.school_timezone || IST;
  const renderHistory = useCallback(
    ({ item }: { item: HistoryRow }) => <HistoryItem item={item} zone={zone} palette={palette} />,
    [zone, palette],
  );

  const c = theme.colors;
  const s = theme.spacing;

  if (isViewingAsAdmin) {
    return (
      <LiquidGlassCard palette={palette} strong radius={24} style={{ gap: s.sm }}>
        <GlassStatusPill label="Read only" icon="eye-outline" tone="primary" palette={palette} />
        <Text style={[styles.cardTitle, { color: palette.ink }]}>Attendance is personal</Text>
        <Text style={[styles.bodyText, { color: palette.body }]}>
          View As can display history. Punches and phone registration require the account holder’s approved phone.
        </Text>
      </LiquidGlassCard>
    );
  }

  if (!state.eligible) {
    return (
      <LiquidGlassCard palette={palette} radius={22}>
        <Text style={[styles.bodyText, { color: palette.body }]}>This portal cannot access employee self-attendance.</Text>
      </LiquidGlassCard>
    );
  }

  const status = state.status;
  const phoneInUse = status?.blocking_reasons?.includes('DEVICE_OWNED_BY_ANOTHER_STAFF');
  const campusObj = typeof status?.campus === 'object' ? status.campus : null;
  const configured = Boolean(campusObj?.configured);
  const campusName = configured
    ? typeof status?.campus === 'string'
      ? status.campus
      : campusObj?.name || 'School campus'
    : 'Campus not configured';
  const campusRadius = campusObj?.radius_meters ?? null;

  const locationState = status && !configured ? 'unconfigured' : state.locationState;
  const [locationTitle, locationDetail] = LOCATION_COPY[locationState];
  const locTone = locationTone(locationState);

  const action =
    state.pendingAction ||
    (status?.can_check_in ? 'check_in' : status?.can_check_out || status?.check_in_at ? 'check_out' : 'check_in');

  const canPunch = Boolean(
    status &&
      (state.pendingAction ||
        (!status.is_finalized &&
          !status.check_out_at &&
          (status.can_check_in || status.can_check_out) &&
          status.device_registration_status === 'approved' &&
          configured &&
          status.enforcement_mode !== 'disabled')),
  );

  const blockedLocation = [
    'permission_blocked',
    'services_disabled',
    'outside',
    'poor_accuracy',
    'boundary_uncertain',
    'unconfigured',
  ].includes(locationState);

  const disabled = !canPunch || phoneInUse || (!state.pendingAction && blockedLocation) || Platform.OS === 'web';

  const blockedLabel = !status
    ? 'Attendance unavailable'
    : status.check_out_at
      ? 'Attendance complete'
      : status.is_finalized
        ? 'Attendance finalized'
        : phoneInUse
          ? 'Use your own phone'
          : status.enforcement_mode === 'disabled'
            ? 'Mobile attendance is off'
            : !configured
              ? 'Campus setup required'
              : status.device_registration_status === 'pending'
                ? 'Phone approval pending'
                : status.device_registration_status !== 'approved'
                  ? 'Set up this phone first'
                  : Platform.OS === 'web'
                    ? 'Mobile app required'
                    : blockedLocation
                      ? locationTitle
                      : status.blocking_reasons?.includes('OUTSIDE_ATTENDANCE_WINDOW')
                        ? 'Outside attendance hours'
                        : 'Attendance unavailable';

  const label = state.working
    ? state.progress || 'Verifying attendance…'
    : state.pendingAction
      ? 'Retry confirmation'
      : disabled
        ? blockedLabel
        : action === 'check_in'
          ? 'Check in'
          : 'Check out';

  const helper =
    Platform.OS === 'web'
      ? 'Check in and out in your approved mobile app.'
      : phoneInUse
        ? 'This phone is registered for another staff member’s attendance. You can still view your records and request an exception.'
        : state.pendingAction
          ? 'Confirm your saved request. A new punch will not be created.'
          : disabled
            ? status?.check_out_at
              ? 'Both attendance times are recorded for today.'
              : status?.is_finalized
                ? 'Contact your administrator if this record needs a correction.'
                : status?.enforcement_mode === 'disabled'
                  ? 'Your school administrator must enable mobile attendance.'
                  : !configured
                    ? 'Your school administrator must set the campus location.'
                    : 'Resolve the requirement above to continue.'
            : 'Swipe right, then verify with your biometrics.';

  const dailyLabel = status?.is_finalized
    ? 'Attendance finalized'
    : status?.check_out_at
      ? 'Day completed'
      : status?.check_in_at
        ? 'You’re checked in'
        : status?.daily_status && status.daily_status !== 'not_marked'
          ? statusName(status.daily_status)
          : 'Ready for your day';

  const heroTone: 'emerald' | 'primary' | 'amber' | 'neutral' = status?.is_verified || status?.check_out_at
    ? 'emerald'
    : status?.check_in_at
      ? 'primary'
      : status?.enforcement_mode === 'disabled' || !configured
        ? 'amber'
        : 'neutral';

  const primary = (
    <View style={styles.primaryWrap}>
      {Boolean(state.error || state.success) && status && (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.feedbackPill,
            {
              backgroundColor: state.error ? palette.coralSoft : palette.emeraldSoft,
              borderColor: state.error ? palette.coralBorder : palette.emeraldBorder,
            },
          ]}
        >
          <Ionicons
            name={state.error ? 'alert-circle' : 'checkmark-circle'}
            size={16}
            color={state.error ? palette.coral : palette.emerald}
          />
          <Text
            style={[
              styles.feedbackText,
              { color: state.error ? palette.coral : palette.emerald },
            ]}
          >
            {state.error || state.success}
          </Text>
        </View>
      )}
      <AttendanceActionButton
        interaction={state.pendingAction ? 'press' : 'swipe'}
        label={label}
        loading={state.working}
        disabled={disabled}
        onPress={() => state.act(action)}
      />
      <Text style={[styles.helperText, { color: palette.muted }]}>{helper}</Text>
    </View>
  );

  const enter = (delay: number) =>
    hasAnimated.current
      ? undefined
      : FadeInDown.duration(280).delay(delay).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);

  const content = (
    <View style={styles.contentStack}>
      {/* Sleek Floating Glass Header */}
      <View style={styles.headerRow}>
        {!embedded && (
          <GlassIconButton
            label="Back"
            icon="chevron-back"
            palette={palette}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
          />
        )}
        <View style={styles.headerCenter}>
          <Text style={[styles.screenTitle, { color: palette.ink }]} numberOfLines={1}>
            My Attendance
          </Text>
          <SchoolClockPill zone={zone} serverTime={status?.server_time} palette={palette} />
        </View>
        <GlassIconButton
          label="Refresh attendance"
          icon="refresh-outline"
          palette={palette}
          disabled={state.working || refreshing}
          onPress={() => {
            void refreshAll();
          }}
        />
      </View>

      {state.loading && !status ? (
        <HeroSkeleton palette={palette} />
      ) : state.errorCode === 'STAFF_PROFILE_REQUIRED' ? (
        <LiquidGlassCard palette={palette} strong radius={24} style={{ gap: s.md }}>
          <View style={[styles.iconOrb, { backgroundColor: palette.primarySoft, borderColor: palette.primaryBorder }]}>
            <Ionicons name="person-add-outline" size={24} color={palette.primary} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={[styles.cardTitle, { color: palette.ink }]}>Complete your staff profile</Text>
            <Text style={[styles.bodyText, { color: palette.body }]}>
              Ask your school administrator to link this account to a staff profile before registering your phone.
            </Text>
          </View>
          {user?.role.code === 'admin' && (
            <GlassPillButton
              label="Complete existing staff profiles"
              icon="arrow-forward"
              palette={palette}
              onPress={() => router.push('/admin/attendance-profiles' as import('expo-router').Href)}
            />
          )}
        </LiquidGlassCard>
      ) : (
        status && (
          <>
            {/* HERO — Today's Crystal Glass Record Card */}
            <Animated.View entering={enter(0)}>
              <LiquidGlassCard palette={palette} strong radius={26} style={{ gap: 16 }}>
                <View style={styles.betweenRow}>
                  <Text style={[styles.eyebrow, { color: palette.muted }]}>TODAY’S RECORD</Text>
                  <GlassStatusPill
                    label={status.is_verified ? 'Verified' : status.check_out_at ? 'Complete' : status.check_in_at ? 'Checked in' : 'Daily status'}
                    icon={status.is_verified ? 'shield-checkmark-outline' : status.check_in_at ? 'radio-button-on-outline' : 'time-outline'}
                    tone={heroTone}
                    palette={palette}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Text accessibilityLiveRegion="polite" style={[styles.heroHeadline, { color: palette.ink }]}>
                    {dailyLabel}
                  </Text>
                  <View style={styles.campusLine}>
                    <Ionicons name={configured ? 'location' : 'location-outline'} size={14} color={configured ? palette.primary : palette.amber} />
                    <Text style={[styles.campusName, { color: palette.body }]} numberOfLines={1}>
                      {campusName}
                    </Text>
                    {campusRadius != null && configured && (
                      <View style={[styles.radiusTag, { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder }]}>
                        <Text style={[styles.radiusTagText, { color: palette.muted }]}>
                          {`${Math.round(campusRadius)} m zone`}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.twinRow}>
                  {(['check_in', 'check_out'] as const).map(kind => {
                    const isIn = kind === 'check_in';
                    const time = isIn ? status.check_in_at : status.check_out_at;
                    const windows = status.attendance_windows;
                    const recorded = Boolean(time);
                    return (
                      <View
                        key={kind}
                        style={[
                          styles.timeWell,
                          {
                            backgroundColor: palette.isDark
                              ? (recorded ? 'rgba(16,185,129,0.10)' : 'rgba(255,255,255,0.055)')
                              : (recorded ? 'rgba(236,253,245,0.78)' : 'rgba(255,255,255,0.62)'),
                            borderColor: recorded ? palette.emeraldBorder : palette.cardBorder,
                          },
                        ]}
                      >
                        <View style={styles.timeWellHeader}>
                          <Ionicons
                            name={isIn ? 'log-in-outline' : 'log-out-outline'}
                            size={15}
                            color={recorded ? palette.emerald : palette.primary}
                          />
                          <Text style={[styles.timeWellLabel, { color: palette.muted }]}>
                            {isIn ? 'Check in' : 'Check out'}
                          </Text>
                        </View>
                        <Text style={[styles.timeValue, { color: recorded ? palette.ink : palette.muted }]}>
                          {formatAttendanceTime(time, zone) || '—'}
                        </Text>
                        <View style={styles.timeMetaRow}>
                          <Text style={[styles.timeState, { color: recorded ? palette.emerald : palette.muted }]}>
                            {recorded ? 'Recorded' : 'Not recorded'}
                          </Text>
                          {windows && (
                            <Text style={[styles.windowText, { color: palette.muted }]}>
                              {`${(isIn ? windows.check_in_start : windows.check_out_start).slice(0, 5)}–${(isIn ? windows.check_in_end : windows.check_out_end).slice(0, 5)}`}
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>

                {status.is_finalized && (
                  <View style={[styles.noticeStrip, { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder }]}>
                    <Ionicons name="lock-closed-outline" size={15} color={palette.muted} />
                    <Text style={[styles.noticeText, { color: palette.body }]}>
                      This record is finalized. Contact administration for a correction.
                    </Text>
                  </View>
                )}

                {status.enforcement_mode === 'disabled' && (
                  <View style={[styles.noticeStrip, { backgroundColor: palette.amberSoft, borderColor: palette.amberBorder }]}>
                    <Ionicons name="information-circle-outline" size={16} color={palette.amber} />
                    <Text style={[styles.noticeText, { color: palette.amber }]}>
                      Mobile attendance is disabled by your school.
                    </Text>
                  </View>
                )}

                {status.blocking_reasons?.includes('OUTSIDE_ATTENDANCE_WINDOW') && (
                  <View style={[styles.noticeStrip, { backgroundColor: palette.amberSoft, borderColor: palette.amberBorder }]}>
                    <Ionicons name="time-outline" size={16} color={palette.amber} />
                    <Text style={[styles.noticeText, { color: palette.amber }]}>
                      Check in or out during your school’s attendance hours.
                    </Text>
                  </View>
                )}
              </LiquidGlassCard>
            </Animated.View>

            {/* LIVE GEOFENCE RADAR CARD */}
            {!phoneInUse && (
              <Animated.View entering={enter(60)}>
                <LiquidGlassCard palette={palette} radius={24} style={{ gap: 14 }}>
                  <View style={[styles.radarLayout, stackRadar && styles.radarLayoutStacked]}>
                    <GeofenceRadar
                      palette={palette}
                      size={stackRadar ? 116 : 104}
                      state={locationState}
                      distance={state.distance ?? null}
                      accuracy={state.fix?.accuracy ?? null}
                      radius={campusRadius}
                    />
                    <View style={[styles.radarCopy, stackRadar && { alignItems: 'center' }]}>
                      <GlassStatusPill
                        label={locationState === 'acquiring' ? 'Locating…' : locationState === 'inside' ? 'In zone' : locationState === 'outside' ? 'Outside zone' : 'Geofence'}
                        tone={locTone}
                        dot={locationState !== 'acquiring'}
                        icon={locationState === 'acquiring' ? 'locate-outline' : undefined}
                        palette={palette}
                      />
                      <Text
                        accessibilityLiveRegion="polite"
                        style={[styles.cardTitle, { color: palette.ink }, stackRadar && { textAlign: 'center' }]}
                      >
                        {locationTitle}
                      </Text>
                      <Text style={[styles.captionText, { color: palette.muted }, stackRadar && { textAlign: 'center' }]}>
                        {locationDetail}
                      </Text>
                    </View>
                  </View>

                  {state.fix && (
                    <View style={styles.metricsWrap}>
                      <View style={[styles.metricChip, { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder }]}>
                        <Ionicons name="radio-outline" size={13} color={palette.cyan} />
                        <Text style={[styles.metricLabel, { color: palette.muted }]}>Accuracy</Text>
                        <Text style={[styles.metricValue, { color: palette.ink }]}>
                          {Number.isFinite(state.fix.accuracy) ? `±${Math.round(state.fix.accuracy)} m` : 'Unavailable'}
                        </Text>
                      </View>
                      {state.distance != null && (
                        <View style={[styles.metricChip, { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder }]}>
                          <Ionicons name="navigate-outline" size={13} color={palette.primary} />
                          <Text style={[styles.metricLabel, { color: palette.muted }]}>Distance</Text>
                          <Text style={[styles.metricValue, { color: palette.ink }]}>
                            {`${Math.round(state.distance)} m`}
                          </Text>
                        </View>
                      )}
                      {campusRadius != null && configured && (
                        <View style={[styles.metricChip, { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder }]}>
                          <Ionicons name="scan-outline" size={13} color={palette.emerald} />
                          <Text style={[styles.metricLabel, { color: palette.muted }]}>Radius</Text>
                          <Text style={[styles.metricValue, { color: palette.ink }]}>
                            {`${Math.round(campusRadius)} m`}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  {Platform.OS !== 'web' && configured && (
                    <View style={styles.actionRow}>
                      {locationState === 'permission_blocked' ? (
                        <GlassPillButton
                          label="Open app settings"
                          icon="settings-outline"
                          tone="amber"
                          palette={palette}
                          onPress={() => {
                            void Linking.openSettings();
                          }}
                        />
                      ) : locationState === 'services_disabled' ? (
                        <GlassPillButton
                          label="Open location settings"
                          icon="location-outline"
                          tone="amber"
                          palette={palette}
                          onPress={() => {
                            void (Platform.OS === 'android'
                              ? Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')
                              : Linking.openSettings());
                          }}
                        />
                      ) : (
                        <GlassPillButton
                          label={locationState === 'permission_required' || locationState === 'permission_denied' ? 'Allow location & check' : 'Refresh location'}
                          icon={locationState === 'acquiring' ? undefined : 'locate-outline'}
                          palette={palette}
                          disabled={state.working || locationState === 'acquiring'}
                          onPress={() => {
                            void state.locate();
                          }}
                        />
                      )}
                      {locationState === 'acquiring' && <ActivityIndicator size="small" color={palette.cyan} />}
                    </View>
                  )}
                </LiquidGlassCard>
              </Animated.View>
            )}

            {/* PHONE REGISTRATION GLASS CARD */}
            {!phoneInUse && status.device_registration_status !== 'approved' && (
              <Animated.View entering={enter(120)}>
                <LiquidGlassCard palette={palette} radius={24} style={{ gap: 14 }}>
                  <View style={styles.deviceHeader}>
                    <View style={[styles.iconOrb, { backgroundColor: palette.primarySoft, borderColor: palette.primaryBorder }]}>
                      <Ionicons name="finger-print-outline" size={24} color={palette.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <GlassStatusPill
                        label={status.device_registration_status === 'pending' ? 'Awaiting approval' : 'Device setup'}
                        tone={status.device_registration_status === 'pending' ? 'amber' : 'primary'}
                        dot
                        palette={palette}
                      />
                      <Text style={[styles.cardTitle, { color: palette.ink }]}>
                        {status.device_registration_status === 'pending' ? 'Phone approval pending' : 'Set up this phone'}
                      </Text>
                      <Text style={[styles.captionText, { color: palette.muted }]}>
                        {status.device_registration_status === 'pending'
                          ? 'Your administrator needs to approve this phone before your first punch.'
                          : 'Register this phone for biometric attendance, then ask your administrator to approve it.'}
                      </Text>
                    </View>
                  </View>
                  {status.device_registration_status !== 'pending' && Platform.OS !== 'web' && (
                    <GlassPillButton
                      label="Register this phone"
                      icon="phone-portrait-outline"
                      palette={palette}
                      disabled={state.working}
                      onPress={() =>
                        Alert.alert(
                          'Register this phone?',
                          'An administrator must approve this phone. An approved replacement will deactivate your previous phone.',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Register',
                              onPress: () => {
                                void state.act('register');
                              },
                            },
                          ],
                        )
                      }
                    />
                  )}
                </LiquidGlassCard>
              </Animated.View>
            )}

            {/* EXCEPTION STATUS / COMPOSER */}
            {status.exception_status && (
              <View style={{ alignSelf: 'flex-start' }}>
                <GlassStatusPill
                  label={`Attendance exception: ${statusName(status.exception_status)}`}
                  icon="document-text-outline"
                  tone={statusTone(status.exception_status)}
                  palette={palette}
                />
              </View>
            )}

            {Platform.OS !== 'web' && (
              <View style={{ gap: 10 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showException ? 'Close exception request' : 'Need an attendance exception?'}
                  accessibilityState={{ disabled: state.working }}
                  disabled={state.working}
                  onPress={() => setShowException(!showException)}
                >
                  <LiquidGlassCard palette={palette} subtle radius={18} padded={false}>
                    <View style={styles.exceptionToggle}>
                      <View style={[styles.miniOrb, { backgroundColor: palette.primarySoft }]}>
                        <Ionicons name="help-buoy-outline" size={16} color={palette.primary} />
                      </View>
                      <Text style={[styles.exceptionToggleText, { color: palette.ink }]}>
                        {showException ? 'Close exception request' : 'Need an attendance exception?'}
                      </Text>
                      <Ionicons
                        name={showException ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={palette.muted}
                      />
                    </View>
                  </LiquidGlassCard>
                </Pressable>

                {showException && (
                  <LiquidGlassCard palette={palette} radius={22} style={{ gap: 12 }}>
                    <Text style={[styles.cardTitle, { color: palette.ink }]}>Request an exception</Text>
                    <TextInput
                      accessibilityLabel="Attendance exception reason"
                      value={reason}
                      onChangeText={setReason}
                      multiline
                      maxLength={1000}
                      placeholder="Describe the location or device issue"
                      placeholderTextColor={palette.muted}
                      style={[
                        styles.exceptionInput,
                        {
                          color: palette.ink,
                          borderColor: palette.cardBorderStrong,
                          backgroundColor: palette.isDark ? 'rgba(15,23,42,0.45)' : 'rgba(255,255,255,0.68)',
                        },
                      ]}
                    />
                    <View style={styles.betweenRow}>
                      <Text style={[styles.captionText, { color: palette.muted }]}>{`${reason.length}/1000`}</Text>
                      <GlassPillButton
                        label="Send to administration"
                        icon="send-outline"
                        palette={palette}
                        disabled={state.working || !reason.trim()}
                        onPress={() => {
                          void state.act('exception', reason);
                        }}
                      />
                    </View>
                  </LiquidGlassCard>
                )}
              </View>
            )}
          </>
        )
      )}

      {!status && Boolean(state.error) && (
        <LiquidGlassCard palette={palette} radius={22} style={{ gap: 12, borderColor: palette.coralBorder }}>
          <View style={styles.noticeRow}>
            <Ionicons name="alert-circle-outline" size={20} color={palette.coral} />
            <Text style={[styles.bodyText, { color: palette.ink, flex: 1 }]}>{state.error}</Text>
          </View>
          <GlassPillButton
            label="Retry"
            icon="refresh-outline"
            tone="coral"
            palette={palette}
            onPress={() => {
              void state.refresh();
            }}
          />
        </LiquidGlassCard>
      )}

      {embedded && primary}

      {!embedded && (
        <View style={styles.historyHeader}>
          <View style={styles.betweenRow}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Ionicons name="calendar-outline" size={18} color={palette.primary} />
              <Text style={[styles.sectionTitle, { color: palette.ink }]}>Previous activity</Text>
            </View>
            <Text style={[styles.captionText, { color: palette.muted }]}>
              {history.length ? `${history.length} ${history.length === 1 ? 'entry' : 'entries'}` : ''}
            </Text>
          </View>

          <LiquidGlassCard palette={palette} subtle radius={999} padded={false}>
            <View style={styles.monthSwitcher}>
              <GlassIconButton
                label="Previous month"
                icon="chevron-back"
                palette={palette}
                onPress={() => setMonthOffset(value => value - 1)}
              />
              <Text style={[styles.monthLabel, { color: palette.ink }]} numberOfLines={1}>
                {month.toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' })}
              </Text>
              <GlassIconButton
                label="Next month"
                icon="chevron-forward"
                palette={palette}
                disabled={monthOffset >= 0}
                onPress={() => setMonthOffset(value => value + 1)}
              />
            </View>
          </LiquidGlassCard>

          {historyLoading && <HistorySkeleton palette={palette} />}
          {Boolean(historyError) && (
            <LiquidGlassCard palette={palette} radius={18} style={{ gap: 10, borderColor: palette.coralBorder }}>
              <Text style={[styles.bodyText, { color: palette.body }]}>{historyError}</Text>
              <GlassPillButton
                label="Retry history"
                icon="refresh-outline"
                tone="coral"
                palette={palette}
                onPress={() => {
                  void loadHistory();
                }}
              />
            </LiquidGlassCard>
          )}
        </View>
      )}
    </View>
  );

  if (embedded) return content;

  return (
    <View style={[styles.screenRoot, { backgroundColor: palette.worldGradient[0] }]}>
      <LiquidGlassBackdrop palette={palette} />
      <FlatList
        data={history}
        keyExtractor={rowKey}
        ListHeaderComponent={content}
        renderItem={renderHistory}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        contentContainerStyle={[styles.listContent, { paddingHorizontal: s.lg, paddingTop: s.lg, paddingBottom: s.xl }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void refreshAll();
            }}
            tintColor={c.primary}
            colors={[c.primary]}
          />
        }
        ListEmptyComponent={
          !historyLoading && !historyError && !state.loading ? (
            <LiquidGlassCard palette={palette} subtle radius={20}>
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyOrb, { backgroundColor: palette.primarySoft, borderColor: palette.primaryBorder }]}>
                  <Ionicons name="calendar-clear-outline" size={24} color={palette.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>No records yet</Text>
                <Text style={[styles.captionText, { color: palette.muted, textAlign: 'center' }]}>
                  No attendance recorded this month.
                </Text>
              </View>
            </LiquidGlassCard>
          ) : null
        }
      />
      <LiquidGlassDock palette={palette} style={styles.dockInner}>
        {primary}
      </LiquidGlassDock>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1 },
  listContent: { gap: 10, maxWidth: 680, width: '100%', alignSelf: 'center' },
  contentStack: { gap: 14, paddingBottom: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerCenter: { flex: 1, gap: 6, minWidth: 0 },
  screenTitle: { fontSize: 25, fontWeight: '700', letterSpacing: -0.6 },
  clockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  clockDot: { width: 6, height: 6, borderRadius: 3 },
  clockText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.0 },
  heroHeadline: { fontSize: 26, fontWeight: '700', letterSpacing: -0.7, lineHeight: 32 },
  campusLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  campusName: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  radiusTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  radiusTagText: { fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  betweenRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  twinRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  timeWell: { flex: 1, minWidth: 128, padding: 14, borderRadius: 18, borderWidth: 1, gap: 6 },
  timeWellHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeWellLabel: { fontSize: 12, fontWeight: '600' },
  timeValue: { fontSize: 22, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  timeMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' },
  timeState: { fontSize: 12, fontWeight: '600' },
  windowText: { fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  noticeStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1 },
  noticeText: { fontSize: 12.5, fontWeight: '600', flex: 1, lineHeight: 18 },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  radarLayout: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  radarLayoutStacked: { flexDirection: 'column', alignItems: 'center' },
  radarCopy: { flex: 1, gap: 6, minWidth: 0 },
  metricsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  metricLabel: { fontSize: 11.5, fontWeight: '500' },
  metricValue: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  deviceHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconOrb: { width: 46, height: 46, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  miniOrb: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.25 },
  sectionTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.25 },
  bodyText: { fontSize: 14.5, lineHeight: 21 },
  captionText: { fontSize: 13, lineHeight: 19 },
  exceptionToggle: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  exceptionToggleText: { flex: 1, fontSize: 14, fontWeight: '600' },
  exceptionInput: {
    minHeight: 92,
    padding: 14,
    borderWidth: 1,
    borderRadius: 16,
    fontSize: 14.5,
    lineHeight: 21,
    textAlignVertical: 'top',
  },
  historyHeader: { gap: 12, paddingTop: 6 },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 4,
    gap: 8,
  },
  monthLabel: { flex: 1, fontSize: 15, fontWeight: '700', textAlign: 'center', letterSpacing: -0.2 },
  historyCard: { marginBottom: 0 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  dateTile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTileDay: { fontSize: 17, fontWeight: '700', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  dateTileWeekday: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  historyCopy: { flex: 1, gap: 5, minWidth: 0 },
  historyTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  historyDate: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  historyMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  historyTimes: { fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] },
  emptyWrap: { alignItems: 'center', paddingVertical: 20, paddingHorizontal: 16, gap: 8 },
  emptyOrb: { width: 52, height: 52, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  dockInner: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  primaryWrap: { gap: 8, width: '100%', maxWidth: 680, alignSelf: 'center' },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  feedbackText: { fontSize: 13, fontWeight: '600', flex: 1, lineHeight: 18 },
  helperText: { fontSize: 12, lineHeight: 17, textAlign: 'center', fontWeight: '500' },
});
