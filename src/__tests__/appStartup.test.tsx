/* eslint-disable import/first, @typescript-eslint/no-require-imports */
jest.mock('expo-router', () => {
  const Stack = ({ children }: any) => children;
  Stack.Screen = function Screen() { return null; };
  return { Stack, usePathname: () => '/staff/dashboard', useSegments: jest.fn(() => ['staff', 'dashboard']), Redirect: jest.fn(() => null) };
});
jest.mock('expo-font', () => ({ useFonts: jest.fn(() => [false, null]) }));
jest.mock('@expo/vector-icons', () => ({ FontAwesome5: { font: {} } }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardProvider: ({ children }: any) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({
  ThemeProvider: ({ children }: any) => children, DefaultTheme: { colors: {} }, DarkTheme: { colors: {} },
}));
jest.mock('../components/CustomAlert', () => ({ CustomAlertProvider: ({ children }: any) => children, ensurePortalRoot: jest.fn() }));
jest.mock('../constants/school', () => ({ validateBuildConfig: jest.fn() }));
jest.mock('../i18n', () => ({ on: jest.fn(), off: jest.fn() }));
jest.mock('../hooks/useAuth', () => ({
  AuthProvider: ({ children }: any) => children,
  useAuth: jest.fn(() => ({ user: null, authChecked: true, loading: false })),
}));
jest.mock('../hooks/useNotifications', () => ({ useNotifications: jest.fn() }));
jest.mock('../hooks/useAuthGuard', () => ({ useAuthGuard: jest.fn() }));
jest.mock('../hooks/useFeatures', () => ({ useSchoolRouteFeatureGuard: jest.fn() }));
jest.mock('../hooks/useNotificationObserver', () => ({ useNotificationObserver: jest.fn() }));
jest.mock('../hooks/useAdminScreenUsage', () => ({ useAdminScreenUsage: jest.fn() }));
jest.mock('../components/AuthGate', () => ({ AuthGate: ({ children }: any) => children }));
jest.mock('../components/FingerprintLockGate', () => ({ __esModule: true, default: function MockFingerprintLockGate({ onReadyChange }: any) {
  const React = require('react');
  React.useEffect(() => { onReadyChange?.(true); }, [onReadyChange]);
  return null;
} }));
jest.mock('../components/SchoolRibbon', () => ({
  __esModule: true, default: () => null, MOBILE_RIBBON_CONTENT_HEIGHT: 48,
  SCHOOL_RIBBON_OVERLAP: 8, WEB_DESKTOP_RIBBON_MIN_WIDTH: 900,
}));
jest.mock('../hooks/useSchoolHeader', () => ({ useSchoolHeader: jest.fn() }));
jest.mock('../services/notificationManager', () => ({ notificationManager: { createChannels: jest.fn(async () => {}) } }));
jest.mock('../services/driverLocationTask', () => ({}));
jest.mock('../hooks/useVersionCheck', () => ({ useVersionCheck: jest.fn(() => ({ updateRequired: false })) }));
jest.mock('../hooks/usePlayStoreUpdate', () => ({ usePlayStoreUpdate: jest.fn(() => ({})) }));
jest.mock('../components/ForceUpdateScreen', () => () => null);
jest.mock('../components/AppUpdateBanner', () => () => null);
jest.mock('../components/FestivalPosterGate', () => () => null);
jest.mock('../features/popups/components/PopupQueueProvider', () => () => null);
jest.mock('../features/app-tour', () => ({ TourProvider: ({ children }: any) => children, TourOverlayHost: () => null }));
jest.mock('../components/CustomToast', () => ({ toastConfig: {} }));
jest.mock('react-native-toast-message', () => () => null);

import React from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import Layout, { ErrorBoundary } from '../../app/_layout';
import { AuthProvider, useAuth } from '../hooks/useAuth';
import { Redirect, Stack, useSegments } from 'expo-router';
import { StyleSheet } from 'react-native';
import { usePlayStoreUpdate } from '../hooks/usePlayStoreUpdate';
import AppUpdateBanner from '../components/AppUpdateBanner';
import { AuthGate } from '../components/AuthGate';
import StartupSplashHandoff from '../components/StartupSplashHandoff';
import StartupRoute from '../../app/index';
import AppStartupScreen from '../components/AppStartupScreen';
import RouteErrorBoundary from '../components/RouteErrorBoundary';
const renderer = require('react-test-renderer');
const { act } = renderer;
let root: any;

beforeEach(() => {
  jest.useFakeTimers(); jest.clearAllMocks();
  (useFonts as jest.Mock).mockReturnValue([false, null]);
  (usePlayStoreUpdate as jest.Mock).mockReturnValue({ showBanner: true, refreshReminder: jest.fn(async () => {}) });
  (useAuth as jest.Mock).mockReturnValue({ user: null, authChecked: true, loading: false });
  (useSegments as jest.Mock).mockReturnValue(['staff', 'dashboard']);
});
afterEach(async () => { await act(async () => { root?.unmount(); }); root = undefined; jest.useRealTimers(); jest.restoreAllMocks(); });

it('starts session restoration immediately even when icon fonts never load', async () => {
  await act(async () => { root = renderer.create(<Layout />); });
  expect(root.root.findAllByType(AuthProvider)).toHaveLength(1);
  expect(root.root.findAllByType(AppStartupScreen)).toHaveLength(0);
});

it('mounts immediately when font loading fails', async () => {
  (useFonts as jest.Mock).mockReturnValue([false, new Error('asset unavailable')]);
  await act(async () => { root = renderer.create(<Layout />); });
  expect(root.root.findAllByType(AuthProvider)).toHaveLength(1);
});

it('keeps the native splash until auth, privacy, and the destination are ready', async () => {
  const hide = jest.spyOn(SplashScreen, 'hideAsync').mockResolvedValue(undefined);
  (useAuth as jest.Mock).mockReturnValue({ authChecked: false });
  await act(async () => { root = renderer.create(<StartupSplashHandoff privacyReady={false} />); });
  await act(async () => { jest.advanceTimersByTime(100); });
  expect(hide).not.toHaveBeenCalled();
  (useAuth as jest.Mock).mockReturnValue({ authChecked: true });
  await act(async () => { root.update(<StartupSplashHandoff privacyReady={false} />); });
  await act(async () => { jest.advanceTimersByTime(100); });
  expect(hide).not.toHaveBeenCalled();
  (useSegments as jest.Mock).mockReturnValue([]);
  await act(async () => { root.update(<StartupSplashHandoff privacyReady />); });
  await act(async () => { jest.advanceTimersByTime(100); });
  expect(hide).not.toHaveBeenCalled();
  (useSegments as jest.Mock).mockReturnValue(['staff', 'dashboard']);
  await act(async () => { root.update(<StartupSplashHandoff privacyReady />); });
  expect(hide).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(100); });
  expect(hide).toHaveBeenCalledTimes(1);
});

