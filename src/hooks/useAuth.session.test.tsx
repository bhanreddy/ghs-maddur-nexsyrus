/* eslint-disable import/first, @typescript-eslint/no-require-imports */
const mockDispatch = jest.fn();
const mockRootNavigation = {
  isReady: () => true,
  getRootState: () => ({
    key: 'app-stack', index: 1, type: 'stack', stale: false,
    routeNames: ['admin', 'staff', 'accounts', '(tabs)', 'driver', 'library'],
    routes: [{ name: 'admin', key: 'admin-exams' }, { name: 'staff', key: 'staff-home' }],
  }),
  dispatch: mockDispatch,
};
jest.mock('expo-router', () => ({ useNavigationContainerRef: () => mockRootNavigation }));
jest.mock('../services/driverLocationTask', () => ({ stopDriverLocationUpdates: jest.fn(async () => {}), reconcileDriverTracking: jest.fn(async () => {}) }));
jest.mock('../services/supabaseConfig', () => ({ supabase: { auth: {
  startAutoRefresh: jest.fn(), stopAutoRefresh: jest.fn(), onAuthStateChange: jest.fn(),
} } }));
jest.mock('../services/authService', () => ({ AuthService: {
  switchAccount: jest.fn(), getSession: jest.fn(), getStoredSession: jest.fn(), restorePersistedSession: jest.fn(),
  refreshSession: jest.fn(), adoptRefreshedSession: jest.fn(), signOut: jest.fn(async () => {}),
  applyPortalContext: jest.fn(),
  signIn: jest.fn(), signInWithQr: jest.fn(),
}, isInternalSessionSwap: jest.fn(() => false) }));
jest.mock('../constants/school', () => ({ SCHOOL_ID: 12 }));
jest.mock('../services/apiClient', () => ({ suppressTransientApiAlerts: jest.fn() }));
jest.mock('../services/secureTokenStore', () => ({ clearBackupRefreshToken: jest.fn() }));
jest.mock('../services/fingerprintGate', () => ({ requireFingerprintForVaultAccount: jest.fn() }));
jest.mock('../services/biometricService', () => ({ clearFingerprintTickets: jest.fn() }));
jest.mock('../services/sessionPolicyService', () => ({ SessionPolicy: { getStoredRole: jest.fn(async () => 'staff'), startSession: jest.fn() } }));
jest.mock('../services/notificationManager', () => ({ notificationManager: { unregisterPushToken: jest.fn(), fanOutRegister: jest.fn() } }));
jest.mock('../services/featuresStore', () => ({ fetchFeatures: jest.fn(async () => {}), resetFeatures: jest.fn(async () => {}) }));
jest.mock('../services/accountVault', () => ({ removeAccount: jest.fn() }));
jest.mock('./useApiQuery', () => ({ invalidateApiQueryCache: jest.fn() }));
jest.mock('../services/persistentQueryCache', () => ({ persistentQueryCache: { removeMatching: jest.fn(async () => {}) } }));
jest.mock('../services/storageService', () => ({ StorageService: { clear: jest.fn() } }));
jest.mock('../services/contextService', () => ({ fetchPortalContexts: jest.fn(), switchPortalContext: jest.fn() }));
jest.mock('../services/activeContextStore', () => ({ clearActiveContextStore: jest.fn(async () => {}), getCachedPortalContexts: jest.fn(async () => null) }));

import React from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { AuthProvider, useAuth } from './useAuth';
import { AuthService } from '../services/authService';
import { supabase } from '../services/supabaseConfig';
import { stopDriverLocationUpdates } from '../services/driverLocationTask';
import { requireFingerprintForVaultAccount } from '../services/fingerprintGate';
import { SessionPolicy } from '../services/sessionPolicyService';
import { switchPortalContext as switchPortalContextApi } from '../services/contextService';
const renderer = require('react-test-renderer');
const { act } = renderer;

