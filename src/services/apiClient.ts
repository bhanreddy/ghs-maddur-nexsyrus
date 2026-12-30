import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as SecureStore from 'expo-secure-store';
import type { Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { showAlert } from '../components/CustomAlert';
import { sharedApp, activeScope } from '../config/schoolScope';
import { API_URL, SCHOOL_ID } from '../constants/school';
import { supabase } from './supabaseConfig';
import { getOrCreateDeviceId } from './deviceId';
import { getActiveContextId } from './activeContextStore';
import { clearStaffPortalSession, getStaffPortalSession, shouldAttachStaffPortalHeader } from './staffPortalSession';
import { staffBiometricService } from './staffBiometricService';
import * as Crypto from 'expo-crypto';

/**
 * Cross-platform error alert — always uses the illustrated CustomAlert popup.
 */
function alertFn(title: string, message: string) {
  showAlert({ type: 'error', title, message });
}

// ─── Transient alert suppression during account / portal switches ─────────────
// When switching accounts, the outgoing portal's role-specific screens are still
// mounted+focused at the moment the live session flips to the incoming account.
// Their in-flight/re-triggered queries (e.g. a staff screen's /attendance/staff/me)
// briefly run under the NEW identity and get a cross-role 4xx (404 "Staff profile
// not found", 403, etc.). Those are expected, harmless churn — the destination
// screen refetches correctly — but without this they pop a blocking error dialog
// over the freshly-loaded home. During a short switch window we downgrade such
// requests to silent: the APIError still throws (callers keep their existing data),
// we just don't alarm the user with a dialog for a switch we initiated.
let suppressTransientAlertsUntil = 0;

/** Silence blocking API error dialogs for `ms` while an account/portal switch settles. */
export function suppressTransientApiAlerts(ms = 2500) {
  suppressTransientAlertsUntil = Math.max(suppressTransientAlertsUntil, Date.now() + ms);
}

function transientAlertsSuppressed() {
  return Date.now() < suppressTransientAlertsUntil;
}

/** school_id for all API requests — from build-time env. Never hardcode. */
function checkScope(scope: typeof activeScope, authId?: string) {
  if (sharedApp && (scope !== activeScope || (authId && authId !== scope.userId))) {
    throw new APIError('Account changed. Please refresh.', 409);
  }
}

export const getApiBaseUrl = () => {
  const url = API_URL.trim();
  // Web browser: ensure we use localhost (not Android emulator address)
  if (Platform.OS === 'web') {
    return url.replace(/10\.0\.2\.2/g, 'localhost').replace(/10\.0\.3\.2/g, 'localhost');
  }
  // Android emulator: 10.0.2.2 reaches the host machine. Both localhost and
  // 127.0.0.1 point at the emulator itself, so rewrite them.
  if (Platform.OS === 'android') {
    return url.replace(/localhost|127\.0\.0\.1/g, '10.0.2.2');
  }
  return url;
};

export const API_BASE_URL = getApiBaseUrl();

const TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const EXPIRY_SKEW_SECONDS = 60;

// ── Token storage helpers ──────────────────────────────────────────────
// Use SecureStore for tokens to guarantee encryption on device.
// Limits are respected since JWT tokens generally won't exceed SecureStore's 2048-byte limit across most identities.
async function tokenGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}
async function tokenSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
}
async function tokenDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(key);
  } else {
    await SecureStore.deleteItemAsync(key).catch(() => { });
  }
}

// Token management
export async function getAccessToken(): Promise<string | null> {
  return await tokenGet(TOKEN_KEY);
}

export async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
  await tokenSet(TOKEN_KEY, accessToken);
  await tokenSet(REFRESH_TOKEN_KEY, refreshToken);
}

export async function clearTokens(): Promise<void> {
  clearStaffPortalSession();
  await tokenDelete(TOKEN_KEY);
  await tokenDelete(REFRESH_TOKEN_KEY);
  // Also clear additional auth fields
  await tokenDelete('user_id').catch(() => { });
  await tokenDelete('user_role').catch(() => { });
  await tokenDelete('session_expiry').catch(() => { });
}

