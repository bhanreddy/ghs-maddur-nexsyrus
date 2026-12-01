/* eslint-disable import/first, @typescript-eslint/no-require-imports */
jest.mock('../constants/school', () => ({
  SCHOOL_ID: 12,
  SCHOOL_NAME: 'Test School',
}));

jest.mock('./secureTokenStore', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    SecureTokenStore: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: jest.fn(async (key: string) => {
        store.delete(key);
      }),
    },
  };
});

jest.mock('./supabaseConfig', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      verifyOtp: jest.fn(),
      signInWithPassword: jest.fn(),
      updateUser: jest.fn(),
      refreshSession: jest.fn(),
      signOut: jest.fn(async () => {}),
      setSession: jest.fn(),
    },
  },
}));

jest.mock('./apiClient', () => {
  class APIError extends Error {
    statusCode?: number;
    code?: string;
    constructor(message: string, statusCode?: number, code?: string) {
      super(message);
      this.statusCode = statusCode;
      this.code = code;
    }
  }
  return {
    APIError,
    api: { post: jest.fn() },
    registerSessionRecoveryCallback: jest.fn(),
  };
});

jest.mock('./accountVault', () => ({
  addAccount: jest.fn(async () => {}),
  buildVaultAccount: jest.fn((session) => session),
  getBackupRefreshTokenForUser: jest.fn(async () => null),
  getLoginRecoveryCredential: jest.fn(async () => null),
  saveLoginRecoveryCredential: jest.fn(async () => {}),
  removeLoginRecoveryCredential: jest.fn(async () => {}),
  getQrRecoveryCredential: jest.fn(async () => null),
  saveQrRecoveryCredential: jest.fn(async () => {}),
  removeQrRecoveryCredential: jest.fn(async () => {}),
  listAccounts: jest.fn(async () => []),
  getActiveAccountId: jest.fn(async () => null),
  setActiveAccountId: jest.fn(async () => {}),
}));

jest.mock('./pushFanout', () => ({
  refreshAccessTokenStandalone: jest.fn(async () => null),
}));

jest.mock('./contextService', () => ({ fetchPortalContexts: jest.fn() }));

import { AuthService, isInternalSessionSwap } from './authService';
import { Platform } from 'react-native';

const { supabase } = require('./supabaseConfig');
const { api, APIError } = require('./apiClient');
const secureTokenStore = require('./secureTokenStore');
const accountVault = require('./accountVault');
const recoverApiSession = require('./apiClient').registerSessionRecoveryCallback.mock.calls[0][0];
const { fetchPortalContexts } = require('./contextService');

function savedSession() {
  return {
    supabaseSession: {
      access_token: 'old-access',
      refresh_token: 'old-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'user-1', email: 'admin@example.com' },
    },
    validatedUser: {
      userId: 'user-1',
      schoolId: 12,
      role: { code: 'admin' },
    },
    tokenExpiresAt: Date.now() + 3_600_000,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchPortalContexts.mockReset();
  secureTokenStore.__store.clear();
  supabase.auth.signOut.mockResolvedValue({});
  accountVault.getLoginRecoveryCredential.mockResolvedValue(null);
  accountVault.getQrRecoveryCredential.mockResolvedValue(null);
  supabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
});

