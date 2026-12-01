import * as Location from 'expo-location';
import type { AttendancePayloadLocation } from './canonicalPayload';

export interface AttendanceLocationPolicy {
  latitude: number; longitude: number; radius: number; maxAgeSeconds: number; maxAccuracyMeters: number;
}
export type AttendanceLocationState = 'idle' | 'permission_required' | 'permission_denied' | 'permission_blocked' |
  'services_disabled' | 'acquiring' | 'stale' | 'poor_accuracy' | 'boundary_uncertain' | 'inside' | 'outside' | 'unavailable' | 'unconfigured';
export class AttendanceLocationError extends Error {
  constructor(public code: AttendanceLocationState, message: string) { super(message); }
}
export function distanceMeters(lat: number, lon: number, otherLat: number, otherLon: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin((otherLat - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(otherLat * rad) * Math.sin((otherLon - lon) * rad / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}
export function assessAttendanceLocation(fix: AttendancePayloadLocation, policy: AttendanceLocationPolicy, now = Date.now()): { state: AttendanceLocationState; distance: number | null } {
  if (![policy.latitude, policy.longitude, policy.radius, policy.maxAgeSeconds, policy.maxAccuracyMeters].every(Number.isFinite) || Math.abs(policy.latitude) > 90 || Math.abs(policy.longitude) > 180 || policy.radius <= 0 || policy.maxAgeSeconds <= 0 || policy.maxAccuracyMeters <= 0) return { state: 'unconfigured', distance: null };
  if (![fix.latitude, fix.longitude, fix.timestamp].every(Number.isFinite) || Math.abs(fix.latitude) > 90 || Math.abs(fix.longitude) > 180 || fix.mocked || fix.timestamp > now + 5000) return { state: 'unavailable', distance: null };
  if (now - fix.timestamp > policy.maxAgeSeconds * 1000) return { state: 'stale', distance: null };
  const distance = distanceMeters(fix.latitude, fix.longitude, policy.latitude, policy.longitude);
  if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > policy.maxAccuracyMeters) return { state: 'poor_accuracy', distance };
  return { state: distance > policy.radius ? 'outside' : distance + fix.accuracy > policy.radius ? 'boundary_uncertain' : 'inside', distance };
}
export async function inspectAttendanceLocation(): Promise<AttendanceLocationState> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== 'granted') return permission.canAskAgain === false ? 'permission_blocked' : 'permission_required';
  return await Location.hasServicesEnabledAsync() ? 'idle' : 'services_disabled';
}

// A short-lived watch is cancellable; getCurrentPositionAsync leaves native work
// running when a Promise.race timeout wins. Never leave this watch alive in idle UI.
export async function acquireAttendanceLocation({ requestPermission = false, signal, maxAccuracyMeters = 50 }: {
  requestPermission?: boolean; signal?: AbortSignal; maxAccuracyMeters?: number;
} = {}): Promise<AttendancePayloadLocation> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== 'granted' && permission.canAskAgain !== false && requestPermission) permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') throw new AttendanceLocationError(permission.canAskAgain === false ? 'permission_blocked' : 'permission_denied', 'Allow location access to verify your campus presence.');
  if (!await Location.hasServicesEnabledAsync()) throw new AttendanceLocationError('services_disabled', 'Turn on device location services, then try again.');
  if (signal?.aborted) throw new AttendanceLocationError('idle', 'Location detection cancelled.');
  return new Promise((resolve, reject) => {
    let subscription: Location.LocationSubscription | undefined;
    let settled = false;
    let lastFix: AttendancePayloadLocation | undefined;
    const finish = (error?: Error, fix?: AttendancePayloadLocation) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancelled);
      subscription?.remove();
      if (error) reject(error); else resolve(fix!);
    };
    const cancelled = () => finish(new AttendanceLocationError('idle', 'Location detection cancelled.'));
    const timeout = setTimeout(() => finish(lastFix ? undefined : new AttendanceLocationError('unavailable', 'GPS could not find a fresh reading. Move to an open area and retry.'), lastFix), 20_000);
    signal?.addEventListener('abort', cancelled, { once: true });
    if (signal?.aborted) { cancelled(); return; }
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0 }, fix => {
      const evidence = { latitude: fix.coords.latitude, longitude: fix.coords.longitude,
        accuracy: fix.coords.accuracy ?? NaN, timestamp: fix.timestamp, mocked: Boolean(fix.mocked) };
      if (Date.now() - evidence.timestamp > 10_000 || evidence.timestamp > Date.now() + 5000) return;
      lastFix = evidence;
      if (evidence.accuracy > 0 && evidence.accuracy <= maxAccuracyMeters) finish(undefined, evidence);
    }).then(watch => { subscription = watch; if (settled) watch.remove(); }).catch(() => finish(new AttendanceLocationError('unavailable', 'GPS is unavailable. Move to an open area and retry.')));
  });
}