export type SessionRecoveryReason = 'missing' | 'expired' | 'unauthorized';
type SessionRecoveryCallback = (
  reason: SessionRecoveryReason,
  rejectedAccessToken?: string,
) => Promise<Session | null>;
let sessionRecoveryCallback: SessionRecoveryCallback | null = null;
let recoveryPromise: Promise<Session | null> | null = null;

/**
 * AuthService registers the one recovery pipeline here. This avoids a circular
 * import while ensuring API 401s use the same refresh-token + saved-credential
 * single flight as cold start and foreground recovery.
 */
export const registerSessionRecoveryCallback = (
  fn: SessionRecoveryCallback
) => {
  sessionRecoveryCallback = fn;
};

async function attemptSessionRecovery(
  reason: SessionRecoveryReason,
  rejectedAccessToken?: string,
): Promise<Session | null> {
  if (recoveryPromise) return recoveryPromise;
  recoveryPromise = (async () => {
    if (sessionRecoveryCallback) return sessionRecoveryCallback(reason, rejectedAccessToken);
    const { data, error } = await supabase.auth.refreshSession();
    return error ? null : data.session;
  })().finally(() => {
    recoveryPromise = null;
  });
  return recoveryPromise;
}

function canRecoverAuthForEndpoint(endpoint: string): boolean {
  return !(
    endpoint.includes('/login') ||
    endpoint.includes('/refresh') ||
    endpoint.includes('/auth/validate-school-user')
  );
}

const MAX_TRANSIENT_READ_RETRIES = 4;
const MAX_WEB_NETWORK_READ_RETRIES = 1;
// A gateway timeout has already consumed about 20 seconds. Retrying it four
// times turns one dashboard load into a two-minute retry storm, so allow only
// one immediate retry and defer longer Retry-After windows to the query hooks.
const MAX_GATEWAY_READ_RETRIES = 1;
const MAX_INLINE_RETRY_AFTER_MS = 5000;

// These 503s mean a feature is not wired up yet. Retrying them only spams the
// backend; the response will not change until env/config is updated.
const NON_TRANSIENT_UNAVAILABLE_CODES = new Set([
  'BILLING_NOT_CONFIGURED',
  'CLUSTER_NOT_CONFIGURED',
  'PHONEPE_NOT_CONFIGURED',
]);

function transientRetryDelay(attempt: number): number {
  return Math.min(500 * Math.pow(2, attempt), 5000);
}

async function waitForNetworkRestore(timeoutMs = 10000): Promise<void> {
  const current = await NetInfo.fetch().catch(() => null);
  if (current?.isConnected && current.isInternetReachable !== false) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe = () => {};
    const finish = () => {
      if (settled) return;
      settled = true;
      unsubscribe();
      if (timer) clearTimeout(timer);
      resolve();
    };
    unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) finish();
    });
    timer = setTimeout(finish, timeoutMs);
  });
}

// In-flight GET deduplication — identical concurrent GETs share one network call
const inflightGets = new Map<string, Promise<unknown>>();

// API Error class
export class APIError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public errors?: Record<string, string[]>,
    public requestId?: string,
    public code?: string) {
    super(message);
    this.name = 'APIError';
  }

  // Compatibility getter
  get status() {
    return this.statusCode;
  }
}

// Generic API request function
export interface APIOptions extends RequestInit {
  transportIdentity?: { authUserId: string; contextId: string | null };
  silent?: boolean;
  /**
   * Kept for call-site compatibility. Active portal context is now attached to
   * every authenticated API request, so switching roles changes both the UI
   * and the server-side authorization scope.
   */
  sendActiveContext?: boolean;
  _isRetry?: boolean;
  _scope?: typeof activeScope;
  _retryCount?: number; // tracks 503 / 429 retry attempts
  _multipart?: boolean;
  /** Request timeout in ms (default 60000). Use longer values for bulk uploads. */
  timeoutMs?: number;
  /** Disable inline retries when a user is waiting on a time-sensitive upload. */
  retryRateLimit?: boolean;
  /** Frozen delegated staff target for retries and GET de-duplication. */
  _staffPortalId?: string;
  /** Public endpoint: never attach or recover a persisted Supabase session. */
  omitAuth?: boolean;
}

