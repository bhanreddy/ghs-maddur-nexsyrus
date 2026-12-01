import * as SecureStore from 'expo-secure-store';
import type { AttendanceSigningPayload } from './canonicalPayload';

export interface AttendanceVerificationBody {
  challenge_id: string; payload: AttendanceSigningPayload; signature: string; idempotency_key: string;
}
export interface AttendancePendingIdentity { schoolId: number; personId: string; staffId: string; registrationId: string }
const key = (identity: AttendancePendingIdentity) => `attendance_pending_${identity.schoolId}_${identity.personId}_${identity.staffId}`;
export const attendancePendingRequest = {
  async read(identity: AttendancePendingIdentity): Promise<AttendanceVerificationBody | null> {
    const raw = await SecureStore.getItemAsync(key(identity));
    if (!raw) return null;
    const body = JSON.parse(raw) as AttendanceVerificationBody;
    // Keep the original registration ID when a phone is replaced. Receipt
    // lookup can reconcile it, but verification must still match the old key.
    if (!body?.payload || body.payload.school_id !== identity.schoolId || body.payload.staff_id !== identity.staffId ||
      typeof body.payload.registration_id !== 'string' || typeof body.signature !== 'string' ||
      !body.idempotency_key || body.payload.idempotency_key !== body.idempotency_key || body.payload.challenge_id !== body.challenge_id) {
      throw new Error('An earlier attendance request needs administrator reconciliation. Its evidence remains saved on this phone.');
    }
    return body;
  },
  async save(identity: AttendancePendingIdentity, body: AttendanceVerificationBody) { await SecureStore.setItemAsync(key(identity), JSON.stringify(body)); },
  async clear(identity: AttendancePendingIdentity) { await SecureStore.deleteItemAsync(key(identity)); },
};
