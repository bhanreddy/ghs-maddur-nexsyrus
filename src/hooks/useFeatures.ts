import { schoolFeaturesForRoute } from '../config/schoolFeatureRoutes';
/**
 * useFeatures — read per-school STUDENT feature flags in components.
 *   const { isEnabled, loading, refresh } = useFeatures();
 *   if (!isEnabled('nav.fees')) return null;
 *
 * useFeatureGuard(key) — route guard: redirect deep-links to a disabled feature
 * back to Home with a toast. Hiding the entry point is not enough on its own.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { subscribe, getSnapshot, fetchFeatures, refresh } from '../services/featuresStore';
import type { FeatureKey } from '../config/featureFlags';
import { useAuth } from './useAuth';
import { isStudentRole } from '../utils/roleHelpers';

export function useFeatures() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Always force on mount — stale AsyncStorage cache must not block admin toggles.
  useEffect(() => {
    fetchFeatures({ force: true });
  }, []);

  const isRouteEnabled = useCallback((route: string) =>
    schoolFeaturesForRoute(route).every(key => state.features[key] === true), [state.features]);
  return {
    isRouteEnabled,
    features: state.features,
    // Skeleton only before we have ANY value; once cache/defaults land, render.
    loading: !state.loaded,
    // Unknown and unconfigured optional keys are disabled.
    isEnabled: (key: FeatureKey | string) => state.features[key] === true,
    refresh,
  };
}

/** Redirect to Home with a toast if `key` is disabled. Use at the top of gated screens. */
export function useFeatureGuard(key: FeatureKey | string) {
  const { isEnabled, loading } = useFeatures();
  const router = useRouter();
  const enabled = isEnabled(key);

  useEffect(() => {
    if (loading) return; // wait until we know
    if (!enabled) {
      Toast.show({
        type: 'error',
        text1: 'Unavailable',
        text2: 'This feature is turned off for your school.',
      });
      router.replace('/(tabs)/home');
    }
  }, [enabled, loading, key, router]);

  return enabled;
}

/**
 * Layout-level guard: redirect student/parent users away from a route when its
 * feature flag is off. Staff/admin routes are unaffected.
 */
export function useRouteFeatureGuard(
  routeMap: Record<string, FeatureKey>,
  opts?: { prefix?: string },
) {
  const pathname = usePathname();
  const router = useRouter();
  const { role } = useAuth();
  const { isEnabled, loading } = useFeatures();

  const key = (() => {
    if (routeMap[pathname]) return routeMap[pathname];
    if (opts?.prefix && pathname.startsWith(opts.prefix)) {
      return routeMap[opts.prefix];
    }
    return null;
  })();

  const shouldGuard = !!key && isStudentRole(role);
  const enabled = !shouldGuard || isEnabled(key!);

  useEffect(() => {
    if (!shouldGuard || loading) return;
    if (!enabled) {
      Toast.show({
        type: 'error',
        text1: 'Unavailable',
        text2: 'This feature is turned off for your school.',
      });
      router.replace('/(tabs)/home');
    }
  }, [shouldGuard, enabled, loading, router]);

  return enabled;
}

/** School-wide overrides apply to staff, administrators, students and parents alike. */
export function useSchoolRouteFeatureGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, user } = useAuth();
  const { isRouteEnabled, loading } = useFeatures();
  const enabled = isRouteEnabled(pathname);
  useEffect(() => {
    if (!user || loading || enabled) return;
    Toast.show({ type: 'error', text1: 'Feature disabled', text2: 'This feature is turned off for your school.' });
    const home = role === 'admin' || role === 'principal' ? '/admin/dashboard'
      : role === 'staff' || role === 'teacher' ? '/staff/dashboard'
      : role === 'accounts' ? '/accounts/dashboard'
      : role === 'driver' ? '/driver/dashboard'
      : role === 'library' || role === 'librarian' ? '/library/dashboard' : '/(tabs)/home';
    router.replace(home as any);
  }, [pathname, enabled, loading, router, role, user]);
}
