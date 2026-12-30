import * as Crypto from 'expo-crypto';
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { api, APIError, type APIOptions } from './apiClient';
import { staffBiometricService } from './staffBiometricService';
import { AttendanceSigningPayload } from './canonicalPayload';
import { SCHOOL_ID } from '../constants/school';
import { acquireAttendanceLocation, assessAttendanceLocation, AttendanceLocationPolicy } from './attendanceLocation';
import { attendancePendingRequest, AttendancePendingIdentity, AttendanceVerificationBody } from './attendancePendingRequest';
import type { AttendancePayloadLocation } from './canonicalPayload';

export interface AttendanceActionOptions { transportIdentity?: APIOptions['transportIdentity']; signal?: AbortSignal; assertIdentity?: () => void; onLocation?: (fix: AttendancePayloadLocation) => void }
function attendancePost<T>(endpoint: string, body: unknown, options: AttendanceActionOptions): Promise<T> {
  options.assertIdentity?.();
  return options.transportIdentity ? api.post<T>(endpoint, body, { transportIdentity: options.transportIdentity }) : api.post<T>(endpoint, body);
}
function attendanceGet<T>(endpoint: string, params: Record<string, unknown> | undefined, options: AttendanceActionOptions): Promise<T> {
  options.assertIdentity?.();
  return options.transportIdentity ? api.get<T>(endpoint, params, { transportIdentity: options.transportIdentity }) : params ? api.get<T>(endpoint, params) : api.get<T>(endpoint);
}
let attendanceBusy = false;
async function serializedAttendance<T>(operation: () => Promise<T>): Promise<T> {
  if (attendanceBusy) throw new APIError('An attendance operation is already in progress.', 409, undefined, undefined, 'ATTENDANCE_BUSY');
  attendanceBusy = true;
  try { return await operation(); } finally { attendanceBusy = false; }
}
export function locationPolicyForStatus(status: AuthoritativeTodayStatus): AttendanceLocationPolicy | null {
  const campus = typeof status.campus === 'object' ? status.campus : null;
  if (!campus?.configured || campus.latitude == null || campus.longitude == null || campus.radius_meters == null || !status.location_policy) return null;
  return { latitude: campus.latitude, longitude: campus.longitude, radius: campus.radius_meters,
    maxAgeSeconds: status.location_policy.max_age_seconds, maxAccuracyMeters: status.location_policy.max_accuracy_meters };
}

export interface AuthoritativeTodayStatus {
  attendance_date: string;
  daily_status: string;
  check_in_at: string | null;
  check_out_at: string | null;
  source: string;
  verification_source?: string | null;
  is_verified: boolean;
  is_finalized: boolean;
  campus: { name?: string; id?: string | null; configured?: boolean; latitude?: number | null; longitude?: number | null; radius_meters?: number | null } | string;
  location_policy?: { max_age_seconds: number; max_accuracy_meters: number; version: string };
  school_timezone?: string;
  server_time?: string;
  attendance_windows?: { check_in_start: string; check_in_end: string; check_out_start: string; check_out_end: string };
  blocking_reasons?: string[];
  can_check_in: boolean;
  can_check_out: boolean;
  device_registration_status: 'none' | 'unregistered' | 'pending' | 'approved' | 'rejected' | 'revoked' | 'replaced' | 'invalidated';
  device_registration_id?: string | null;
  device_model: string | null;
  exception_status: 'pending' | 'approved' | 'rejected' | null;
  enforcement_mode: 'disabled' | 'pilot' | 'optional' | 'enforced';
  last_updated_at: string;
}

export type TodayAttendanceStatus = AuthoritativeTodayStatus;

export interface AttendanceVerificationResult {
  success: boolean;
  action: 'check_in' | 'check_out';
  attendanceDate: string;
  eventTimestamp: string;
  verificationStatus: string;
  campus?: string;
  summary: {
    status: string;
    checkInTime: string | null;
    checkOutTime: string | null;
  };
}