describe('AuthService security boundaries', () => {
  it('signs out only this device rather than all of the family or staff devices', async () => {
    secureTokenStore.__store.set('auth_session', JSON.stringify(savedSession()));
    await AuthService.signOut();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(secureTokenStore.__store.has('auth_session')).toBe(false);
  });

  it.each(['staff', 'teacher', 'principal', 'student', 'parent', 'accountant', 'admin'])(
    'preserves the %s login and rotated tokens on an ordinary access restriction', async (role) => {
      const prior = savedSession();
      prior.validatedUser.role.code = role;
      secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
      const rotated = { ...prior.supabaseSession, access_token: 'rotated-access', refresh_token: 'rotated-refresh' };
      supabase.auth.refreshSession.mockResolvedValue({ data: { session: rotated }, error: null });
      api.post.mockRejectedValue(new APIError('Access restricted to school hours', 403, 'OUT_OF_HOURS_NO_ACCESS'));
      const result = await AuthService.refreshSession();
      expect(result?.validatedUser.role.code).toBe(role);
      expect(JSON.parse(secureTokenStore.__store.get('auth_session')).supabaseSession.refresh_token).toBe('rotated-refresh');
      expect(supabase.auth.signOut).not.toHaveBeenCalled();
    }
  );

  it('reuses a fresh live token and reloads server profile references when the app resumes', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({ data: { session: prior.supabaseSession }, error: null });
    api.post.mockResolvedValue(prior.validatedUser);
    await expect(AuthService.refreshSession({ force: false })).resolves.toEqual(expect.objectContaining({
      supabaseSession: prior.supabaseSession, validatedUser: prior.validatedUser,
    }));
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledWith('/auth/validate-school-user', {}, expect.objectContaining({ silent: true }));
  });

  it('reuses the latest token for a delayed 401 from an older request', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    const latest = { ...prior.supabaseSession, access_token: 'already-rotated-access', refresh_token: 'already-rotated-refresh' };
    supabase.auth.getSession.mockResolvedValue({ data: { session: latest }, error: null });
    expect((await recoverApiSession('unauthorized', 'old-access'))?.access_token).toBe('already-rotated-access');
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
  });

  it('does not replay saved passwords when cold-start token restoration fails offline', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.setSession.mockResolvedValue({ data: { session: null }, error: { status: 503, message: 'Network request failed' } });
    accountVault.getLoginRecoveryCredential.mockResolvedValue({ email: 'admin@example.com', password: 'saved-secret' });
    await expect(AuthService.restorePersistedSession()).resolves.toBeNull();
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
    expect(secureTokenStore.__store.has('auth_session')).toBe(true);
  });

  it('persists rotated tokens when backend validation temporarily returns 401', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    const rotated = { ...prior.supabaseSession, refresh_token: 'latest-refresh' };
    supabase.auth.refreshSession.mockResolvedValue({ data: { session: rotated }, error: null });
    api.post.mockRejectedValue(new APIError('Not authenticated', 401));
    expect((await AuthService.refreshSession())?.supabaseSession.refresh_token).toBe('latest-refresh');
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('does not restore a login after explicit logout interrupts validation', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.refreshSession.mockResolvedValue({ data: { session: prior.supabaseSession }, error: null });
    let finishValidation!: (value: unknown) => void;
    let started!: () => void;
    const validationStarted = new Promise<void>((resolve) => { started = resolve; });
    api.post.mockImplementation(() => { started(); return new Promise((resolve) => { finishValidation = resolve; }); });
    const refresh = AuthService.refreshSession();
    await validationStarted;
    await AuthService.signOut();
    finishValidation(prior.validatedUser);
    await expect(refresh).resolves.toBeNull();
    expect(secureTokenStore.__store.has('auth_session')).toBe(false);
  });
  it('reauthenticates with the current password before changing it', async () => {
    supabase.auth.getSession.mockResolvedValue({
      data: {
        session: { user: { id: 'user-1', email: 'admin@example.com' } },
      },
    });
    (api.post as jest.Mock).mockResolvedValue({ success: true });

    await AuthService.changePassword('current-secret', 'new-secret');

    expect(api.post).toHaveBeenCalledWith(
      '/auth/change-password',
      {
        current_password: 'current-secret',
        new_password: 'new-secret',
      },
      { silent: true }
    );
    expect(accountVault.saveLoginRecoveryCredential).toHaveBeenCalledWith(
      'user-1',
      'admin@example.com',
      'new-secret'
    );
    expect(isInternalSessionSwap()).toBe(false);
  });

  it('does not update the password when current-password verification fails', async () => {
    supabase.auth.getSession.mockResolvedValue({
      data: {
        session: { user: { id: 'user-1', email: 'admin@example.com' } },
      },
    });
    (api.post as jest.Mock).mockRejectedValue(new Error('Current password is incorrect.'));

    await expect(
      AuthService.changePassword('wrong-secret', 'new-secret')
    ).rejects.toThrow('Current password is incorrect.');
    expect(accountVault.saveLoginRecoveryCredential).not.toHaveBeenCalled();
    expect(isInternalSessionSwap()).toBe(false);
  });

  it('clears cached authority after a confirmed backend 403', async () => {
    secureTokenStore.__store.set('auth_session', JSON.stringify(savedSession()));
    supabase.auth.refreshSession.mockResolvedValue({
      data: { session: savedSession().supabaseSession },
      error: null,
    });
    api.post.mockRejectedValue(new APIError('account_locked', 403, 'ACCOUNT_LOCKED'));

    await expect(AuthService.refreshSession()).resolves.toBeNull();
    expect(secureTokenStore.SecureTokenStore.removeItem).toHaveBeenCalledWith(
      'auth_session'
    );
    expect(supabase.auth.signOut).toHaveBeenCalled();
  });

  it('preserves cached identity when refresh rejection has no saved-login recovery', async () => {
    secureTokenStore.__store.set('auth_session', JSON.stringify(savedSession()));
    supabase.auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: {
        status: 400,
        code: 'refresh_token_not_found',
        message: 'Invalid Refresh Token',
      },
    });

    await expect(AuthService.refreshSession()).resolves.toBeNull();
    expect(secureTokenStore.SecureTokenStore.removeItem).not.toHaveBeenCalledWith(
      'auth_session'
    );
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('rebuilds a rejected refresh session with the Keystore-saved login', async () => {
    const prior = savedSession();
    const recoveredSupabaseSession = {
      ...prior.supabaseSession,
      access_token: 'recovered-access',
      refresh_token: 'recovered-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 7200,
    };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: {
        status: 400,
        code: 'refresh_token_not_found',
        message: 'Invalid Refresh Token',
      },
    });
    accountVault.getLoginRecoveryCredential.mockResolvedValue({
      email: 'admin@example.com',
      password: 'saved-secret',
      updatedAt: Date.now(),
    });
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: { session: recoveredSupabaseSession },
      error: null,
    });
    api.post.mockResolvedValue(prior.validatedUser);

    const recovered = await AuthService.refreshSession();

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'admin@example.com',
      password: 'saved-secret',
    });
    expect(recovered?.supabaseSession.access_token).toBe('recovered-access');
    expect(secureTokenStore.SecureTokenStore.setItem).toHaveBeenCalledWith(
      'auth_session',
      expect.stringContaining('recovered-access')
    );
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('returns an expired cached identity immediately for the boot hydrator', async () => {
    const expired = {
      ...savedSession(),
      tokenExpiresAt: Date.now() - 1000,
    };
    secureTokenStore.__store.set('auth_session', JSON.stringify(expired));

    await expect(AuthService.getSession()).resolves.toEqual(expired);
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
    expect(supabase.auth.setSession).not.toHaveBeenCalled();
  });

  it('rehydrates a missing live client from the persisted Android session', async () => {
    const prior = savedSession();
    const hydratedSupabaseSession = {
      ...prior.supabaseSession,
      access_token: 'hydrated-access',
      refresh_token: 'hydrated-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 7200,
    };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.auth.setSession.mockResolvedValue({
      data: {
        user: hydratedSupabaseSession.user,
        session: hydratedSupabaseSession,
      },
      error: null,
    });

    const restored = await AuthService.restorePersistedSession();

    expect(supabase.auth.setSession).toHaveBeenCalledWith({
      access_token: 'old-access',
      refresh_token: 'old-refresh',
    });
    expect(restored?.supabaseSession.access_token).toBe('hydrated-access');
    expect(secureTokenStore.SecureTokenStore.setItem).toHaveBeenCalledWith(
      'auth_session',
      expect.stringContaining('hydrated-refresh')
    );
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
    expect(isInternalSessionSwap()).toBe(false);
  });

  it('uses the saved web login when reload tokens are no longer accepted', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const prior = savedSession();
    const recoveredSupabaseSession = {
      ...prior.supabaseSession,
      access_token: 'cold-start-recovered-access',
      refresh_token: 'cold-start-recovered-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 7200,
    };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.auth.setSession.mockResolvedValue({
      data: { user: null, session: null },
      error: {
        status: 400,
        code: 'refresh_token_not_found',
        message: 'Invalid Refresh Token',
      },
    });
    accountVault.getLoginRecoveryCredential.mockResolvedValue({
      email: 'admin@example.com',
      password: 'saved-secret',
      updatedAt: Date.now(),
    });
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {
        user: recoveredSupabaseSession.user,
        session: recoveredSupabaseSession,
      },
      error: null,
    });

    const restored = await AuthService.restorePersistedSession();

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'admin@example.com',
      password: 'saved-secret',
    });
    expect(restored?.supabaseSession.access_token).toBe(
      'cold-start-recovered-access'
    );
    expect(secureTokenStore.SecureTokenStore.removeItem).not.toHaveBeenCalledWith(
      'auth_session'
    );
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
    expect(isInternalSessionSwap()).toBe(false);
  });

  it('single-flights concurrent cold-start repair requests', async () => {
    const prior = savedSession();
    const hydratedSupabaseSession = {
      ...prior.supabaseSession,
      access_token: 'single-flight-access',
      refresh_token: 'single-flight-refresh',
    };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.auth.setSession.mockResolvedValue({
      data: {
        user: hydratedSupabaseSession.user,
        session: hydratedSupabaseSession,
      },
      error: null,
    });

    const [first, second] = await Promise.all([
      AuthService.restorePersistedSession(),
      AuthService.restorePersistedSession(),
    ]);

    expect(first?.supabaseSession.access_token).toBe('single-flight-access');
    expect(second?.supabaseSession.access_token).toBe('single-flight-access');
    expect(supabase.auth.getSession).toHaveBeenCalledTimes(1);
    expect(supabase.auth.setSession).toHaveBeenCalledTimes(1);
  });

  it('adopts an SDK-refreshed token without rotating it a second time', async () => {
    const prior = savedSession();
    const sdkRefreshed = {
      ...prior.supabaseSession,
      access_token: 'sdk-refreshed-access',
      refresh_token: 'sdk-refreshed-refresh',
      user: { id: 'user-1', email: 'admin@example.com' },
    };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));

    const adopted = await AuthService.adoptRefreshedSession(
      sdkRefreshed as any
    );

    expect(adopted?.supabaseSession.access_token).toBe(
      'sdk-refreshed-access'
    );
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
    expect(secureTokenStore.SecureTokenStore.setItem).toHaveBeenCalledWith(
      'auth_session',
      expect.stringContaining('sdk-refreshed-refresh')
    );
  });
});


