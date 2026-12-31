import { useSchoolRouteFeatureGuard } from '../src/hooks/useFeatures';
import { Stack, usePathname } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { CustomAlertProvider, ensurePortalRoot } from '../src/components/CustomAlert';
import { validateBuildConfig } from '../src/constants/school';
import i18n from '../src/i18n';
import { AuthProvider, useAuth } from '../src/hooks/useAuth';
import { ThemeProvider, ThemeContext } from '../src/context/ThemeContext';
import { ThemeProvider as NavThemeProvider, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useContext, useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, Platform, StyleSheet, Alert, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { toastConfig } from '../src/components/CustomToast';
import * as IntentLauncher from 'expo-intent-launcher';
import { useNotifications } from '../src/hooks/useNotifications';
import { useAuthGuard } from '../src/hooks/useAuthGuard';
import { useNotificationObserver } from '../src/hooks/useNotificationObserver';
import { useAdminScreenUsage } from '../src/hooks/useAdminScreenUsage';
import { WelcomeTransitionProvider } from '../src/components/auth/WelcomeTransition';
import { welcomeBehindLogin } from '../src/components/auth/entranceMotion';
import { AuthGate } from '../src/components/AuthGate';
import FingerprintLockGate from '../src/components/FingerprintLockGate';
import SchoolRibbon, {
  MOBILE_RIBBON_CONTENT_HEIGHT,
  SCHOOL_RIBBON_OVERLAP,
  WEB_DESKTOP_RIBBON_MIN_WIDTH,
} from '../src/components/SchoolRibbon';
import { notificationManager } from '../src/services/notificationManager';
// Side-effect import: registers the driver background-location task in global
// scope so a headless OS restart of the foreground service can find it.
import '../src/services/driverLocationTask';

// NOTE: setNotificationHandler is set once in notificationManager.ts (module-level).
// NOTE: setBackgroundMessageHandler is registered in index.js (the JS entry point)
//       so it fires even when the app is killed and Android starts a headless JS task.

import { useFonts } from 'expo-font';
import { FontAwesome5 } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import ForceUpdateScreen from '../src/components/ForceUpdateScreen';
import { useVersionCheck } from '../src/hooks/useVersionCheck';
import { usePlayStoreUpdate, type PlayStoreUpdateController } from '../src/hooks/usePlayStoreUpdate';
import AppUpdateBanner from '../src/components/AppUpdateBanner';
import FestivalPosterGate from '../src/components/FestivalPosterGate';
import PopupQueueProvider from '../src/features/popups/components/PopupQueueProvider';
import { TourProvider, TourOverlayHost } from '../src/features/app-tour';
import { selectDisposableVersionCacheKeys } from '../src/utils/updateCachePolicy';
import StartupSplashHandoff from '../src/components/StartupSplashHandoff';

export { default as ErrorBoundary } from '../src/components/RouteErrorBoundary';

// Keep one native launch screen until local identity and privacy are ready.
void SplashScreen.preventAutoHideAsync().catch(() => {});

function hideSplash() {
  void SplashScreen.hideAsync().catch(() => {});
}

export default function Layout() {
  // Preload icons alongside local session restoration, never ahead of it.
  useFonts({
    ...FontAwesome5.font
  });

  const [buildConfigError, setBuildConfigError] = useState<string | null>(null);
  const { updateRequired } = useVersionCheck();
  const playUpdate = usePlayStoreUpdate(updateRequired);

  // Inject portal root for web (must happen before any alert can fire)
  useEffect(() => {
    ensurePortalRoot();
  }, []);

  // Validate build configuration on startup
  useEffect(() => {
    try {
      validateBuildConfig();
    } catch (e: any) {
      setBuildConfigError(e.message);
    }
  }, []);
  useEffect(() => {
    const clearOldCache = async () => {
      const keys = await AsyncStorage.getAllKeys();
      const stale = keys.filter((k) => k.startsWith('mlkit_tx_') || k.startsWith('tx_cache_'));
      if (stale.length > 0) await AsyncStorage.multiRemove(stale);
    };
    void clearOldCache().catch(() => {});

    // Cache invalidation based on app version updates
    const checkAppVersion = async () => {
      const currentVersion = Constants.expoConfig?.version || '1.0.0';
      const storedVersion = await AsyncStorage.getItem('app_version');
      if (storedVersion && storedVersion !== currentVersion) {
        // App updated: clear disposable offline data only. Auth/session/token
        // keys are explicitly protected, including future @app_* auth names.
        const keys = await AsyncStorage.getAllKeys();
        const cacheKeys = selectDisposableVersionCacheKeys(keys);
        if (cacheKeys.length > 0) {
          await AsyncStorage.multiRemove(cacheKeys);
        }
        if (__DEV__) console.log(`[Cache Invalidation] Flushed cache for new version ${currentVersion}`);
        // FIX 4 APPLIED — Version bump explicitly clears data cache only, never auth keys
      }
      await AsyncStorage.setItem('app_version', currentVersion);
    };
    void checkAppVersion().catch(() => {});

    // Note: scheduleMidnightCheck was removed from AuthService if it existed
  }, []);

  useEffect(() => {
    // Pass the selected language directly because storage writes are asynchronous.
    const refresh = (value: string) => { void notificationManager.changeLanguage(value); };
    i18n.on('languageChanged', refresh);
    return () => { i18n.off('languageChanged', refresh); };
  }, []);

  // Initialize notification channels once at app startup
  useEffect(() => {
    if (Platform.OS === 'android') {
      void notificationManager.createChannels().catch(() => {});
    }
  }, []);



  if (updateRequired) {
    return (
      <View style={styles.gestureRoot} onLayout={hideSplash}>
        <ForceUpdateScreen update={playUpdate} />
      </View>
    );
  }

  if (buildConfigError && __DEV__) {
    return (
      <View onLayout={hideSplash} style={{ flex: 1, backgroundColor: '#ffebe6', padding: 24, justifyContent: 'center' }}>
        <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#DE350B', marginBottom: 12 }}>
          Build Configuration Error
        </Text>
        <ScrollView style={{ backgroundColor: 'white', padding: 16, borderRadius: 8, maxHeight: 300 }}>
          <Text style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', color: '#172B4D' }}>
            {buildConfigError}
          </Text>
        </ScrollView>
        <Text style={{ marginTop: 24, fontSize: 16, color: '#42526E', textAlign: 'center' }}>
          Please fix your .env file and restart the bundler (e.g. npx expo start --clear).
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.gestureRoot, { backgroundColor: '#FFFFFF' }]}>
      <AuthProvider>
        <ThemeProvider>
          <KeyboardProvider>
            <CustomAlertProvider>
              <TourProvider><ThemeSyncWrapper playUpdate={playUpdate} /></TourProvider>
            </CustomAlertProvider>
          </KeyboardProvider>
        </ThemeProvider>
      </AuthProvider>
    </View>
  );
}