const saved = {
  supabaseSession: { access_token: 'access', refresh_token: 'refresh', expires_at: Date.now() / 1000 + 3600, user: { id: 'staff-1' } },
  validatedUser: { userId: 'staff-1', schoolId: 12, role: { code: 'staff' } },
  tokenExpiresAt: Date.now() + 3600000,
};
let context: ReturnType<typeof useAuth>;
let authEvent: (event: string, session?: unknown) => unknown;
let appStateEvent: (state: AppStateStatus) => void;
let root: { unmount: () => void } | undefined;
const unsubscribe = jest.fn();
function Probe() { context = useAuth(); return null; }
async function mount() {
  await act(async () => { root = renderer.create(<AuthProvider><Probe /></AuthProvider>); });
}
async function tick(ms = 0) {
  await act(async () => { jest.advanceTimersByTime(ms); });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  (stopDriverLocationUpdates as jest.Mock).mockResolvedValue(undefined);
  (SessionPolicy.startSession as jest.Mock).mockResolvedValue(undefined);
  (SessionPolicy.getStoredRole as jest.Mock).mockResolvedValue('staff');
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appStateEvent = callback;
    return { remove: jest.fn() };
  });
  (supabase.auth.onAuthStateChange as jest.Mock).mockImplementation((callback) => {
    authEvent = callback;
    return { data: { subscription: { unsubscribe } } };
  });
  (AuthService.getSession as jest.Mock).mockResolvedValue(saved);
  (AuthService.getStoredSession as jest.Mock).mockResolvedValue(saved);
  (AuthService.restorePersistedSession as jest.Mock).mockResolvedValue(saved);
  (AuthService.refreshSession as jest.Mock).mockResolvedValue(saved);
  (AuthService.adoptRefreshedSession as jest.Mock).mockResolvedValue(saved);
});
afterEach(async () => {
  await act(async () => { root?.unmount(); });
  root = undefined;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('defers refresh-event persistence until Supabase has released its auth lock', async () => {
  await mount();
  expect(authEvent('TOKEN_REFRESHED', saved.supabaseSession)).toBeUndefined();
  expect(AuthService.adoptRefreshedSession).not.toHaveBeenCalled();
  await tick();
  expect(AuthService.adoptRefreshedSession).toHaveBeenCalledWith(saved.supabaseSession);
  expect(context.user?.userId).toBe('staff-1');
});

it('preserves the remembered login when the SDK rejects its refresh token', async () => {
  await mount();
  expect(authEvent('SIGNED_OUT')).toBeUndefined();
  expect(AuthService.getStoredSession).not.toHaveBeenCalled();
  await tick();
  expect(context.user?.userId).toBe('staff-1');
  expect(AuthService.refreshSession).toHaveBeenCalledWith({ force: false });
  expect(AuthService.signOut).not.toHaveBeenCalled();
});

it('keeps the boot gate and retries when secure storage is temporarily locked', async () => {
  (AuthService.getSession as jest.Mock).mockRejectedValueOnce(new Error('keychain locked'));
  await mount();
  expect(context.authChecked).toBe(false);
  expect(context.loading).toBe(true);
  await tick(2000);
  expect(context.authChecked).toBe(true);
  expect(context.user?.userId).toBe('staff-1');
});

it('opens with the remembered login immediately while live SDK restore stalls', async () => {
  (AuthService.restorePersistedSession as jest.Mock).mockReturnValue(new Promise(() => {}));
  (AuthService.refreshSession as jest.Mock).mockReturnValue(new Promise(() => {}));
  await mount();
  expect(context.loading).toBe(false);
  expect(context.authChecked).toBe(true);
  expect(context.user?.userId).toBe('staff-1');
  expect(supabase.auth.onAuthStateChange).toHaveBeenCalledTimes(1);
  await tick(8000);
  expect(context.loading).toBe(false);
  expect(context.authChecked).toBe(true);
  expect(context.user?.userId).toBe('staff-1');
  expect(AuthService.refreshSession).toHaveBeenCalledWith({ force: false });
  expect(AuthService.signOut).not.toHaveBeenCalled();
});

it('keeps a saved login usable when SDK restoration rejects', async () => {
  (AuthService.restorePersistedSession as jest.Mock).mockRejectedValue(new Error('offline'));
  await mount();
  expect(context.authChecked).toBe(true);
  expect(context.loading).toBe(false);
  expect(context.user?.userId).toBe('staff-1');
});

it('does not block startup on session-policy metadata', async () => {
  (SessionPolicy.getStoredRole as jest.Mock).mockReturnValue(new Promise(() => {}));
  await mount();
  expect(context.authChecked).toBe(true);
  expect(context.loading).toBe(false);
  expect(context.user?.userId).toBe('staff-1');
});

it('unsubscribes immediately and ignores a late restore after unmount', async () => {
  let finish!: (value: typeof saved) => void;
  (AuthService.restorePersistedSession as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  await mount();
  await act(async () => { root?.unmount(); });
  root = undefined;
  const beforeUnmount = context.session;
  await act(async () => { finish({ ...saved, tokenExpiresAt: Date.now() + 7200000 }); });
  expect(supabase.auth.onAuthStateChange).toHaveBeenCalledTimes(1);
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(context.session).toBe(beforeUnmount);
});

it('does not rotate a healthy session on every native foreground transition', async () => {
  await mount();
  await act(async () => { appStateEvent('active'); });
  expect(AuthService.refreshSession).toHaveBeenCalledWith({ force: false });
});

it('does not let a queued auth event restore an explicitly logged-out account', async () => {
  await mount();
  authEvent('SIGNED_OUT');
  await act(async () => { await context.signOutKeepAccount(); });
  await tick();
  expect(context.user).toBeNull();
  expect(AuthService.getStoredSession).not.toHaveBeenCalled();
  expect(AuthService.refreshSession).not.toHaveBeenCalled();
});

it('cancels deferred auth work when the provider unmounts', async () => {
  await mount();
  authEvent('TOKEN_REFRESHED', saved.supabaseSession);
  await act(async () => { root?.unmount(); });
  root = undefined;
  await tick();
  expect(AuthService.adoptRefreshedSession).not.toHaveBeenCalled();
  expect(unsubscribe).toHaveBeenCalled();
});


it('switches non-driver accounts without waiting for GPS cleanup or diagnostic writes', async () => {
  await mount();
  const target = { ...saved, validatedUser: { ...saved.validatedUser, userId: 'staff-2' } };
  (requireFingerprintForVaultAccount as jest.Mock).mockResolvedValue({ allowed: true });
  (AuthService.switchAccount as jest.Mock).mockResolvedValue({ session: target });
  (stopDriverLocationUpdates as jest.Mock).mockClear().mockReturnValue(new Promise(() => {}));
  (SessionPolicy.startSession as jest.Mock).mockReturnValue(new Promise(() => {}));
  let completed = false;
  await act(async () => {
    void context.switchAccount('staff-2').then(() => { completed = true; });
  });
  expect(completed).toBe(true);
  expect(context.user?.userId).toBe('staff-2');
  expect(context.loading).toBe(false);
  expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
    type: 'RESET', target: 'app-stack',
    payload: { index: 0, routes: [{ name: 'staff', state: { index: 0, routes: [{ name: 'dashboard' }] } }] },
  }));
  // The tracking effect still cleans up in the background after the switch.
  expect(stopDriverLocationUpdates).toHaveBeenCalledTimes(1);
});