describe('profile photo persistence', () => {
  it('preserves the cached profile when an online metadata refresh fails', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({ data: { session: prior.supabaseSession }, error: null });
    api.post.mockRejectedValueOnce(new Error('offline'));
    expect(await AuthService.refreshSession({ force: false })).toEqual(prior);
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
  });

  it('replaces a cached Supabase photo with the current R2 photo on resume without rotating tokens', async () => {
    const prior = { ...savedSession(), validatedUser: { ...savedSession().validatedUser, photoUrl: 'https://school.supabase.co/old.jpg' } };
    const photoUrl = 'https://images.example/12/person/version.jpg';
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({ data: { session: prior.supabaseSession }, error: null });
    api.post.mockResolvedValue({ ...prior.validatedUser, photoUrl });
    const updated = await AuthService.refreshSession({ force: false });
    expect(updated?.validatedUser.photoUrl).toBe(photoUrl);
    expect(updated?.supabaseSession).toEqual(prior.supabaseSession);
    expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
  });

  it('preserves a later local photo removal and rotated tokens while profile revalidation is in flight', async () => {
    const prior = { ...savedSession(), validatedUser: { ...savedSession().validatedUser, photoUrl: 'https://source/old.jpg' } };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({ data: { session: prior.supabaseSession }, error: null });
    api.post.mockImplementationOnce(async () => {
      secureTokenStore.__store.set('auth_session', JSON.stringify({ ...prior, validatedUser: { ...prior.validatedUser, photoUrl: null }, supabaseSession: { ...prior.supabaseSession, access_token: 'rotated-access', refresh_token: 'rotated-refresh' } }));
      return { ...prior.validatedUser, photoUrl: 'https://images.example/stale.jpg' };
    });
    const updated = await AuthService.refreshSession({ force: false });
    expect(updated?.validatedUser.photoUrl).toBeNull();
    expect(updated?.supabaseSession.refresh_token).toBe('rotated-refresh');
  });

  it('ignores profile responses that arrive after the active account changes', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    supabase.auth.getSession.mockResolvedValue({ data: { session: prior.supabaseSession }, error: null });
    api.post.mockImplementationOnce(async () => {
      secureTokenStore.__store.set('auth_session', JSON.stringify({ ...prior, validatedUser: { ...prior.validatedUser, userId: 'other-user' } }));
      return { ...prior.validatedUser, photoUrl: 'https://images.example/wrong-account.jpg' };
    });
    expect(await AuthService.refreshSession({ force: false })).toBeNull();
    expect(JSON.parse(secureTokenStore.__store.get('auth_session')).validatedUser.userId).toBe('other-user');
  });

  it('keeps refreshed tokens when contexts reload during a token refresh', async () => {
    const prior = savedSession();
    const refreshed = { ...prior, supabaseSession: { ...prior.supabaseSession, access_token: 'new-access', refresh_token: 'new-refresh' } };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    fetchPortalContexts.mockImplementation(async () => {
      secureTokenStore.__store.set('auth_session', JSON.stringify(refreshed));
      return { activeContextId: null, activeContext: null, groups: [], total: 0 };
    });
    const updated = await AuthService.updateActivePhotoUrl('https://avatars.example/new.jpg');
    expect(updated?.supabaseSession).toEqual(refreshed.supabaseSession);
    expect(JSON.parse(secureTokenStore.__store.get('auth_session')).supabaseSession).toEqual(refreshed.supabaseSession);
  });

  it('does not write the old photo into a different account after an account switch', async () => {
    const prior = savedSession();
    const switched = { ...prior, validatedUser: { ...prior.validatedUser, userId: 'user-2' }, supabaseSession: { ...prior.supabaseSession, user: { id: 'user-2' } } };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    fetchPortalContexts.mockImplementation(async () => {
      secureTokenStore.__store.set('auth_session', JSON.stringify(switched));
      return { activeContextId: null, activeContext: null, groups: [], total: 0 };
    });
    expect(await AuthService.updateActivePhotoUrl('https://avatars.example/old-account.jpg')).toBeNull();
    expect(JSON.parse(secureTokenStore.__store.get('auth_session'))).toEqual(switched);
    expect(accountVault.addAccount).not.toHaveBeenCalled();
  });

  it('persists the R2 photo and refreshed guardian contexts without changing auth tokens', async () => {
    const prior = savedSession();
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    const contexts = {
      activeContextId: 'staff', activeContext: null, total: 2,
      groups: [{ label: 'Children', portal_type: 'student', contexts: [
        { id: 'child', photo_url: 'https://avatars.example/child.jpg', source: 'guardian_link' },
      ] }],
    };
    fetchPortalContexts.mockResolvedValue(contexts);
    const photoUrl = 'https://avatars.example/staff/version.jpg';
    const updated = await AuthService.updateActivePhotoUrl(photoUrl);
    expect(updated?.validatedUser.photoUrl).toBe(photoUrl);
    expect(updated?.validatedUser.portalContexts).toEqual(contexts);
    expect(updated?.supabaseSession).toEqual(prior.supabaseSession);
    expect(JSON.parse(secureTokenStore.__store.get('auth_session')).validatedUser.portalContexts).toEqual(contexts);
    expect(accountVault.addAccount).toHaveBeenCalledWith(updated);
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('persists successful removal even when refreshing contexts temporarily fails', async () => {
    const prior = { ...savedSession(), validatedUser: { ...savedSession().validatedUser, photoUrl: 'https://avatars.example/old.jpg', portalContexts: { activeContextId: null, activeContext: null, groups: [], total: 0 } } };
    secureTokenStore.__store.set('auth_session', JSON.stringify(prior));
    fetchPortalContexts.mockRejectedValue(new Error('offline'));
    const updated = await AuthService.updateActivePhotoUrl(null);
    expect(updated?.validatedUser.photoUrl).toBeNull();
    expect(updated?.validatedUser.portalContexts).toEqual(prior.validatedUser.portalContexts);
    expect(updated?.supabaseSession).toEqual(prior.supabaseSession);
    expect(JSON.parse(secureTokenStore.__store.get('auth_session')).validatedUser.photoUrl).toBeNull();
  });
});
