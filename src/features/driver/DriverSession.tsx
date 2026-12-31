import { isLocal, regionalField } from '../../config/language';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { useTransportPolling } from '../../hooks/useTransportPolling';
import { useDriverLocationPermission } from '../../hooks/useDriverLocationPermission';
import { api } from '../../services/apiClient';
import { BusAttendanceService } from '../../services/busAttendanceService';
import { persistentQueryCache } from '../../services/persistentQueryCache';
import {
  startDriverLocationUpdates,
  stopDriverLocationUpdates,
  setDriverNextStopTarget,
} from '../../services/driverLocationTask';
import { alertCompat } from '../../utils/crossPlatformAlert';
import * as Haptics from '../../utils/haptics';
import { type Assignments, type Leg, type Selection, type Trip, reconcileSelection, selectBus } from './selection';

export type Stop = {
  stop_id: string;
  stop_name: string;
  status: 'pending' | 'arrived' | 'completed' | 'skipped';
  assigned_students: number;
  latitude?: number | null;
  longitude?: number | null;
};
type PreviewStop = { id: string; name: string; student_count?: number };
type Calibration = { is_calibrated: boolean; clean_trip_count: number; required_clean_trip_count: number };
type TripStatus = { trip: Trip; stops: Stop[]; calibration?: Calibration };
type Details = { key: string; stops: Stop[]; calibration?: Calibration; previewedAt?: number };
type Action = 'start' | 'arrive' | 'complete' | 'skip' | 'end';
const quiet = { silent: true } as const;
const emptyStops: Stop[] = [];
const isLive = (trip: Trip) => ['in_progress', 'active'].includes(trip.status);

async function recentFix() {
  if (Platform.OS === 'web') return;
  const fix = await Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 50 }).catch(() => null);
  if (!fix || Date.now() - fix.timestamp > 30000) return;
  return {
    latitude: fix.coords.latitude,
    longitude: fix.coords.longitude,
    accuracy: fix.coords.accuracy,
    is_mocked: fix.mocked === true,
    recorded_at: new Date(fix.timestamp).toISOString(),
  };
}