/**
 * Endpoints are relative to API_BASE_URL, which already includes `/api/v1`.
 * Call sites that pass `/api/v1/...` would otherwise hit `/api/v1/api/v1/...`.
 */
export function normalizeApiEndpoint(endpoint: string, baseUrl: string = API_BASE_URL): string {
  const trimmedBase = baseUrl.replace(/\/+$/, '');
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (!trimmedBase.endsWith('/api/v1')) return path;
  if (path === '/api/v1' || path.startsWith('/api/v1/')) {
    const stripped = path.slice('/api/v1'.length);
    return stripped.startsWith('/') ? stripped : `/${stripped}`;
  }
  return path;
}

function buildGetDedupeKey(endpoint: string, method: string, staffPortalId?: string): string | null {
  if (method !== 'GET') return null;
  // These responses depend on the signed-in teacher. A second account must fetch its own scope.
  const path = endpoint.split('?')[0];
  if (path === '/attendance/v2/status/today' || path === '/attendance/staff/me') return null;
  if (path === '/curriculum/lesson-rescues' || path === '/curriculum/lesson-rescues/actions' ||
      path === '/curriculum/class-votes' || path === '/curriculum/class-votes/pilot' || path.startsWith('/curriculum/class-votes/pilot/') || path === '/curriculum/textbook-deliveries' || path.startsWith('/curriculum/published/page-links/') ||
      /^\/academics\/(context|staff\/overview|curriculum\/effective|plans\/[^/]+\/recovery)$/.test(path)) return null;
  const sep = endpoint.includes('?') ? '&' : '?';
  const finalEndpoint = `${endpoint}${sep}school_id=${encodeURIComponent(String(SCHOOL_ID))}`;
  return `GET:${activeScope.revision}:${API_BASE_URL}${finalEndpoint}:staff=${staffPortalId || 'self'}`;
}

export async function apiRequest<T>(
  endpoint: string,
  options: APIOptions = {})
  : Promise<T> {
  endpoint = normalizeApiEndpoint(endpoint);
  const method = (options.method || 'GET').toUpperCase();
  const staffPortalId = options._staffPortalId
    ?? (shouldAttachStaffPortalHeader(endpoint) ? getStaffPortalSession().staffId : undefined);
  const frozenOptions = staffPortalId && !options._staffPortalId
    ? { ...options, _staffPortalId: staffPortalId }
    : options;
  const retryCount = options._retryCount ?? 0;
  const baseDedupeKey = !options._isRetry && retryCount === 0
    ? buildGetDedupeKey(endpoint, method, staffPortalId)
    : null;
  const dedupeKey = baseDedupeKey && options.transportIdentity
    ? `${baseDedupeKey}:identity=${JSON.stringify(options.transportIdentity)}`
    : baseDedupeKey;

  if (dedupeKey) {
    const existing = inflightGets.get(dedupeKey);
    if (existing) return existing as Promise<T>;
  }

  const promise = apiRequestInner<T>(endpoint, { ...frozenOptions, _scope: options._scope ?? activeScope });
  if (dedupeKey) {
    inflightGets.set(dedupeKey, promise);
    // The cleanup runs off a SEPARATE chain from the `promise` we return. If the
    // request rejects (e.g. an expected 404 like "no class assigned"), this
    // branch would otherwise surface as an *unhandled* rejection — a dev-only
    // redbox — even when the real caller catches the error on the returned
    // `promise`. The trailing .catch() neutralises only this internal branch;
    // the returned `promise` still rejects normally for callers to handle.
    promise
      .finally(() => {
        if (inflightGets.get(dedupeKey) === promise) inflightGets.delete(dedupeKey);
      })
      .catch(() => {});
  }
  return promise;
}

