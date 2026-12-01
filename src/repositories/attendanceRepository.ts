import { Q } from '@nozbe/watermelondb';
import database from '../database';
import CachedAttendance from '../database/models/CachedAttendance';
import MutationQueueItem from '../database/models/MutationQueueItem';
import MutationQueueManager from '../database/mutationQueue';
import SyncEngine from '../database/syncEngine';
import { getOrCreateDeviceId } from '../services/deviceId';

export interface AttendanceRecordView {
  id: string;
  studentEnrollmentId: string;
  classSectionId: string;
  attendanceDate: string;
  morningStatus: string;
  afternoonStatus: string;
  overallStatus: string;
  isPendingSync: boolean;
  hasConflict: boolean;
  version: number;
}

export class AttendanceRepository {
  /**
   * Fetch attendance for a section and date, seamlessly merging
   * server-confirmed records with pending optimistic mutation overlays.
   */
  static async getAttendanceForSection(
    classSectionId: string,
    attendanceDate: string
  ): Promise<AttendanceRecordView[]> {
    // 1. Fetch server-confirmed cached records
    const confirmedRows = await database.collections
      .get<CachedAttendance>('cached_attendance')
      .query(
        Q.where('class_section_id', classSectionId),
        Q.where('attendance_date', attendanceDate)
      )
      .fetch();

    const recordMap = new Map<string, AttendanceRecordView>();

    for (const row of confirmedRows) {
      recordMap.set(row.studentEnrollmentId, {
        id: row.serverId,
        studentEnrollmentId: row.studentEnrollmentId,
        classSectionId: row.classSectionId,
        attendanceDate: row.attendanceDate,
        morningStatus: row.morningStatus,
        afternoonStatus: row.afternoonStatus,
        overallStatus: row.overallStatus,
        isPendingSync: false,
        hasConflict: false,
        version: row.serverVersion,
      });
    }

    // 2. Fetch pending mutations from queue and apply overlay
    const pendingMutations = await database.collections
      .get<MutationQueueItem>('mutation_queue')
      .query(
        Q.where('entity_type', 'attendance'),
        Q.or(
          Q.where('status', 'queued'),
          Q.where('status', 'in_flight'),
          Q.where('status', 'retry_scheduled'),
          Q.where('status', 'conflict')
        ),
        Q.sortBy('local_sequence', Q.asc)
      )
      .fetch();

    for (const mutation of pendingMutations) {
      const payload = mutation.parsedPayload;
      if (
        payload.class_section_id === classSectionId &&
        payload.attendance_date === attendanceDate
      ) {
        const enrollmentId = payload.student_enrollment_id;
        const existing = recordMap.get(enrollmentId);

        const updatedMorning =
          payload.session === 'morning'
            ? payload.status
            : existing?.morningStatus || 'not_marked';
        const updatedAfternoon =
          payload.session === 'afternoon'
            ? payload.status
            : existing?.afternoonStatus || 'not_marked';

        recordMap.set(enrollmentId, {
          id: existing?.id || `local_${mutation.mutationId}`,
          studentEnrollmentId: enrollmentId,
          classSectionId,
          attendanceDate,
          morningStatus: updatedMorning,
          afternoonStatus: updatedAfternoon,
          overallStatus: payload.status,
          isPendingSync: mutation.status !== 'ack',
          hasConflict: mutation.status === 'conflict',
          version: existing?.version || 1,
        });
      }
    }

    return Array.from(recordMap.values());
  }

  /**
   * Save an attendance mark locally in the durable mutation queue
   * and trigger an asynchronous background sync.
   */
  static async recordAttendance({
    schoolId,
    actorId,
    studentEnrollmentId,
    classSectionId,
    attendanceDate,
    session,
    status,
    baseVersion,
  }: {
    schoolId: number;
    actorId: string;
    studentEnrollmentId: string;
    classSectionId: string;
    attendanceDate: string;
    session: 'morning' | 'afternoon';
    status: string;
    baseVersion?: number;
  }): Promise<void> {
    const deviceId = await getOrCreateDeviceId();

    await MutationQueueManager.enqueue({
      schoolId,
      actorId,
      deviceId,
      entityType: 'attendance',
      entityId: `${studentEnrollmentId}_${attendanceDate}`,
      operation: 'UPDATE',
      baseVersion,
      payload: {
        student_enrollment_id: studentEnrollmentId,
        class_section_id: classSectionId,
        attendance_date: attendanceDate,
        session,
        status,
      },
    });

    // Best-effort background sync trigger
    SyncEngine.triggerSync().catch(() => {});
  }
}

export default AttendanceRepository;