it('clears history before returning a switched account to notification navigation', async () => {
  await mount();
  const target = { ...saved, validatedUser: { ...saved.validatedUser, userId: 'accounts-1', role: { code: 'accountant' } } };
  (requireFingerprintForVaultAccount as jest.Mock).mockResolvedValue({ allowed: true });
  (AuthService.switchAccount as jest.Mock).mockResolvedValue({ session: target });
  await act(async () => {
    await context.switchAccount('accounts-1');
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'RESET', target: 'app-stack',
      payload: { index: 0, routes: [{ name: 'accounts', state: { index: 0, routes: [{ name: 'dashboard' }] } }] },
    }));
  });
});

it('leaves navigation untouched after a failed or cancelled account switch', async () => {
  await mount();
  (requireFingerprintForVaultAccount as jest.Mock).mockResolvedValueOnce({ allowed: false });
  await act(async () => { await context.switchAccount('other-account'); });
  (requireFingerprintForVaultAccount as jest.Mock).mockResolvedValueOnce({ allowed: true });
  (AuthService.switchAccount as jest.Mock).mockResolvedValueOnce({ error: 'Unavailable' });
  await act(async () => { await context.switchAccount('other-account'); });
  expect(mockDispatch).not.toHaveBeenCalled();
});

it('drops the old portal history when switching profiles under the same login', async () => {
  await mount();
  const payload = { activeContextId: 'parent-profile', activeContext: { id: 'parent-profile' }, groups: [], total: 1 };
  (switchPortalContextApi as jest.Mock).mockResolvedValue(payload);
  (AuthService.applyPortalContext as jest.Mock).mockResolvedValue({
    ...saved, validatedUser: { ...saved.validatedUser, role: { code: 'parent' } },
  });
  await act(async () => { await context.switchPortalContext('parent-profile'); });
  expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
    type: 'RESET', target: 'app-stack',
    payload: { index: 0, routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'home' }] } }] },
  }));
});

it('preserves deep-link history during ordinary session restoration and refresh', async () => {
  await mount();
  authEvent('TOKEN_REFRESHED', saved.supabaseSession);
  await tick();
  expect(mockDispatch).not.toHaveBeenCalled();
});