async function apiRequestInner<T>(
  endpoint: string,
  options: APIOptions = {})
  : Promise<T> {
  const { _scope = activeScope, transportIdentity, silent: rawSilent, sendActiveContext, _isRetry, _retryCount = 0, _multipart, timeoutMs = 60000,
    _staffPortalId, omitAuth = false, signal, retryRateLimit = true, ...fetchOptions } = options;
  // Suppress blocking error dialogs for transient cross-role failures while an
  // account/portal switch is settling (the request still runs and still throws).
  checkScope(_scope);
  const route = endpoint.split('?')[0];
  const verifying = sharedApp && route === '/auth/validate-school-user';
  const resolvingQr = sharedApp && route === '/auth/qr/resolve';
  if (sharedApp && !_scope.userId && !route.startsWith('/auth/') && !omitAuth) {
    throw new APIError('A verified school is required.', 403);
  }
  const silent = rawSilent || transientAlertsSuppressed();
  const isMultipart = _multipart === true;
  const liveSession = omitAuth ? null : (await supabase.auth.getSession()).data.session;
  let session = liveSession;
  const sessionExpiresSoon =
    !session?.expires_at ||
    session.expires_at <= Math.floor(Date.now() / 1000) + EXPIRY_SKEW_SECONDS;
  if (
    !omitAuth && sessionExpiresSoon &&
    !_isRetry &&
    canRecoverAuthForEndpoint(endpoint)
  ) {
    session = (
      await attemptSessionRecovery(session ? 'expired' : 'missing')
    ) ?? session;
  }
  if (transportIdentity && (session?.user.id !== transportIdentity.authUserId || await getActiveContextId() !== transportIdentity.contextId)) {
    throw new Error('Tracking identity changed');
  }
  const token = session?.access_token ?? null;

  if (__DEV__) {
    console.log(`[apiClient] ${fetchOptions.method || 'GET'} ${endpoint} — session: ${session ? 'YES' : 'NULL'}`);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    ...(fetchOptions.headers as Record<string, string>),
  };
  if (!isMultipart) {
    headers['Content-Type'] = 'application/json';
  }
  if (!headers['X-Request-Id'] && !headers['x-request-id']) {
    headers['X-Request-Id'] = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (_staffPortalId && !omitAuth) {
    headers['X-Staff-Portal-Id'] = _staffPortalId;
  }

  const method = (fetchOptions.method || 'GET').toUpperCase();

  // A portal switch changes the active server-side authorization scope, not
  // merely the screen shown by the app. Previously these headers were only
  // sent to /auth/contexts endpoints, so every subsequent portal request was
  // authorized with the role from the original login. That made switches such
  // as student → staff or driver → admin fail with access errors.
  //
  // Vault account switching uses a different JWT and clears this stored value,
  // so it remains isolated from the selected portal context.
  let deviceProofExpected = false;
  try {
    const deviceId = await getOrCreateDeviceId();
    if (deviceId) headers['X-Device-Id'] = deviceId;
    const activeContextId = omitAuth ? null : await getActiveContextId();
    if (activeContextId) headers['X-Active-Context'] = activeContextId;
    const reg = await staffBiometricService.getStoredRegistration();
    if (reg.devicePublicKey && reg.keyAlias) {
      const headerKey = reg.devicePublicKey.replace(/\r?\n/g, '\\n');
      headers['X-Device-Public-Key'] = headerKey;
      headers['X-Device-Session-Key'] = headerKey;
      const proofPath = endpoint.split('?')[0];
      if (proofPath === '/attendance/v2/challenge' || proofPath === '/attendance/v2/verify') {
        deviceProofExpected = true;
        const proofTimestamp = String(Date.now());
        const proofNonce = Crypto.randomUUID();
        const proofPayload = `staff-device-session:v1:${proofTimestamp}:${proofNonce}:${method}:${proofPath}`;
        headers['X-Device-Proof-Timestamp'] = proofTimestamp;
        headers['X-Device-Proof-Nonce'] = proofNonce;
        headers['X-Device-Proof'] = await staffBiometricService.signDeviceSession(proofPayload, reg.keyAlias);
      }
    }
  } catch {
    if (deviceProofExpected) {
      clearTimeout(timeoutId);
      throw new APIError(
        'This request could not be signed by the approved staff device. Please reopen the app or contact the administrator.',
        403,
        undefined,
        undefined,
        'DEVICE_PROOF_FAILED'
      );
    }
    // Context persistence is best-effort before a staff device is registered.
  }

  // Legacy routes carry school_id. Strict contracts already resolve school scope from the session.
  let finalEndpoint = endpoint;
  let finalBody = fetchOptions.body;

  const path = endpoint.split('?')[0];
  const tenantFromSession = verifying || resolvingQr || (sharedApp && !SCHOOL_ID) || path === '/curriculum/lesson-rescues' || path === '/curriculum/lesson-rescues/actions' ||
      path === '/curriculum/class-votes' || path === '/curriculum/class-votes/pilot' || path.startsWith('/curriculum/class-votes/pilot/') || path === '/curriculum/textbook-deliveries' || path.startsWith('/curriculum/published/page-links/') ||
    path.startsWith('/media/') || path.startsWith('/paperforge/') || path === '/intelligence/voice/transcribe';
  if (!tenantFromSession && (method === 'GET' || method === 'DELETE')) {
    const sep = endpoint.includes('?') ? '&' : '?';
    finalEndpoint = `${endpoint}${sep}school_id=${encodeURIComponent(String(SCHOOL_ID))}`;
  } else if (!tenantFromSession && isMultipart) {
    const sep = endpoint.includes('?') ? '&' : '?';
    finalEndpoint = `${endpoint}${sep}school_id=${encodeURIComponent(String(SCHOOL_ID))}`;
    if (fetchOptions.body instanceof FormData) {
      fetchOptions.body.append('school_id', String(SCHOOL_ID));
    }
    finalBody = fetchOptions.body;
  } else if (!tenantFromSession && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
    const parsed = fetchOptions.body ? JSON.parse(fetchOptions.body as string) : {};
    finalBody = JSON.stringify({ school_id: String(SCHOOL_ID), ...parsed });
  }

  const url = `${API_BASE_URL}${finalEndpoint}`;

  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  try {
    if (transportIdentity && (await getActiveContextId() !== transportIdentity.contextId || (await supabase.auth.getSession()).data.session?.user.id !== transportIdentity.authUserId)) throw new Error('Tracking identity changed');
    checkScope(_scope, verifying || resolvingQr ? undefined : session?.user?.id);
    const response = await fetch(url, {
      ...fetchOptions,
      body: finalBody,
      headers,
      // On web, `fetch` honours the browser HTTP cache by default, so a page
      // reload can serve a stale GET response instead of hitting the server.
      // Force `no-store` for reads so reloads always fetch the latest data.
      ...(Platform.OS === 'web' && (method === 'GET' || method === 'DELETE')
        ? { cache: 'no-store' as RequestCache }
        : {}),
      // @ts-ignore - React Native setup might not have full AbortSignal types
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    checkScope(_scope);
    const requestId = response.headers.get('x-request-id') || response.headers.get('request-id') || undefined;

    // Handle different status codes
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));

      // Handle unauthorized (401)
      if (response.status === 401) {
        const authPath = endpoint.split('?')[0];
        if (authPath === '/auth/qr/resolve' || authPath === '/auth/validate-school-user') {
          throw new APIError(
            errorData.message || errorData.error || 'This login QR is no longer valid.',
            401,
            undefined,
            requestId,
            errorData.code,
          );
        }
        // A rejected attendance signature/challenge is not an expired login.
        // Preserve protocol codes and never replay it through session recovery.
        if (endpoint.split('?')[0] === '/attendance/v2/verify' && [
          'INVALID_SIGNATURE', 'PAYLOAD_CONTEXT_MISMATCH', 'CHALLENGE_NOT_FOUND',
          'CHALLENGE_ALREADY_USED', 'CHALLENGE_EXPIRED', 'DEVICE_NOT_APPROVED',
        ].includes(errorData.code)) {
          throw new APIError(errorData.error, 401, undefined, requestId, errorData.code);
        }

        // 1. IGNORE Login/Refresh endpoints (invalid credentials, not session expiry)
        if (endpoint.includes('/login') || endpoint.includes('/refresh')) {
          if (!silent) alertFn('Login Failed', errorData.error || 'Invalid credentials');
          throw new APIError(
            errorData.error || 'Invalid credentials',
            401,
            undefined,
            requestId
          );
        }

        // Every 401 enters the same single-flight recovery pipeline. It first
        // rotates the refresh token and can fall back to the native saved login.
        if (!_isRetry && canRecoverAuthForEndpoint(endpoint)) {
          const recovered = await attemptSessionRecovery('unauthorized', token ?? undefined).catch(() => null);
          checkScope(_scope);
          if (recovered) {
            await setTokens(recovered.access_token, recovered.refresh_token);
            return await apiRequest<T>(endpoint, {
              ...options,
              _isRetry: true,
              headers: {
                ...options.headers,
                Authorization: `Bearer ${recovered.access_token}`,
              },
            });
          }
        }

        // A failed recovery never destroys the cached app identity. The caller
        // can keep its last data while foreground/network events retry.
        const netState = await NetInfo.fetch();
        const isOnline = netState.isConnected && netState.isInternetReachable !== false;

        if (!isOnline) {
          throw new APIError('Data refresh is waiting for network.', 0, undefined, requestId);
        }

        throw new APIError('Session recovery is still in progress.', 401, undefined, requestId);
      }

      // Handle transient upstream/gateway errors — 503 (backend "auth service
      // temporarily unavailable" / timeout), plus 502 & 504 from the Cloudflare
      // Worker when Cloud Run is briefly stuck or unreachable. All are transient
      // and safe to retry, so they get the same silent retry-then-fail path
      // instead of surfacing as a hard error popup.
      if (response.status === 503 || response.status === 502 || response.status === 504) {
        const isConfigUnavailable = NON_TRANSIENT_UNAVAILABLE_CODES.has(errorData.code);
        const retryAfterHeader = response.headers.get('Retry-After');
        const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const retryAfterMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : transientRetryDelay(_retryCount);
        const canRetryInline = retryAfterMs <= MAX_INLINE_RETRY_AFTER_MS;
        if (
          !isConfigUnavailable &&
          canRetryInline &&
          method === 'GET' &&
          _retryCount < MAX_GATEWAY_READ_RETRIES
        ) {
          await new Promise((r) => setTimeout(
            r,
            retryAfterMs
          ));
          return await apiRequestInner<T>(endpoint, {
            ...options,
            _retryCount: _retryCount + 1
          });
        }
        const message = errorData.error || 'Server temporarily unavailable. Please try again.';
        throw new APIError(message, response.status, undefined, requestId, errorData.code);
      }

      // Handle validation errors (422) and B1-style 400 (school_id required)
      if (response.status === 422 || response.status === 400) {
        const rawError = errorData.error || errorData.message;
        const baseMessage = rawError === 'school_id is required'
          ? 'Tenant context missing. Please restart the app and try again.'
          : (errorData.message || rawError || 'Validation failed');
        const message = errorData.details && !baseMessage.includes(errorData.details)
          ? `${baseMessage}\n\n${errorData.details}`
          : baseMessage;
        if (!silent) {
          alertFn('Error', message);
        }
        throw new APIError(
          message,
          response.status,
          errorData.errors,
          requestId,
          errorData.code
        );
      }

      // Handle Rate Limit (429). The global limiter uses a 15-min window, so on
      // overflow `Retry-After` can be many minutes out. Sleeping that long makes
      // the app look frozen and the retry still fails — so only retry when the
      // wait is short (a brief burst); otherwise fail fast instead of hanging.
      if (response.status === 429) {
        const retryAfterHeader = response.headers.get('Retry-After');
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : (_retryCount + 1) * 1000;
        const MAX_RETRY_WAIT_MS = 5000;
        if (retryRateLimit && _retryCount < 2 && waitMs <= MAX_RETRY_WAIT_MS) {
          await new Promise((r) => setTimeout(r, waitMs));
          return await apiRequest<T>(endpoint, {
            ...options,
            silent: true,
            _retryCount: _retryCount + 1,
          });
        }
        const message = errorData.error || errorData.message || 'Rate limit exceeded. Please try again later.';
        if (!silent) alertFn('Too Many Requests', message);
        throw new APIError(message, 429, undefined, requestId, errorData.code);
      }

      // Handle forbidden (403)
      if (response.status === 403) {
        const message = errorData.error || errorData.message || 'Access denied';
        const code = errorData.code;
        const isFeatureRestriction = Boolean(errorData.access) || [
          'PLAN_REQUIRED',
          'FEATURE_DISABLED',
          'COMING_SOON',
          'BETA',
          'MAINTENANCE',
          'TEMPORARILY_UNAVAILABLE',
        ].includes(code);

        if (!silent && !isFeatureRestriction) alertFn('Access Denied', message);
        throw new APIError(message, 403, undefined, requestId, code);
      }

      // Generic error
      const genericMsg = errorData.message || errorData.error || 'Request failed';

      if (!silent) alertFn('Error', `${genericMsg}\n\nCode: ${response.status}\nID: ${requestId || 'N/A'}`);
      throw new APIError(
        genericMsg,
        response.status,
        undefined,
        requestId,
        errorData.code
      );
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return null as T;
    }

    const json = await response.json();

    checkScope(_scope);
    const expected = verifying ? json?.data?.schoolId : resolvingQr
      ? JSON.parse(String(finalBody)).school_id : SCHOOL_ID;
    if (json && typeof json.school_id !== 'undefined' && String(json.school_id) !== String(expected)) {
      throw new APIError('Tenant mismatch — response school_id does not match this app. Abort.', 403);
    }

    // SchoolIMS: unwrap { success, school_id, data } envelope so callers receive payload directly
    if (json && json.success === true && 'data' in json) {
      return json.data as T;
    }

    return json as T;
  } catch (error: any) {
    clearTimeout(timeoutId);
    checkScope(_scope);
    if (error instanceof APIError) {
      throw error;
    }

    // The request already consumed its full timeout budget. Let the persisted
    // query hooks retry later instead of immediately spending another minute.
    if (error?.name === 'AbortError') {
      if (endpoint.split('?')[0] === '/auth/qr/resolve') {
        throw new APIError(
          'SchoolIMS took too long to respond. Please try again.',
          408,
          undefined,
          undefined,
          'QR_SERVER_ERROR',
        );
      }
      throw new APIError('Data refresh timed out and will retry later.', 0);
    }

    // Browsers intentionally hide a cross-origin gateway response when the edge
    // omits CORS headers, presenting it as a generic TypeError. Cap that path as
    // well; otherwise one 22-second 504 is multiplied into five invisible calls.
    const maxNetworkRetries = Platform.OS === 'web'
      ? MAX_WEB_NETWORK_READ_RETRIES
      : MAX_TRANSIENT_READ_RETRIES;
    if (method === 'GET' && _retryCount < maxNetworkRetries) {
      await waitForNetworkRestore();
      await new Promise((resolve) =>
        setTimeout(resolve, transientRetryDelay(_retryCount))
      );
      return apiRequestInner<T>(endpoint, {
        ...options,
        _retryCount: _retryCount + 1,
      });
    }

    // Do not raise a blocking connection popup. Query hooks retain cached data
    // and retry on focus/reconnect; mutations still reject so callers never
    // mistake an unsent write for success.
    throw new APIError('Data refresh is temporarily unavailable.', 0);
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}

/** Download a binary file (e.g. Excel) using the same Supabase auth as apiRequest. */
export async function downloadFile(
  endpoint: string,
  filename: string,
  options: { discardTemporaryFile?: boolean } = {},
): Promise<void> {
  endpoint = normalizeApiEndpoint(endpoint);
  const scope = activeScope;
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? null;

  const sep = endpoint.includes('?') ? '&' : '?';
  const finalEndpoint = `${endpoint}${sep}school_id=${encodeURIComponent(String(SCHOOL_ID))}`;
  const url = `${API_BASE_URL}${finalEndpoint}`;

  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const staffPortalId = shouldAttachStaffPortalHeader(endpoint)
    ? getStaffPortalSession().staffId
    : undefined;
  if (staffPortalId) headers['X-Staff-Portal-Id'] = staffPortalId;
  try {
    const deviceId = await getOrCreateDeviceId();
    if (deviceId) headers['X-Device-Id'] = deviceId;
    const activeContextId = await getActiveContextId();
    if (activeContextId) headers['X-Active-Context'] = activeContextId;
  } catch {
    // Match normal API requests: context storage failures must not block downloads.
  }

  checkScope(scope, session?.user?.id);
  const response = await fetch(url, { headers });
  checkScope(scope);

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new APIError(err.error || err.message || 'Download failed', response.status);
  }

  if (Platform.OS === 'web') {
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
    return;
  }

  const blob = await response.blob();
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the downloaded file.'));
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const comma = dataUrl.indexOf(',');
      if (comma < 0) reject(new Error('Downloaded file data is invalid.'));
      else resolve(dataUrl.slice(comma + 1));
    };
    reader.readAsDataURL(blob);
  });

  const FileSystem: any = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const safeFilename = filename.replace(/[^A-Za-z0-9._-]/g, '_');
  const targetDirectory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!targetDirectory) throw new Error('No writable directory is available on this device.');
  const uri = `${targetDirectory}${Date.now()}-${safeFilename}`;
  try {
    await FileSystem.writeAsStringAsync(uri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('File sharing is not available on this device.');
    }
    await Sharing.shareAsync(uri, {
      mimeType: response.headers.get('content-type') || 'application/octet-stream',
      dialogTitle: `Save ${filename}`,
      UTI: filename.toLowerCase().endsWith('.xlsx')
        ? 'org.openxmlformats.spreadsheetml.sheet'
        : filename.toLowerCase().endsWith('.html')
          ? 'public.html'
          : 'public.data',
    });
  } finally {
    if (options.discardTemporaryFile) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  }
}

