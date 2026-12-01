import { Q } from '@nozbe/watermelondb';
import * as Crypto from 'expo-crypto';
import database from './index';
import MutationQueueItem from './models/MutationQueueItem';

export interface EnqueueMutationParams {
  schoolId: number;
  actorId: string;
  deviceId: string;
  entityType: string;
  entityId: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  baseVersion?: number;
  payload: Record<string, any>;
  dependencyIds?: string[];
}

export class MutationQueueManager {
  /**
   * Enqueue a new mutation into the durable queue.
   */
  static async enqueue(params: EnqueueMutationParams): Promise<MutationQueueItem> {
    const mutationId = Crypto.randomUUID();
    const idempotencyKey = `idem_${params.entityType}_${params.entityId}_${mutationId.slice(0, 8)}_${Date.now()}`;
    const payloadJson = JSON.stringify(params.payload);
    const payloadHash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      payloadJson
    );

    return await database.write(async () => {
      const queueCollection = database.collections.get<MutationQueueItem>('mutation_queue');

      // Get highest local sequence to maintain strict ordering
      const [latest] = await queueCollection
        .query(Q.sortBy('local_sequence', Q.desc), Q.take(1))
        .fetch();
      const nextSequence = (latest?.localSequence ?? 0) + 1;

      return await queueCollection.create((item) => {
        item.mutationId = mutationId;
        item.idempotencyKey = idempotencyKey;
        item.schoolId = params.schoolId;
        item.actorId = params.actorId;
        item.deviceId = params.deviceId;
        item.entityType = params.entityType;
        item.entityId = params.entityId;
        item.operation = params.operation;
        item.baseVersion = params.baseVersion;
        item.payloadJson = payloadJson;
        item.payloadHash = payloadHash;
        item.dependencyIdsJson = params.dependencyIds ? JSON.stringify(params.dependencyIds) : undefined;
        item.localSequence = nextSequence;
        item.status = 'queued';
        item.attemptCount = 0;
        item.nextAttemptAt = Date.now();
      });
    });
  }

  /**
   * Fetch ready queued items for transmission.
   */
  static async getNextBatch(limit = 25): Promise<MutationQueueItem[]> {
    const now = Date.now();
    return await database.collections
      .get<MutationQueueItem>('mutation_queue')
      .query(
        Q.or(
          Q.where('status', 'queued'),
          Q.and(Q.where('status', 'retry_scheduled'), Q.where('next_attempt_at', Q.lte(now)))
        ),
        Q.sortBy('local_sequence', Q.asc),
        Q.take(limit)
      )
      .fetch();
  }

  /**
   * Mark batch items as in-flight.
   */
  static async markInFlight(items: MutationQueueItem[]): Promise<void> {
    await database.write(async () => {
      await Promise.all(
        items.map((item) =>
          item.update((record) => {
            record.status = 'in_flight';
            record.attemptCount += 1;
          })
        )
      );
    });
  }

  /**
   * Acknowledge successful server commit and purge from queue.
   */
  static async acknowledge(mutationId: string): Promise<void> {
    await database.write(async () => {
      const items = await database.collections
        .get<MutationQueueItem>('mutation_queue')
        .query(Q.where('mutation_id', mutationId))
        .fetch();

      for (const item of items) {
        await item.destroyPermanently();
      }
    });
  }

  /**
   * Schedule retry with exponential backoff and jitter.
   */
  static async scheduleRetry(
    mutationId: string,
    currentAttempts: number,
    errorCode?: string,
    errorMessage?: string
  ): Promise<void> {
    // 500ms * 2^attempts + jitter, capped at 30 seconds
    const backoffMs = Math.min(30000, 500 * Math.pow(2, currentAttempts));
    const jitter = Math.floor(Math.random() * 500);
    const nextAttemptAt = Date.now() + backoffMs + jitter;

    await database.write(async () => {
      const items = await database.collections
        .get<MutationQueueItem>('mutation_queue')
        .query(Q.where('mutation_id', mutationId))
        .fetch();

      for (const item of items) {
        await item.update((record) => {
          record.status = 'retry_scheduled';
          record.nextAttemptAt = nextAttemptAt;
          record.lastErrorCode = errorCode;
          record.lastErrorMessage = errorMessage;
        });
      }
    });
  }

  /**
   * Mark mutation in conflict state for user review.
   */
  static async markConflict(
    mutationId: string,
    errorCode: string,
    errorMessage: string
  ): Promise<void> {
    await database.write(async () => {
      const items = await database.collections
        .get<MutationQueueItem>('mutation_queue')
        .query(Q.where('mutation_id', mutationId))
        .fetch();

      for (const item of items) {
        await item.update((record) => {
          record.status = 'conflict';
          record.lastErrorCode = errorCode;
          record.lastErrorMessage = errorMessage;
        });
      }
    });
  }
}

export default MutationQueueManager;
