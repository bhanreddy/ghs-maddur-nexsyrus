import { useEffect } from 'react';
import { useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useAuth } from '../hooks/useAuth';

/** Hand the native launch screen straight to the destination, after privacy
 * settings are resolved. Network recovery and icon fonts never hold it open.
 */
export default function StartupSplashHandoff({ privacyReady }: { privacyReady: boolean }) {
  const { authChecked } = useAuth();
  const segments = useSegments();
  const hasDestination = Boolean(segments[0]) && String(segments[0]) !== 'index';

  useEffect(() => {
    if (!authChecked || !privacyReady || !hasDestination) return;
    // Let Redirect commit its destination and give cached content a paint.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        void SplashScreen.hideAsync().catch(() => {});
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [authChecked, privacyReady, hasDestination]);

  return null;
}