function ThemeSyncWrapper({ playUpdate }: { playUpdate: PlayStoreUpdateController }) {
  const { theme, isDark } = useContext(ThemeContext);
  const [privacyReady, setPrivacyReady] = useState(false);
  const onPrivacyReady = useCallback((ready: boolean) => setPrivacyReady(ready), []);
  const { user, role, authChecked, loading } = useAuth();
  const userId = user?.userId ?? user?.id;
  const { refreshReminder } = playUpdate;

  // Run for every login role, including account and portal switches.
  useEffect(() => {
    if (authChecked && !loading && userId) void refreshReminder();
  }, [authChecked, loading, userId, role, refreshReminder]);

  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Convert our custom SchoolTheme to React Navigation theme format
  const baseNavTheme = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseNavTheme,
    dark: isDark,
    colors: {
      ...baseNavTheme.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.card,
      text: theme.colors.textPrimary,
      border: theme.colors.border,
      notification: theme.colors.notification
    }
  };

  const isWeb = Platform.OS === 'web';
  const isMobileWeb = isWeb && width < WEB_DESKTOP_RIBBON_MIN_WIDTH;
  const pathname = usePathname();
  const campus = pathname === '/admin/dashboard' || pathname === '/accounts/dashboard';
  const entrance = pathname === '/welcome' || pathname === '/login';
  const usesMobileRibbon = !isWeb || isMobileWeb;

  // The Android-style ribbon is absolutely positioned, so its content needs
  // an explicit inset on native platforms and narrow web viewports.
  const stackTopInset =
    insets.top + MOBILE_RIBBON_CONTENT_HEIGHT - SCHOOL_RIBBON_OVERLAP;

  return (
    <NavThemeProvider value={navTheme}>
      <GestureHandlerRootView
        style={[
          styles.gestureRoot,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <StatusBar style={entrance || isDark ? 'light' : 'dark'} />
        <View style={styles.appFrame}>
          {!campus && !entrance && isWeb && !isMobileWeb ? <SchoolRibbon /> : null}
          <View
            style={[
              styles.stackShell,
              !entrance && usesMobileRibbon && { paddingTop: campus ? insets.top : stackTopInset },
              { backgroundColor: theme.colors.background },
            ]}
          >
            {/* Keep the shared update reminder above every role's navigator. */}
            <View style={styles.updateBannerHost}>
              <AppUpdateBanner update={playUpdate} />
            </View>
            <AuthGate>
              <WelcomeTransitionProvider>
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: 'slide_from_right',
                  contentStyle: { backgroundColor: theme.colors.background },
                }}
              >
                <Stack.Screen
                  name="login"
                  options={({ navigation, route }) =>
                    welcomeBehindLogin(navigation.getState().routes, route.key)
                      ? {
                          animation: 'none',
                          presentation: 'transparentModal',
                          contentStyle: { backgroundColor: 'transparent' },
                        }
                      : {}
                  }
                />
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="driver" options={{ headerShown: false }} />
                <Stack.Screen name="admin" options={{ headerShown: false }} />
                <Stack.Screen name="staff" options={{ headerShown: false }} />
                <Stack.Screen name="accounts" options={{ headerShown: false }} />
                <Stack.Screen name="library" options={{ headerShown: false }} />
                <Stack.Screen name="Screen" options={{ headerShown: false }} />
                <Stack.Screen name="notifications" options={{ headerShown: false }} />
                <Stack.Screen name="my-attendance" options={{ headerShown: false }} />
                <Stack.Screen name="updates" options={{ headerShown: false }} />
              </Stack>
              </WelcomeTransitionProvider>
            </AuthGate>
          </View>
          {!campus && !entrance && usesMobileRibbon ? <SchoolRibbon /> : null}
        </View>
        {/* Auth guard and hooks run AFTER the Stack navigator has mounted */}
        <NavigationReady />
        {/* Festival poster popup (SuperAdmin-uploaded), once per user per poster */}
        <FestivalPosterGate />
        {/* SchoolIMS Smart Popup Manager — after dashboard bootstrap, never blocks login */}
        <PopupQueueProvider />
        <TourOverlayHost />

        <Toast config={toastConfig} />
        {/* Fingerprint lock — last child so it covers every screen, toast, and
            overlay above. Renders nothing on web/Tauri or for accounts that
            have not opted in. */}
        <StartupSplashHandoff privacyReady={privacyReady} />
        <FingerprintLockGate onReadyChange={onPrivacyReady} />
      </GestureHandlerRootView>
    </NavThemeProvider>);

}