it.each(['password', 'QR'])('drops old history after a successful %s login', async method => {
  await mount();
  (AuthService.signIn as jest.Mock).mockResolvedValue({ session: saved });
  (AuthService.signInWithQr as jest.Mock).mockResolvedValue({ session: saved });
  await act(async () => {
    if (method === 'password') await context.signIn('staff@example.test', 'password');
    else await context.signInWithQr('qr-payload');
  });
  expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'RESET', target: 'app-stack' }));
});

it('completes staff password sign-in while session metadata storage is stalled', async () => {
  (AuthService.getSession as jest.Mock).mockResolvedValue(null);
  (AuthService.signIn as jest.Mock).mockResolvedValue({ session: saved });
  (SessionPolicy.startSession as jest.Mock).mockReturnValue(new Promise(() => {}));
  await mount();
  let result: Awaited<ReturnType<typeof context.signIn>> | undefined;
  await act(async () => {
    void context.signIn('staff@example.test', 'password').then((value) => { result = value; });
  });
  expect(result?.session).toBe(saved);
  expect(context.user?.role.code).toBe('staff');
  expect(context.loading).toBe(false);
});

it('keeps the login form available for progress feedback and credential errors', async () => {
  (AuthService.getSession as jest.Mock).mockResolvedValue(null);
  let rejectCredentials!: (value: { error: string }) => void;
  (AuthService.signIn as jest.Mock).mockReturnValue(new Promise((resolve) => { rejectCredentials = resolve; }));
  await mount();
  let result: ReturnType<typeof context.signIn>;
  await act(async () => { result = context.signIn('staff@example.test', 'bad-password'); });
  expect(context.loading).toBe(false);
  expect(context.user).toBeNull();
  await act(async () => {
    rejectCredentials({ error: 'Invalid credentials' });
    await expect(result).resolves.toEqual({ error: 'Invalid credentials' });
  });
  expect(mockDispatch).not.toHaveBeenCalled();
});

it('waits for driver tracking to stop before changing the live account', async () => {
  const driver = { ...saved, validatedUser: { ...saved.validatedUser, role: { code: 'driver' } } };
  (AuthService.getSession as jest.Mock).mockResolvedValue(driver);
  (AuthService.restorePersistedSession as jest.Mock).mockResolvedValue(driver);
  await mount();
  (requireFingerprintForVaultAccount as jest.Mock).mockResolvedValue({ allowed: true });
  let stop!: () => void;
  (stopDriverLocationUpdates as jest.Mock).mockReturnValue(new Promise<void>((resolve) => { stop = resolve; }));
  (AuthService.switchAccount as jest.Mock).mockResolvedValue({ session: saved });
  let switching: ReturnType<typeof context.switchAccount>;
  await act(async () => { switching = context.switchAccount('staff-1'); });
  expect(AuthService.switchAccount).not.toHaveBeenCalled();
  await act(async () => { stop(); await switching; });
  expect(AuthService.switchAccount).toHaveBeenCalledWith('staff-1');
});

it('adopts a recovered session silently after the dashboard is available', async () => {
  let finish!: (value: typeof saved) => void;
  (AuthService.restorePersistedSession as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  await mount();
  expect(context.loading).toBe(false);
  expect(context.authChecked).toBe(true);
  const renewed = { ...saved, supabaseSession: { ...saved.supabaseSession, access_token: 'renewed' } };
  await act(async () => { finish(renewed); });
  expect(context.session).toBe(renewed);
  expect(context.loading).toBe(false);
});

it('does not restore an old account after signing out during background recovery', async () => {
  let finish!: (value: typeof saved) => void;
  (AuthService.restorePersistedSession as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  await mount();
  await act(async () => { await context.signOutKeepAccount(); });
  await act(async () => { finish(saved); });
  expect(context.user).toBeNull();
  expect(AuthService.refreshSession).not.toHaveBeenCalled();
});

it('does not overwrite a switched account with a late startup restore', async () => {
  let finish!: (value: typeof saved) => void;
  (AuthService.restorePersistedSession as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  await mount();
  const target = { ...saved, validatedUser: { ...saved.validatedUser, userId: 'staff-2' } };
  (requireFingerprintForVaultAccount as jest.Mock).mockResolvedValue({ allowed: true });
  (AuthService.switchAccount as jest.Mock).mockResolvedValue({ session: target });
  await act(async () => { await context.switchAccount('staff-2'); });
  await act(async () => { finish(saved); });
  expect(context.user?.userId).toBe('staff-2');
});