// Helper methods for common HTTP verbs
export const api = {
  get: <T,>(endpoint: string, params?: Record<string, any>, options?: APIOptions): Promise<T> => {
    let queryString = '';
    if (params) {
      const actualParams =
        params.params && typeof params.params === 'object' && !Array.isArray(params.params)
          ? params.params
          : params;
      const cleanParams: Record<string, string> = Object.fromEntries(
        Object.entries(actualParams)
          .filter(([_, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v)])
      );
      queryString = '?' + new URLSearchParams(cleanParams).toString();
    }
    return apiRequest<T>(`${endpoint}${queryString}`, { method: 'GET', ...options });
  },

  post: <T,>(endpoint: string, data?: any, options?: APIOptions): Promise<T> => {
    return apiRequest<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
      ...options
    });
  },

  put: <T,>(endpoint: string, data?: any, options?: APIOptions): Promise<T> => {
    return apiRequest<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
      ...options
    });
  },

  patch: <T,>(endpoint: string, data?: any, options?: APIOptions): Promise<T> => {
    return apiRequest<T>(endpoint, {
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined,
      ...options
    });
  },

  delete: <T,>(endpoint: string, options?: APIOptions): Promise<T> => {
    return apiRequest<T>(endpoint, { method: 'DELETE', ...options });
  },

  uploadFormData: <T,>(endpoint: string, formData: FormData, options?: APIOptions): Promise<T> => {
    return apiRequest<T>(endpoint, {
      method: 'POST',
      body: formData,
      _multipart: true,
      ...options,
    });
  },

  downloadFile: (endpoint: string, filename: string): Promise<void> => {
    return downloadFile(endpoint, filename);
  },
};

export const apiClient = api;