function useSession(userId: string, contextId: string) {
  const { t, i18n } = useTranslation();
  const { requestPermissions, disclosureModal } = useDriverLocationPermission();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState(false);
  const [previewError, setPreviewError] = useState<string>();
  const [confirmed, setConfirmed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [busy, setBusy] = useState<Action | null>(null);
  const [sending, setSending] = useState(false);
  const [attendance, setAttendance] = useState<boolean | null>();
  const mounted = useRef(true);
  const generation = useRef(0);
  const writing = useRef(false);
  const sosPending = useRef(false);
  const startRequest = useRef<{ key: string; id: string } | null>(null);
  const { bus, route, leg, trip } = selection ?? {};
  const routeId = route?.id;
  const liveId = trip?.id;
  const liveBusId = trip?.bus_id;
  const routeName = (isLocal(i18n.language) && regionalField(route?.name_te)?.trim()) || route?.name;
  const key = trip?.id ?? (route ? [bus?.id, route.id, leg].join(':') : '');
  const loaded = details?.key === key ? details : undefined;
  const stops = loaded?.stops ?? emptyStops;
  const current = stops.find((s) => s.status === 'arrived' || s.status === 'pending');
  const latest = useRef({ key, current, selection });
  latest.current = { key, current, selection };

  useEffect(() => {
    mounted.current = true;
    // Cached assignments are read-only. A disk snapshot cannot start GPS or
    // authorize an operation, even if it describes a previously active trip.
    void persistentQueryCache.read<Assignments>(userId, 'driver-my-bus', contextId).then((hit) => {
      if (hit && mounted.current)
        setSelection(
          (prev) =>
            prev ??
            reconcileSelection(null, {
              buses: hit.data.buses,
              bus: hit.data.bus,
              routes: hit.data.routes,
            }),
        );
    });
    return () => {
      mounted.current = false;
    };
  }, [contextId, userId]);

  const checkAttendance = useCallback(async () => {
    const settings = await BusAttendanceService.isEnabled().catch(() => null);
    if (mounted.current) setAttendance(settings?.enabled ?? null);
  }, []);
  useEffect(() => {
    if (userId) void checkAttendance();
  }, [userId, checkAttendance]);

  const finish = (id: string) => {
    setSelection((prev) => (prev?.trip?.id === id ? { ...prev, trip: undefined } : prev));
    setDetails(undefined);
    if (Platform.OS !== 'web') void stopDriverLocationUpdates(id).catch(() => {});
  };

  const applyStatus = (status: TripStatus) => {
    if (!isLive(status.trip)) {
      finish(status.trip.id);
      return;
    }
    setSelection(
      (prev) =>
        prev && reconcileSelection(prev, { buses: prev.buses, routes: prev.routes, activeTrip: status.trip }),
    );
    setDetails({ key: status.trip.id, stops: status.stops, calibration: status.calibration });
  };

  // Exactly one poller serves every tab. Mutations invalidate older reads.
  // A bus tap does not invalidate assignment metadata: reconcile against the
  // selection at response time, never the selection captured by the request.
  const sync = async (manual = false) => {
    if (writing.current || !userId || !mounted.current) return;
    if (attendance === null || manual) void checkAttendance();
    const version = ++generation.current;
    const valid = () => version === generation.current && mounted.current;
    try {
      if (trip) {
        const status = await api.get<TripStatus>(`/transport/trips/${trip.id}/status`, undefined, quiet);
        if (!valid()) return;
        applyStatus(status);
        if (isLive(status.trip)) {
          setError(false);
          return;
        }
      }
      const data = await api.get<Assignments>('/transport/driver/my-bus', undefined, quiet);
      if (!valid()) return;
      const fresh = reconcileSelection(latest.current.selection, data);
      const live = fresh.trip;
      if (live) {
        const status = await api.get<TripStatus>(`/transport/trips/${live.id}/status`, undefined, quiet);
        if (!valid()) return;
        setSelection(fresh);
        applyStatus(status);
      } else {
        setSelection((previous) => reconcileSelection(previous, data));
        // Keep the preview fresh without flashing a loader on each poll.
        const outdated = loaded?.previewedAt && Date.now() - loaded.previewedAt >= 60000;
        if (manual || previewError || outdated || (loaded && !loaded.stops.length))
          setPreviewVersion((v) => v + 1);
      }
      persistentQueryCache.write(
        userId,
        'driver-my-bus',
        { buses: data.buses, bus: data.bus, routes: data.routes },
        Date.now(),
        contextId,
      );
      setConfirmed(true);
      setError(false);
    } catch {
      if (valid()) setError(true);
    }
  };
  useTransportPolling(() => sync(), 10000, userId);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await sync(true);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (liveId || !routeId || !confirmed) return;
    let cancelled = false;
    const base = `/transport/driver/route/${routeId}`;
    const query = `?trip_direction=${leg}`;
    // A slow response for a previous bus or direction must never fill the new list.
    void api
      .get<PreviewStop[]>(base + '/stops' + query, undefined, quiet)
      .then((rows) => {
        if (cancelled) return;
        setPreviewError(undefined);
        setDetails({
          key,
          previewedAt: Date.now(),
          stops: rows.map((row) => ({
            stop_id: row.id,
            stop_name: row.name,
            status: 'pending',
            assigned_students: Number(row.student_count) || 0,
          })),
        });
        void api
          .get<Calibration>(base + '/calibration' + query, undefined, quiet)
          .then((calibration) => {
            if (!cancelled) setDetails((prev) => (prev?.key === key ? { ...prev, calibration } : prev));
          })
          .catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setPreviewError(key);
      });
    return () => {
      cancelled = true;
    };
  }, [key, routeId, leg, confirmed, liveId, previewVersion]);

  useEffect(() => {
    if (!liveBusId || !liveId || Platform.OS === 'web') return;
    void startDriverLocationUpdates(liveBusId, liveId).catch(() => {});
  }, [liveBusId, liveId]);
  useEffect(() => {
    void setDriverNextStopTarget(
      liveId && current?.latitude != null && current.longitude != null
        ? { latitude: Number(current.latitude), longitude: Number(current.longitude) }
        : null,
    );
  }, [liveId, current?.latitude, current?.longitude]);

  const choose = (busId: string, routeId?: string, nextLeg?: Leg) => {
    if (writing.current || trip || !selection) return;
    const next = selectBus(selection.buses, selection.routes, busId, routeId, nextLeg);
    if (!next.bus || (next.bus.id === bus?.id && next.route?.id === route?.id && next.leg === leg)) return;
    void Haptics.selectionAsync().catch(() => {});
    setSelection(next);
    setDetails(undefined);
    setPreviewError(undefined);
  };

  const perform = async (action: Action) => {
    if (!mounted.current || writing.current || !confirmed || latest.current.key !== key) return;
    if (action !== 'start' && !trip) return;
    if (
      action !== 'end' &&
      action !== 'start' &&
      (!current ||
        latest.current.current?.stop_id !== current.stop_id ||
        latest.current.current?.status !== current.status)
    )
      return;
    writing.current = true;
    generation.current++;
    setBusy(action);
    void Haptics.impactAsync().catch(() => {});
    try {
      if (action === 'start') {
        if (!bus || !route || trip || !stops.length || error || previewError === key) return;
        if (Platform.OS !== 'web') await requestPermissions({ requestBackground: true }).catch(() => false);
        if (!mounted.current) return;
        if (startRequest.current?.key !== key) startRequest.current = { key, id: Crypto.randomUUID() };
        const result = await api.post<TripStatus>('/transport/trips/start', {
          request_id: startRequest.current.id,
          bus_id: bus.id,
          route_id: route.id,
          trip_direction: leg,
        });
        startRequest.current = null;
        if (mounted.current) applyStatus(result);
      } else if (trip && action === 'end') {
        await api.post(`/transport/trips/${trip.id}/end`);
        finish(trip.id);
      } else if (trip && current) {
        const body = action === 'arrive' ? { ...(await recentFix()), source: 'manual' } : {};
        if (!mounted.current) return;
        const result = await api.post<{ stop: Pick<Stop, 'status'> }>(
          `/transport/trips/${trip.id}/stops/${current.stop_id}/${action}`,
          body,
        );
        setDetails((prev) =>
          !prev || prev.key !== key
            ? prev
            : {
                ...prev,
                stops: prev.stops.map((s) =>
                  s.stop_id === current.stop_id ? { ...s, status: result.stop.status } : s,
                ),
              },
        );
      }
      setError(false);
    } catch {
      const message =
        action === 'start'
          ? 'failed_to_start_trip'
          : action === 'end'
            ? 'failed_to_end_trip'
            : 'could_not_mark_stop';
      if (mounted.current) alertCompat(t('driver_ui.error'), t(`driver_ui.${message}`));
    } finally {
      writing.current = false;
      setBusy(null);
    }
  };

  const act = (action: Action) => {
    if (action !== 'skip' && action !== 'end') return void perform(action);
    const label = action === 'skip' ? t('driver_ui.skip_stop') : t('driver_ui.end_trip');
    alertCompat(
      label,
      action === 'skip'
        ? t('driver_ui.confirm_skip', { stop: current?.stop_name })
        : t('driver_ui.end_trip_question'),
      [
        { text: t('driver_ui.cancel'), style: 'cancel' },
        { text: label, style: 'destructive', onPress: () => void perform(action) },
      ],
    );
  };

  const sendSos = async () => {
    if (!trip || sosPending.current || !mounted.current || latest.current.key !== trip.id) return;
    sosPending.current = true;
    setSending(true);
    try {
      const fix = await recentFix();
      await api.post('/transport/sos', {
        bus_id: trip.bus_id,
        trip_id: trip.id,
        reason: 'DRIVER_EMERGENCY_SOS',
        lat: fix?.latitude ?? null,
        lng: fix?.longitude ?? null,
      });
      alertCompat(t('driver_ui.sos_received'), t('driver_ui.sos_help'));
    } catch {
      alertCompat(t('driver_ui.sos_failed'), t('driver_ui.sos_help'));
    } finally {
      setSending(false);
      sosPending.current = false;
    }
  };
  const sos = () =>
    alertCompat(t('driver_ui.sos_confirm'), t('driver_ui.sos_help'), [
      { text: t('driver_ui.cancel'), style: 'cancel' },
      { text: t('driver_ui.send_sos'), style: 'destructive', onPress: () => void sendSos() },
    ]);

  return {
    selection,
    bus,
    route,
    routeName,
    leg,
    trip,
    stops,
    current,
    choose,
    act,
    sos,
    sending,
    busy,
    refresh,
    refreshing,
    error,
    confirmed,
    calibration: loaded?.calibration,
    loadingStops: !!route && !loaded && previewError !== key && !error,
    stopError: previewError === key,
    attendance,
    disclosureModal,
  };
}

type Session = ReturnType<typeof useSession>;
const Context = createContext<Session | null>(null);

function SessionProvider({
  children,
  userId,
  contextId,
}: React.PropsWithChildren<{ userId: string; contextId: string }>) {
  const session = useSession(userId, contextId);
  return (
    <Context.Provider value={session}>
      {children}
      {session.disclosureModal}
    </Context.Provider>
  );
}

export function DriverSession({ children }: React.PropsWithChildren) {
  const { user } = useAuth();
  const contextId = user?.portalContexts?.activeContextId ?? '';
  return (
    <SessionProvider
      key={`${user?.schoolId}:${user?.userId}:${contextId}`}
      userId={user?.userId ?? ''}
      contextId={contextId}
    >
      {children}
    </SessionProvider>
  );
}

export function useDriver() {
  const session = useContext(Context);
  if (!session) throw new Error('Driver screens require DriverSession');
  return session;
}