export const staffAttendanceV2Client = {
  /**
   * Fetch today's authoritative attendance status from backend.
   */
  async getTodayStatus(options: AttendanceActionOptions = {}): Promise<AuthoritativeTodayStatus> {
    const status = await attendanceGet<AuthoritativeTodayStatus>('/attendance/v2/status/today', undefined, options);
    options.assertIdentity?.();
    const local = await staffBiometricService.getStoredRegistration();
    if (local.registrationId === status.device_registration_id && local.status === 'invalidated' &&
        status.device_registration_status === 'approved') {
      // Server approval cannot restore an OS-invalidated private key.
      return { ...status, device_registration_status: 'invalidated', can_check_in: false, can_check_out: false };
    }
    if (
      local.registrationId &&
      status.device_registration_id === local.registrationId &&
      local.status !== (status.device_registration_status === 'replaced' ? 'revoked' : status.device_registration_status) &&
      ['pending', 'approved', 'rejected', 'revoked', 'replaced'].includes(status.device_registration_status)
    ) {
      await staffBiometricService.updateRegistrationStatus(
        (status.device_registration_status === 'replaced' ? 'revoked' : status.device_registration_status) as
          'pending' | 'approved' | 'rejected' | 'revoked'
      );
    }
    return status;
  },

  /**
   * Register this mobile device for staff attendance.
   */
  async enrollDevice(staffId: string, options: AttendanceActionOptions = {}): Promise<any> {
    return serializedAttendance(async () => {
      if (await this.getPendingRequest()) throw new Error('Confirm pending attendance before registering or replacing this phone.');
      return this.executeDeviceEnrollment(staffId, options);
    });
  },

  async executeDeviceEnrollment(staffId: string, options: AttendanceActionOptions = {}): Promise<any> {
    if (Platform.OS === 'web') {
      throw new Error('Biometric device registration is not available on web or desktop');
    }

    const capability = await staffBiometricService.getBiometricCapability();
    if (!capability.isAvailable || !capability.hasStrongBiometrics || !capability.enrolled) {
      const err = new Error(
        capability.reason === 'MODULE_NOT_LOADED'
          ? 'This app build does not include staff biometrics. Install the school pilot mobile build.'
          : capability.reason === 'NOT_ENROLLED'
          ? 'No fingerprint or face authentication is enrolled on this phone. Please set up biometrics in device settings.'
          : 'This device does not support Class 3 / Strong biometrics required for staff attendance.'
      );
      (err as any).code = 'BIOMETRIC_UNAVAILABLE';
      throw err;
    }

    // Generate keys in native hardware keystore
    options.assertIdentity?.();
    const keys = await staffBiometricService.generateKeysForEnrollment(staffId);

    let registration: any;
    try {
      // Cryptographic proof of possession of the device session key
      const nonce = `proof_${Crypto.randomUUID()}`;
      const proofSignature = await staffBiometricService.signDeviceSession(nonce, keys.keyAlias);

      const payload = {
        device_session_public_key: keys.deviceSessionPublicKey,
        attendance_public_key: keys.attendancePublicKey,
        device_model: `${Platform.OS === 'ios' ? 'Apple iPhone' : 'Android Mobile'}`,
        os_name: Platform.OS,
        os_version: String(Platform.Version),
        app_version: Application.nativeApplicationVersion || 'unknown',
        proof_nonce: nonce,
        proof_signature: proofSignature,
      };

      registration = await attendancePost<any>('/attendance/v2/device/register', payload, options);
      options.assertIdentity?.();
    } catch (error) {
      await staffBiometricService.deleteKeysForAlias(keys.keyAlias).catch(() => {});
      throw error;
    }

    // Store local registration metadata
    await staffBiometricService.saveRegistrationInfo({
      registrationId: registration.id,
      staffId: registration.staff_id,
      personId: registration.canonical_person_id,
      keyAlias: keys.keyAlias,
      devicePublicKey: keys.deviceSessionPublicKey,
      attendancePublicKey: keys.attendancePublicKey,
      status: registration.status,
    });

    return registration;
  },

  /**
   * Complete verified check-in or check-out flow:
   * 1. Get location fix.
   * 2. Request single-use challenge from server.
   * 3. Construct canonical payload.
   * 4. Authenticate & sign with native hardware biometric key.
   * 5. Submit to server and await authoritative confirmation.
   */
  async executeAttendanceAction(
    action: 'check_in' | 'check_out',
    onProgress?: (step: string) => void,
    options: AttendanceActionOptions = {}
  ): Promise<AttendanceVerificationResult> {
    if (Platform.OS === 'web') {
      throw new APIError(
        'Staff self-attendance requires the registered mobile app.',
        400,
        undefined,
        undefined,
        'UNSUPPORTED_PLATFORM'
      );
    }

    // Check device registration state
    const today = await this.getTodayStatus(options);
    if (today.blocking_reasons?.includes('DEVICE_OWNED_BY_ANOTHER_STAFF')) {
      throw new APIError('Use your own phone to mark attendance.', 403, undefined, undefined, 'DEVICE_OWNED_BY_ANOTHER_STAFF');
    }
    const stored = await staffBiometricService.getStoredRegistration();
    options.assertIdentity?.();
    if (!stored.staffId || !stored.personId || !stored.registrationId) throw new APIError('Register this phone to enable attendance.', 403, undefined, undefined, 'DEVICE_NOT_APPROVED');
    // The local record belongs to the phone. Only its owner may reconcile a
    // saved punch, including after revocation, when the registration ID still matches.
    if (today.device_registration_id !== stored.registrationId) {
      throw new APIError('Use your approved phone to mark attendance.', 403, undefined, undefined, 'DEVICE_NOT_APPROVED');
    }
    const pendingIdentity: AttendancePendingIdentity = { schoolId: Number(SCHOOL_ID), personId: stored.personId, staffId: stored.staffId, registrationId: stored.registrationId };
    const pending = await attendancePendingRequest.read(pendingIdentity);
    if (pending) {
      onProgress?.('Confirming your earlier attendance request…');
      const result = await attendanceGet<{ state: 'confirmed' | 'not_recorded' | 'pending'; receipt?: AttendanceVerificationResult }>(
        `/attendance/v2/receipt/${encodeURIComponent(pending.idempotency_key)}`, { challenge_id: pending.challenge_id }, options)
        .catch((error: APIError) => {
          if (error.code === 'FEATURE_DISABLED' || (error.statusCode === 404 && !error.code)) return { state: 'pending' as const, receipt: undefined };
          throw error;
        });
      options.assertIdentity?.();
      if (result.state === 'confirmed' && result.receipt?.success === true && result.receipt.action === pending.payload.action && result.receipt.verificationStatus === 'verified') {
        await attendancePendingRequest.clear(pendingIdentity);
        return result.receipt;
      }
      if (result.state === 'not_recorded') {
        await attendancePendingRequest.clear(pendingIdentity);
        throw new APIError('Your previous request was not recorded and has expired. Start a new punch with a fresh location.', 409, undefined, undefined, 'CHALLENGE_EXPIRED');
      }
      if (!stored.keyAlias || stored.status !== 'approved' || today.device_registration_status !== 'approved' ||
        pending.payload.registration_id !== stored.registrationId) {
        throw new APIError('The original request is still being reconciled. Keep this phone’s data and contact your school administrator.', 403, undefined, undefined, 'DEVICE_NOT_APPROVED');
      }
      return this.submitPendingRequest(pendingIdentity, pending, onProgress, options);
    }
    if (!stored.keyAlias || stored.status !== 'approved' || today.device_registration_status !== 'approved') {
      throw new APIError('This phone needs administrator approval before attendance can be marked.', 403, undefined, undefined, 'DEVICE_NOT_APPROVED');
    }
    if (today.enforcement_mode === 'disabled') {
      throw new APIError('Mobile staff attendance is not enabled for this school.', 403, undefined, undefined, 'ATTENDANCE_V2_DISABLED');
    }
    const policy = locationPolicyForStatus(today);
    onProgress?.('Finding your campus location…');
    let fix: AttendancePayloadLocation;
    try {
      fix = await acquireAttendanceLocation({ requestPermission: true, signal: options.signal, maxAccuracyMeters: policy?.maxAccuracyMeters });
    } catch (error: any) {
      const codes: Record<string, string> = { permission_denied: 'LOCATION_PERMISSION_DENIED', permission_blocked: 'LOCATION_PERMISSION_BLOCKED',
        services_disabled: 'LOCATION_SERVICES_DISABLED', unavailable: 'GPS_UNAVAILABLE' };
      throw new APIError(error.message, 422, undefined, undefined, codes[error.code] || 'LOCATION_CANCELLED');
    }
    options.assertIdentity?.();
    options.onLocation?.(fix);
    if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0) throw new APIError('A reliable GPS accuracy reading is required.', 422, undefined, undefined, 'GPS_ACCURACY_UNAVAILABLE');
    if (policy) {
      const assessment = assessAttendanceLocation(fix, policy);
      if (assessment.state !== 'inside') throw new APIError(assessment.state === 'outside' ? 'Move inside the school attendance boundary and retry.' : 'GPS cannot verify campus presence. Move further inside the campus or request an exception.', 422, undefined, undefined, assessment.state.toUpperCase());
    }
    const { latitude, longitude, accuracy } = fix;
    const locationTimestamp = fix.timestamp;
    const isMocked = fix.mocked;

    onProgress?.('Requesting secure single-use challenge...');

    // 2. Request single-use challenge from server
    const challengeRes = await attendancePost<{
      challengeId: string;
      challenge: string;
      action: 'check_in' | 'check_out';
      attendanceDate: string;
      policy: {
        campusId: string | null;
        campusName: string;
        maxLocationAgeSeconds: number;
        maxAccuracyMeters: number;
        policyVersion: string;
      };
      registrationId: string;
    }>('/attendance/v2/challenge', { action }, options);

    if (challengeRes.action !== action || challengeRes.registrationId !== stored.registrationId) {
      throw new APIError('The challenge does not match this device and action. Refresh and try again.',
        409, undefined, undefined, 'PAYLOAD_CONTEXT_MISMATCH');
    }

    onProgress?.('Authenticating with biometrics...');

    options.assertIdentity?.();
    if (options.signal?.aborted) throw new Error('Attendance preparation cancelled.');

    // 3. Construct signing payload
    const idempotencyKey = Crypto.randomUUID();
    const signingPayload: AttendanceSigningPayload = {
      action,
      campus_id: challengeRes.policy.campusId,
      challenge_id: challengeRes.challengeId,
      idempotency_key: idempotencyKey,
      location: {
        latitude,
        longitude,
        accuracy,
        timestamp: locationTimestamp,
        mocked: isMocked,
      },
      policy_version: challengeRes.policy.policyVersion,
      registration_id: challengeRes.registrationId,
      school_id: Number(SCHOOL_ID),
      staff_id: stored.staffId || '',
    };

    // 4. Native biometric prompt and cryptographic signing
    let signatureResult: { signature: string; canonicalPayload: string };
    try {
      signatureResult = await staffBiometricService.signAttendance(
        signingPayload,
        'Staff Attendance Verification',
        `Authenticate to sign ${action === 'check_in' ? 'check-in' : 'check-out'}`
      );
    } catch (bioErr: any) {
      if (bioErr?.message?.includes('USER_CANCELED') || bioErr?.code === 'USER_CANCELED') {
        throw new APIError(
          'Biometric authentication was cancelled.',
          401,
          undefined,
          undefined,
          'USER_CANCELED'
        );
      }
      if (bioErr?.message?.includes('KEY_PERMANENTLY_INVALIDATED') || ['KEY_PERMANENTLY_INVALIDATED', 'KEY_NOT_FOUND'].includes(bioErr?.code)) {
        throw new APIError(
          'Biometric enrollment was modified on this phone. For your security, device re-registration is required.',
          403,
          undefined,
          undefined,
          'KEY_PERMANENTLY_INVALIDATED'
        );
      }
      throw bioErr;
    }

    options.assertIdentity?.();
    if (Date.now() - locationTimestamp > challengeRes.policy.maxLocationAgeSeconds * 1000) {
      throw new APIError('Your location expired during authentication. Please try again for a fresh reading.', 422, undefined, undefined, 'LOCATION_TOO_OLD');
    }
    if (options.signal?.aborted) throw new Error('Attendance preparation cancelled.');
    const verificationBody: AttendanceVerificationBody = {
      challenge_id: challengeRes.challengeId, payload: signingPayload,
      signature: signatureResult.signature, idempotency_key: idempotencyKey,
    };
    // Refuse to transmit unless recovery evidence is durably saved first.
    await attendancePendingRequest.save(pendingIdentity, verificationBody);
    options.assertIdentity?.();
    return this.submitPendingRequest(pendingIdentity, verificationBody, onProgress, options);
  },

  async submitPendingRequest(identity: AttendancePendingIdentity, body: AttendanceVerificationBody,
    onProgress?: (step: string) => void, options: AttendanceActionOptions = {}): Promise<AttendanceVerificationResult> {
    onProgress?.('Confirming with your school…');
    let verification: AttendanceVerificationResult;
    try {
      options.assertIdentity?.();
      try {
        verification = await attendancePost<AttendanceVerificationResult>('/attendance/v2/verify', body, options);
      } catch (error: any) {
        if (![0, 408, 500, 502, 503, 504].includes(error?.statusCode)) throw error;
        options.assertIdentity?.();
        onProgress?.('Confirming your attendance request…');
        verification = await attendancePost<AttendanceVerificationResult>('/attendance/v2/verify', body, options);
      }
    } catch (error: any) {
      // Only a known protocol rejection proves this request cannot commit.
      const terminal = ['CHALLENGE_EXPIRED', 'CHALLENGE_ALREADY_USED', 'INVALID_SIGNATURE', 'PAYLOAD_CONTEXT_MISMATCH',
        'OUTSIDE_CAMPUS', 'LOCATION_UNCERTAIN_AT_BOUNDARY', 'POOR_GPS_ACCURACY', 'LOCATION_TOO_OLD', 'MOCK_LOCATION_DETECTED',
        'ATTENDANCE_FINALIZED', 'ALREADY_CHECKED_IN', 'ALREADY_CHECKED_OUT', 'CHECK_IN_REQUIRED', 'POLICY_CHANGED', 'INVALID_PAYLOAD', 'ATTENDANCE_V2_DISABLED'];
      if (terminal.includes(error?.code)) await attendancePendingRequest.clear(identity);
      throw error;
    }
    if (verification?.success !== true || verification.action !== body.payload.action || verification.verificationStatus !== 'verified') {
      throw new APIError('Confirmation is pending. Retry confirmation before starting another attendance action.', 502, undefined, undefined, 'ATTENDANCE_NOT_CONFIRMED');
    }
    await attendancePendingRequest.clear(identity);
    return verification;
  },

  async getPendingRequest(expectedPersonId?: string | null) {
    const stored = await staffBiometricService.getStoredRegistration();
    if (expectedPersonId && stored.personId !== expectedPersonId) return null;
    if (Platform.OS === 'web' || !stored.staffId || !stored.personId || !stored.registrationId) return null;
    return attendancePendingRequest.read({ schoolId: Number(SCHOOL_ID), personId: stored.personId, staffId: stored.staffId, registrationId: stored.registrationId });
  },

  async performAttendanceAction(action: 'check_in' | 'check_out', onProgress?: (step: string) => void, options: AttendanceActionOptions = {}): Promise<AttendanceVerificationResult> {
    return serializedAttendance(() => this.executeAttendanceAction(action, onProgress, options));
  },

  async performCheckIn(onProgress?: (step: string) => void): Promise<AttendanceVerificationResult> {
    return this.performAttendanceAction('check_in', onProgress);
  },

  async performCheckOut(onProgress?: (step: string) => void): Promise<AttendanceVerificationResult> {
    return this.performAttendanceAction('check_out', onProgress);
  },

  async registerThisDevice(staffId?: string, options: AttendanceActionOptions = {}): Promise<any> {
    return this.enrollDevice(staffId || 'me', options);
  },

  async replaceDevice(staffId?: string, options: AttendanceActionOptions = {}): Promise<any> {
    return this.enrollDevice(staffId || 'me', options);
  },

  /**
   * Submit an attendance exception request.
   */
  async submitException(
    attendanceDate: string,
    action: 'check_in' | 'check_out',
    reason: string,
    options: AttendanceActionOptions = {}
  ): Promise<any> {
    return await attendancePost('/attendance/v2/exceptions', {
      attendance_date: attendanceDate,
      action,
      reason,
    }, options);
  },
};

export default staffAttendanceV2Client;