it('cancels splash dismissal if the privacy decision becomes pending', async () => {
  const hide = jest.spyOn(SplashScreen, 'hideAsync').mockResolvedValue(undefined);
  await act(async () => { root = renderer.create(<StartupSplashHandoff privacyReady />); });
  await act(async () => { root.update(<StartupSplashHandoff privacyReady={false} />); });
  await act(async () => { jest.advanceTimersByTime(100); });
  expect(hide).not.toHaveBeenCalled();
});

it('routes the remembered account straight to its dashboard without an animation', async () => {
  (useAuth as jest.Mock).mockReturnValue({ user: { role: { code: 'staff' } }, authChecked: true, loading: false });
  await act(async () => { root = renderer.create(<StartupRoute />); });
  expect(root.root.findByType(Redirect).props.href).toBe('/staff/dashboard');
  expect(root.root.findAllByType(AppStartupScreen)).toHaveLength(0);
});

it('does not redirect to welcome on a timer while local storage is still locked', async () => {
  (useAuth as jest.Mock).mockReturnValue({ user: null, authChecked: false, loading: true });
  await act(async () => { root = renderer.create(<StartupRoute />); });
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(root.root.findAllByType(Redirect)).toHaveLength(0);
});

it('exports the Expo Router error-prop fallback from the root layout', () => {
  expect(ErrorBoundary).toBe(RouteErrorBoundary);
});


it.each([
  ['parent', '(tabs)'], ['student', '(tabs)'], ['students', '(tabs)'],
  ['admin', 'admin'], ['principal', 'admin'], ['staff', 'staff'], ['teacher', 'staff'],
  ['accountant', 'accounts'], ['accounts', 'accounts'], ['driver', 'driver'],
  ['librarian', 'library'], ['gate_keeper', 'gatekeeper'], ['gatekeeper', 'gatekeeper'],
  ['applicant', 'admission'],
])('keeps the update reminder above the navigator for %s logins', async (role, portal) => {
  (useAuth as jest.Mock).mockReturnValue({ user: { userId: 'user-1', role: { code: role } }, role, authChecked: true, loading: false });
  (useSegments as jest.Mock).mockReturnValue([portal, 'dashboard']);
  await act(async () => { root = renderer.create(<Layout />); });
  const banner = root.root.findByType(AppUpdateBanner);
  expect(banner.props.update.showBanner).toBe(true);
  expect(banner.props.update.refreshReminder).toHaveBeenCalledTimes(1);
  const host = banner.parent;
  expect(StyleSheet.flatten(host.props.style)).toMatchObject({ flexShrink: 0, zIndex: 1 });
  const navigation = root.root.findByType(AuthGate);
  expect(navigation.findAllByType(AppUpdateBanner)).toHaveLength(0);
  expect(navigation.findAllByType(Stack)).toHaveLength(1);
});

it('refreshes the reminder when switching accounts or roles without restarting', async () => {
  const session = (userId: string, role: string) => ({ user: { userId, role: { code: role } }, role, authChecked: true, loading: false });
  (useAuth as jest.Mock).mockReturnValue(session('parent-1', 'parent'));
  await act(async () => { root = renderer.create(<Layout />); });
  const { refreshReminder } = (usePlayStoreUpdate as jest.Mock).mock.results[0].value;
  expect(refreshReminder).toHaveBeenCalledTimes(1);
  (useAuth as jest.Mock).mockReturnValue(session('staff-1', 'staff'));
  await act(async () => { root.update(<Layout />); });
  expect(refreshReminder).toHaveBeenCalledTimes(2);
  (useAuth as jest.Mock).mockReturnValue(session('staff-1', 'principal'));
  await act(async () => { root.update(<Layout />); });
  expect(refreshReminder).toHaveBeenCalledTimes(3);
  await act(async () => { root.update(<Layout />); });
  expect(refreshReminder).toHaveBeenCalledTimes(3);
});
