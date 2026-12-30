/* eslint-disable import/first */
jest.mock('../constants/school', () => ({ SCHOOL_ID: 12, API_URL: 'https://pilot.invalid/api/v1' }));
jest.mock('../components/CustomAlert', () => ({ showAlert: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })) }));
jest.mock('./supabaseConfig', () => ({ supabase: { auth: { getSession: jest.fn(), refreshSession: jest.fn() } } }));
jest.mock('./deviceId', () => ({ getOrCreateDeviceId: jest.fn(async () => 'installation-1') }));
jest.mock('./activeContextStore', () => ({ getActiveContextId: jest.fn(async () => 'outgoing-context') }));
jest.mock('./staffBiometricService', () => ({ staffBiometricService: {
  getStoredRegistration: jest.fn(async () => ({ devicePublicKey: 'device-key', keyAlias: 'alias' })),
} }));

import { api, registerSessionRecoveryCallback } from './apiClient';
import { supabase } from './supabaseConfig';
import { getActiveContextId } from './activeContextStore';
const fetchMock = global.fetch as jest.Mock;
const options = { headers: { Authorization: 'Bearer target-token' }, omitAuth: true, silent: true };
beforeEach(() => {
  jest.clearAllMocks();
  (supabase.auth.getSession as jest.Mock).mockReset();
});

it('validates the target directly without waiting for the live auth lock or sending the outgoing portal context', async () => {
  (supabase.auth.getSession as jest.Mock).mockImplementation(() => new Promise(() => {}));
  fetchMock.mockResolvedValue({
    ok: true, status: 200, headers: { get: () => null },
    json: async () => ({ success: true, school_id: 12, data: { userId: 'target' } }),
  });
  await expect(api.post('/auth/validate-school-user', {}, options)).resolves.toEqual({ userId: 'target' });
  const [url, request] = fetchMock.mock.calls[0];
  expect(url).toBe('https://pilot.invalid/api/v1/auth/validate-school-user');
  expect(request.headers.Authorization).toBe('Bearer target-token');
  expect(request.headers['X-Device-Id']).toBe('installation-1');
  expect(request.headers['X-Device-Public-Key']).toBe('device-key');
  expect(request.headers['X-Active-Context']).toBeUndefined();
  expect(JSON.parse(request.body).school_id).toBe('12');
  expect(getActiveContextId).not.toHaveBeenCalled();
  expect(supabase.auth.getSession).not.toHaveBeenCalled();
});

it.each([401, 403])('returns a target validation failure (%s) without recovering the outgoing account', async (status) => {
  fetchMock.mockResolvedValue({
    ok: false, status, headers: { get: () => null },
    json: async () => ({ error: 'Target rejected', code: 'ACCOUNT_NOT_ACTIVE' }),
  });
  await expect(api.post('/auth/validate-school-user', {}, options)).rejects.toMatchObject({ statusCode: status });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(supabase.auth.getSession).not.toHaveBeenCalled();
  expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
});

it.each(['/attendance/v2/status/today', '/attendance/staff/me'])('keeps overlapping staff reads separate for %s', async path => {
  const session = (id: string) => ({ data: { session: {
    access_token: id, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id },
  } } });
  (supabase.auth.getSession as jest.Mock).mockResolvedValueOnce(session('a')).mockResolvedValueOnce(session('b'));
  fetchMock.mockImplementation(async (_url, request) => ({
    ok: true, status: 200, headers: { get: () => null },
    json: async () => ({ success: true, school_id: 12, data: { account: request.headers.Authorization } }),
  }));
  const results = await Promise.all([api.get(path), api.get(path)]);
  expect(results).toEqual([{ account: 'Bearer a' }, { account: 'Bearer b' }]);
});

it('holds cold-start dashboard requests behind shared session recovery without blocking the UI', async () => {
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: null } });
  let finish!: (session: any) => void;
  const recover = jest.fn(() => new Promise<any>((resolve) => { finish = resolve; }));
  registerSessionRecoveryCallback(recover);
  fetchMock.mockResolvedValue({
    ok: true, status: 200, headers: { get: () => null },
    json: async () => ({ success: true, school_id: 12, data: { ready: true } }),
  });
  const first = api.get('/dashboard/startup-metrics', undefined, { silent: true });
  const second = api.get('/dashboard/startup-notices', undefined, { silent: true });
  // Both requests can wait asynchronously while the cached dashboard renders.
  await Promise.resolve();
  await Promise.resolve();
  expect(recover).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
  finish({ access_token: 'restored-token', refresh_token: 'refresh', expires_at: Date.now() / 1000 + 3600, user: { id: 'staff-1' } });
  await expect(Promise.all([first, second])).resolves.toEqual([{ ready: true }, { ready: true }]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  for (const [, request] of fetchMock.mock.calls) {
    expect(request.headers.Authorization).toBe('Bearer restored-token');
  }
});
