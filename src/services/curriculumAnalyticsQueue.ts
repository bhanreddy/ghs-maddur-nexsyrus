/**
 * curriculumAnalyticsQueue.ts
 * Offline-first, persistent event queue for Curriculum Analytics.
 * 
 * Invariants:
 * - Generates client-side event_id (UUID v4) before network transmission for idempotent deduplication.
 * - Survives app restart via AsyncStorage persistence.
 * - Automatic background drain upon network reconnection via NetInfo.
 * - Batches up to 50 events per request.
 * - Capped exponential backoff with jitter for retryable errors.
 * - Drops or marks permanent failures to avoid queue poisoning.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { api } from './apiClient';
import { SCHOOL_ID } from '../constants/school';
import type {
  CurriculumEventEnvelope,
  QueuedAnalyticsEvent,
  BatchEventIngestionResponse,
} from './curriculumAnalyticsContracts';

const STORAGE_KEY = '@schoolims_curriculum_analytics_queue_v1';
const MAX_BATCH_SIZE = 50;
const MAX_RETRY_ATTEMPTS = 5;
const BASE_RETRY_DELAY_MS = 2000;
const MAX_RETRY_DELAY_MS = 60000;

function generateUUID(): string {
  if (Crypto && typeof Crypto.randomUUID === 'function') {
    return Crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

class CurriculumAnalyticsQueue {
  private queue: QueuedAnalyticsEvent[] = [];
  private isProcessing = false;
  private isInitialized = false;
  private netInfoSubscribed = false;

  constructor() {
    this.init();
  }

  private async init() {
    await this.loadQueue();
    this.isInitialized = true;

    if (!this.netInfoSubscribed) {
      this.netInfoSubscribed = true;
      NetInfo.addEventListener((state) => {
        if (state.isConnected && state.isInternetReachable !== false) {
          this.flushQueue();
        }
      });
    }
  }

  private async loadQueue(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.queue = JSON.parse(raw);
      }
    } catch (err) {
      console.warn('[CurriculumAnalyticsQueue] Failed to load queue from storage:', err);
    }
  }

  private async persistQueue(): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(this.queue));
    } catch (err) {
      console.warn('[CurriculumAnalyticsQueue] Failed to persist queue to storage:', err);
    }
  }

  /**
   * Enqueue a new curriculum analytics event.
   * Generates deterministic event_id before queueing.
   */
  async enqueueEvent(
    partialEvent: Omit<CurriculumEventEnvelope, 'event_id' | 'school_id' | 'occurred_at'> & {
      event_id?: string;
      school_id?: number;
      occurred_at?: string;
    }
  ): Promise<QueuedAnalyticsEvent> {
    if (!this.isInitialized) {
      await this.loadQueue();
      this.isInitialized = true;
    }

    const eventId = partialEvent.event_id || `evt_${generateUUID()}`;
    const occurredAt = partialEvent.occurred_at || new Date().toISOString();
    const schoolId = partialEvent.school_id || Number(SCHOOL_ID) || 1;

    const fullEvent: CurriculumEventEnvelope = {
      ...partialEvent,
      event_id: eventId,
      school_id: schoolId,
      occurred_at: occurredAt,
    };

    const queuedItem: QueuedAnalyticsEvent = {
      queue_id: `q_${generateUUID()}`,
      event: fullEvent,
      status: 'PENDING',
      attempt_count: 0,
      next_retry_at: Date.now(),
      created_at: Date.now(),
    };

    this.queue.push(queuedItem);
    await this.persistQueue();

    // Trigger immediate drain if online
    this.flushQueue().catch(() => {});

    return queuedItem;
  }

  /**
   * Flush pending events to backend batch ingestion endpoint.
   */
  async flushQueue(): Promise<{
    processed: number;
    accepted: number;
    duplicates: number;
    rejected: number;
    remaining: number;
  }> {
    if (this.isProcessing || this.queue.length === 0) {
      return {
        processed: 0,
        accepted: 0,
        duplicates: 0,
        rejected: 0,
        remaining: this.queue.length,
      };
    }

    // Check connectivity first
    const net = await NetInfo.fetch();
    if (!net.isConnected || net.isInternetReachable === false) {
      return {
        processed: 0,
        accepted: 0,
        duplicates: 0,
        rejected: 0,
        remaining: this.queue.length,
      };
    }

    this.isProcessing = true;
    let acceptedTotal = 0;
    let duplicatesTotal = 0;
    let rejectedTotal = 0;

    try {
      const now = Date.now();
      // Select eligible items (PENDING or FAILED_RETRYABLE with next_retry_at <= now)
      const eligibleItems = this.queue
        .filter(
          (item) =>
            (item.status === 'PENDING' || item.status === 'FAILED_RETRYABLE') &&
            item.next_retry_at <= now
        )
        .slice(0, MAX_BATCH_SIZE);

      if (eligibleItems.length === 0) {
        return {
          processed: 0,
          accepted: 0,
          duplicates: 0,
          rejected: 0,
          remaining: this.queue.length,
        };
      }

      // Mark items as SENDING
      eligibleItems.forEach((item) => {
        item.status = 'SENDING';
      });
      await this.persistQueue();

      const payload = {
        source_app: 'schoolims_mobile',
        events: eligibleItems.map((item) => item.event),
      };

      try {
        const response = await api.post<BatchEventIngestionResponse>(
          '/curriculum/analytics/events/batch',
          payload,
          { silent: true }
        );

        const acceptedSet = new Set(response?.accepted || []);
        const duplicatesSet = new Set(response?.duplicates || []);
        const rejectedMap = new Map<string, string>();

        (response?.rejected || []).forEach((r) => {
          if (r.event_id) rejectedMap.set(r.event_id, r.error);
        });

        // Update items based on server feedback
        const remainingQueue: QueuedAnalyticsEvent[] = [];

        for (const item of this.queue) {
          const itemEventId = item.event.event_id;

          if (acceptedSet.has(itemEventId)) {
            acceptedTotal++;
            // Purge from queue
            continue;
          }

          if (duplicatesSet.has(itemEventId)) {
            duplicatesTotal++;
            // Duplicate means backend already has it; treat as successfully sent
            continue;
          }

          if (rejectedMap.has(itemEventId)) {
            rejectedTotal++;
            const errorMsg = rejectedMap.get(itemEventId) || 'Rejected by server';
            // Mark permanent failure, remove to prevent blocking queue
            item.status = 'FAILED_PERMANENT';
            item.last_error = errorMsg;
            continue;
          }

          // If was sending and neither accepted nor rejected, reset to pending
          if (item.status === 'SENDING') {
            item.status = 'PENDING';
          }
          remainingQueue.push(item);
        }

        this.queue = remainingQueue;
        await this.persistQueue();
      } catch (networkErr: any) {
        // Network or 5xx server failure
        console.warn('[CurriculumAnalyticsQueue] Batch network flush failed:', networkErr?.message || networkErr);
        const status = networkErr?.statusCode || networkErr?.status;
        const isPermanentClientError = status && status >= 400 && status < 500 && status !== 408 && status !== 429;

        for (const item of eligibleItems) {
          if (isPermanentClientError) {
            item.status = 'FAILED_PERMANENT';
            item.last_error = networkErr?.message || 'Client error';
          } else {
            item.attempt_count += 1;
            if (item.attempt_count >= MAX_RETRY_ATTEMPTS) {
              item.status = 'FAILED_PERMANENT';
              item.last_error = `Exceeded max retries (${MAX_RETRY_ATTEMPTS})`;
            } else {
              item.status = 'FAILED_RETRYABLE';
              // Exponential backoff with jitter
              const backoff = Math.min(
                MAX_RETRY_DELAY_MS,
                BASE_RETRY_DELAY_MS * Math.pow(2, item.attempt_count) + Math.random() * 1000
              );
              item.next_retry_at = Date.now() + backoff;
              item.last_error = networkErr?.message;
            }
          }
        }

        // Clean out permanently failed items
        this.queue = this.queue.filter((item) => item.status !== 'FAILED_PERMANENT');
        await this.persistQueue();
      }
    } finally {
      this.isProcessing = false;
    }

    return {
      processed: acceptedTotal + duplicatesTotal + rejectedTotal,
      accepted: acceptedTotal,
      duplicates: duplicatesTotal,
      rejected: rejectedTotal,
      remaining: this.queue.length,
    };
  }

  getPendingCount(): number {
    return this.queue.filter((i) => i.status === 'PENDING' || i.status === 'FAILED_RETRYABLE').length;
  }

  getQueueSnapshot(): QueuedAnalyticsEvent[] {
    return [...this.queue];
  }

  async clearQueue(): Promise<void> {
    this.queue = [];
    await this.persistQueue();
  }
}

export const curriculumAnalyticsQueue = new CurriculumAnalyticsQueue();
export default curriculumAnalyticsQueue;