const styles = StyleSheet.create({
  gestureRoot: { flex: 1 },
  appFrame: {
    flex: 1,
    position: 'relative',
  },
  stackShell: { flex: 1, minHeight: 0 },
  updateBannerHost: { flexShrink: 0, zIndex: 1, elevation: 1 },
});

/**
 * This component runs hooks that depend on React Navigation being fully mounted.
 * It must render AFTER the Stack navigator, not before.
 * Renders nothing visually.
 */
function NavigationReady() {
  useSchoolRouteFeatureGuard();
  useAdminScreenUsage();
  const { user, authChecked } = useAuth();
  useAuthGuard();
  useNotifications();
  useNotificationObserver();

  // OEM Battery Prompt Check - only after login
  useEffect(() => {
    const checkBatteryPrompt = async () => {
      if (Platform.OS !== 'android' || !user || !authChecked) return;
      const shown = await SecureStore.getItemAsync('battery_prompt_shown');
      if (shown !== 'true') {
        Alert.alert(
          "Keep App Running",
          "To prevent getting logged out, please disable battery optimization for this app.",
          [
            { text: "Skip", onPress: () => SecureStore.setItemAsync('battery_prompt_shown', 'true').catch(() => {}) },
            {
              text: "Open Settings",
              onPress: async () => {
                await SecureStore.setItemAsync('battery_prompt_shown', 'true').catch(() => {});
                IntentLauncher.startActivityAsync(
                  IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS
                ).catch(() => {});
              }
            }
          ]
        );
      }
    };
    // Delay to avoid clashing with splash screen / other prompts
    setTimeout(checkBatteryPrompt, 2000);
  }, [user, authChecked]);

  return null;
}
