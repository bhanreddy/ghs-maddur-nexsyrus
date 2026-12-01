import NetInfo from '@react-native-community/netinfo';
import { Platform } from 'react-native';
import database from './index';
import { api } from '../services/apiClient';
import { getOrCreateDeviceId } from '../services/deviceId';
import MutationQueueManager from './mutationQueue';
import SyncCheckpoint from './models/SyncCheckpoint';
import CachedAttendance from './models/CachedAttendance';
import { Q } from '@nozbe/watermelondb';

let isSyncRunning = false;
let netInfoUnsubscribe: (() => void) | null = null;

export class SyncEngine {
  /**
   * Start automatic background sync worker.
   */
  static start(): void {
    if (netInfoUnsubscribe) return;

    netInfoUnsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        SyncEngine.triggerSync().catch(() => {});
      }
    });

    // Initial sync trigger
    SyncEngine.triggerSync().catch(() => {});
  }

  /**
   * Stop background sync worker.
   */
  static stop(): void {
    if (netInfoUnsubscribe) {
      netInfoUnsubscribe();
      netInfoUnsubscribe = null;
    }
  }

  /**
   * Trigger a complete sync cycle (Push then Pull).
   * Uses Web Locks on Web to prevent concurrent execution across browser tabs.
   */
  static async triggerSync(): Promise<void> {
    if (isSyncRunning) return;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'locks' in navigator) {
      try {
        await (navigator as any).locks.request('schoolims-sync-worker', { ifAvailable: true }, async (lock: any) => {
          if (!lock) return; // Another tab holds the lock
          await SyncEngine._runSyncCycle();
        });
      } catch {
        await SyncEngine._runSyncCycle();
      }
    } else {
      await SyncEngine._runSyncCycle();
    }
  }

  private static async _runSyncCycle(): Promise<void> {
    isSyncRunning = true;
    try {
      // 1. Push Phase: Send pending mutations
      await SyncEngine._pushPendingMutations();

      // 2. Pull Phase: Fetch incremental change streams
      await SyncEngine._pullChanges('attendance');
    } finally {
      isSyncRunning = false;
    }
  }

  /**
   * Push pending mutations in batches.
   */
  private static async _pushPendingMutations(): Promise<void> {
    const batch = await MutationQueueManager.getNextBatch(25);
    if (batch.length === 0) return;

    const deviceId = await getOrCreateDeviceId();
    await MutationQueueManager.markInFlight(batch);

    const mutationPayloads = batch.map((item) => ({
      mutation_id: item.mutationId,
      idempotency_key: item.idempotencyKey,
      entity_type: item.entityType,
      entity_id: item.entityId,
      operation: item.operation,
      base_version: item.baseVersion,
      payload_hash: item.payloadHash,
      payload: item.parsedPayload,
    }));

    try {
      const response = await api.post<any>('/sync/push', {
        device_id: deviceId,
        mutations: mutationPayloads,
      }, { silent: true });

      const results = response?.results || [];
      const resultMap = new Map(results.map((r: any) => [r.mutation_id, r]));

      for (const item of batch) {
        const res: any = resultMap.get(item.mutationId);
        if (res && res.status === 'ACK') {
          await MutationQueueManager.acknowledge(item.mutationId);
        } else if (res && res.status === 'CONFLICT') {
          await MutationQueueManager.markConflict(
            item.mutationId,
            res.code || 'VERSION_CONFLICT',
            res.error || 'Server conflict detected'
          );
        } else {
          await MutationQueueManager.scheduleRetry(
            item.mutationId,
            item.attemptCount,
            res?.code || 'PUSH_FAILED',
            res?.error || 'Unknown error'
          );
        }
      }
    } catch (err: any) {
      // Network failure: schedule retry for all items in batch
      for (const item of batch) {
        await MutationQueueManager.scheduleRetry(
          item.mutationId,
          item.attemptCount,
          err.code || 'NETWORK_FAILURE',
          err.message || 'Push request failed'
        );
      }
    }
  }

  /**
   * Pull monotonic incremental changes for a specific domain.
   */
  private static async _pullChanges(domain: string): Promise<void> {
    const checkpointCol = database.collections.get<SyncCheckpoint>('sync_checkpoints');
    const [checkpoint] = await checkpointCol.query(Q.where('domain', domain)).fetch();
    const cursor = checkpoint?.lastCursor || '0';

    let pullRes: any;
    try {
      pullRes = await api.get<any>('/sync/pull', {
        domain,
        cursor,
        limit: 250,
      }, { silent: true });
    } catch {
      return; // Offline or transient failure, ignore pull for now
    }

    if (!pullRes?.changes || !Array.isArray(pullRes.changes)) return;

    const { changes, cursor: nextCursor, server_time } = pullRes;

    await database.write(async () => {
      const attendanceCol = database.collections.get<CachedAttendance>('cached_attendance');

      for (const change of changes) {
        if (change.entity_type === 'attendance') {
          const payload = change.payload;
          const [existing] = await attendanceCol
            .query(Q.where('server_id', payload.id))
            .fetch();

          if (existing) {
            await existing.update((record) => {
              record.morningStatus = payload.morning_status;
              record.afternoonStatus = payload.afternoon_status;
              record.overallStatus = payload.status;
              record.serverVersion = change.version;
            });
          } else {
            await attendanceCol.create((record) => {
              record.serverId = payload.id;
              record.studentEnrollmentId = payload.student_enrollment_id;
              record.classSectionId = payload.class_section_id || '';
              record.attendanceDate = payload.attendance_date;
              record.morningStatus = payload.morning_status;
              record.afternoonStatus = payload.afternoon_status;
              record.overallStatus = payload.status;
              record.markedBy = payload.marked_by || '';
              record.serverVersion = change.version;
            });
          }
        }
      }

      // Update checkpoint cursor
      if (checkpoint) {
        await checkpoint.update((record) => {
          record.lastCursor = nextCursor;
          record.serverTimeMs = server_time;
        });
      } else {
        await checkpointCol.create((record) => {
          record.domain = domain;
          record.lastCursor = nextCursor;
          record.serverTimeMs = server_time;
        });
      }
    });
  }
}

export default SyncEngine;
