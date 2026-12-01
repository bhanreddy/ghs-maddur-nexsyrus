import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { getActiveContextId } from '../services/activeContextStore';
import { useFocusEffect } from 'expo-router';
import { useAuth, getAuthSessionSnapshot } from './useAuth';
import { canAccessSelfAttendance } from '../utils/selfAttendanceEligibility';
import { staffAttendanceV2Client as client, AuthoritativeTodayStatus, locationPolicyForStatus } from '../services/staffAttendanceV2Client';
import { acquireAttendanceLocation, assessAttendanceLocation, inspectAttendanceLocation, AttendanceLocationState } from '../services/attendanceLocation';
import type { AttendancePayloadLocation } from '../services/canonicalPayload';
import * as Haptics from '../utils/haptics';

export function useSelfAttendance(enabled = true, onSuccess?: () => void) {
  const { user } = useAuth();
  const eligible = enabled && canAccessSelfAttendance(user);
  const identity = `${user?.schoolId}:${user?.personId || user?.person_id}:${user?.userId}:${user?.portalContexts?.activeContextId || user?.role.code}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const alive = useRef(false);
  const generation = useRef(0);
  const busy = useRef(false);
  const acquisition = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<AuthoritativeTodayStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [success, setSuccess] = useState('');
  const [locationState, setLocationState] = useState<AttendanceLocationState>('idle');
  const [fix, setFix] = useState<AttendancePayloadLocation | null>(null);
  const [pendingAction, setPendingAction] = useState<'check_in' | 'check_out' | null>(null);
  const assertIdentity = useCallback(() => {
    const current = getAuthSessionSnapshot()?.validatedUser;
    const currentIdentity = `${current?.schoolId}:${current?.personId || current?.person_id}:${current?.userId}:${current?.portalContexts?.activeContextId || current?.role.code}`;
    if (!alive.current || identityRef.current !== identity || identity !== currentIdentity || !canAccessSelfAttendance(current)) throw new Error('Attendance stopped because the active account or portal changed.');
  }, [identity]);
  const refresh = useCallback(async () => {
    if (!eligible) { setLoading(false); return; }
    const version = ++generation.current;
    try {
      const next = await client.getTodayStatus();
      assertIdentity();
      const pending = await client.getPendingRequest(user?.personId || user?.person_id);
      assertIdentity();
      if (version !== generation.current) return;
      setStatus(next); setPendingAction(pending?.payload.action || null);
      setErrorCode(''); setError('');
      if (Platform.OS !== 'web') {
        const readiness = await inspectAttendanceLocation();
        assertIdentity();
        if (version === generation.current) setLocationState(readiness);
      }
    } catch (err: any) {
      if (alive.current && identityRef.current === identity && version === generation.current) { setError(err.message || 'Could not refresh attendance.'); setErrorCode(err.code || ''); }
    } finally { if (alive.current && identityRef.current === identity && version === generation.current) setLoading(false); }
  }, [eligible, assertIdentity, user?.personId, user?.person_id]);
  useEffect(() => {
    alive.current = true; setStatus(null); setFix(null); setPendingAction(null); setLoading(true); setWorking(false); setSuccess(''); setError(''); setErrorCode(''); setLocationState('idle');
    return () => { alive.current = false; generation.current++; acquisition.current?.abort(); };
  }, [identity]);
  useFocusEffect(useCallback(() => { void refresh(); return () => acquisition.current?.abort(); }, [refresh]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && !busy.current) void refresh();
      else if (state === 'background') { acquisition.current?.abort(); setFix(null); setLocationState('stale'); }
    });
    return () => subscription.remove();
  }, [refresh]);
  const policy = status ? locationPolicyForStatus(status) : null;
  useEffect(() => {
    if (!fix || !policy) return;
    const timer = setTimeout(() => setLocationState('stale'), Math.max(0, fix.timestamp + policy.maxAgeSeconds * 1000 - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [fix, policy?.maxAgeSeconds]);
  const assessment = fix && policy ? assessAttendanceLocation(fix, policy) : null;
  const locate = async () => {
    if (busy.current || !eligible || Platform.OS === 'web') return;
    busy.current = true; setError(''); setLocationState('acquiring');
    const controller = new AbortController(); acquisition.current = controller;
    try {
      const evidence = await acquireAttendanceLocation({ requestPermission: true, signal: controller.signal, maxAccuracyMeters: policy?.maxAccuracyMeters });
      assertIdentity(); setFix(evidence);
      setLocationState(policy ? assessAttendanceLocation(evidence, policy).state : 'unconfigured');
    } catch (err: any) { if (alive.current && identityRef.current === identity) { setLocationState(err.code || 'unavailable'); setError(err.message); } }
    finally { busy.current = false; }
  };
  const act = async (operation: 'check_in' | 'check_out' | 'register' | 'exception', reason?: string) => {
    if (busy.current || !eligible || Platform.OS === 'web') return;
    busy.current = true; setWorking(true); setError(''); setSuccess('');
    const controller = new AbortController(); acquisition.current?.abort(); acquisition.current = controller;
    try {
      assertIdentity();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const transportIdentity = { authUserId: user!.userId, contextId: await getActiveContextId() };
      assertIdentity();
      const requestOptions = { assertIdentity, transportIdentity };
      if (operation === 'register') {
        if (await client.getPendingRequest(user?.personId || user?.person_id)) throw new Error('Confirm your pending attendance before replacing this phone.');
        setProgress('Preparing your phone for approval…'); await client.registerThisDevice(undefined, requestOptions);
        assertIdentity(); setSuccess('Phone registered. An administrator must approve it before you can punch.');
      } else if (operation === 'exception') {
        if (!status || !reason?.trim()) throw new Error('Enter a reason for the attendance exception.');
        setProgress('Sending your exception request…');
        await client.submitException(status.attendance_date, status.check_in_at ? 'check_out' : 'check_in', reason.trim(), requestOptions);
        assertIdentity(); setSuccess('Exception sent to your school administrator.');
      } else {
        setLocationState(pendingAction ? locationState : 'acquiring');
        const receipt = await client.performAttendanceAction(operation, step => { if (alive.current && identityRef.current === identity) setProgress(step); }, {
          signal: controller.signal, ...requestOptions, onLocation: evidence => {
            setFix(evidence); setLocationState(policy ? assessAttendanceLocation(evidence, policy).state : 'unconfigured');
          },
        });
        assertIdentity();
        setStatus(previous => previous && (!receipt.attendanceDate || receipt.attendanceDate === previous.attendance_date) ? { ...previous, daily_status: receipt.summary.status,
          check_in_at: receipt.summary.checkInTime, check_out_at: receipt.summary.checkOutTime,
          can_check_in: false, can_check_out: false } : previous);
        setSuccess(receipt.attendanceDate && receipt.attendanceDate !== status?.attendance_date ? `Your school confirmed attendance for ${receipt.attendanceDate}.` : receipt.action === 'check_in' ? 'You’re checked in. Your school has confirmed it.' : 'You’re checked out. Your school has confirmed it.');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onSuccess?.();
      }
      await refresh();
    } catch (err: any) {
      if (alive.current && identityRef.current === identity) {
        let pending = false;
        try { const saved = await client.getPendingRequest(user?.personId || user?.person_id); setPendingAction(saved?.payload.action || null); pending = Boolean(saved); } catch { pending = true; }
        setError(pending ? 'Confirmation pending. Your signed request is saved on this phone. Retry confirmation; do not start another punch.' : err.message || 'Attendance could not be completed.');
        setErrorCode(err.code || '');
        setLocationState(previous => previous === 'acquiring' ? 'unavailable' : previous);
        const locationCodes: Record<string, AttendanceLocationState> = { LOCATION_PERMISSION_DENIED: 'permission_denied', LOCATION_PERMISSION_BLOCKED: 'permission_blocked', LOCATION_SERVICES_DISABLED: 'services_disabled', GPS_UNAVAILABLE: 'unavailable' };
        if (locationCodes[err.code]) setLocationState(locationCodes[err.code]);
        if (['permission_blocked', 'permission_denied', 'services_disabled', 'unavailable'].includes(err.code)) setLocationState(err.code);
      }
    } finally { busy.current = false; if (alive.current && identityRef.current === identity) { setWorking(false); setProgress(''); } }
  };
  return { eligible, status, loading, working, progress, error, errorCode, success, fix,
    locationState, distance: assessment?.distance, pendingAction, refresh, locate, act };
}
