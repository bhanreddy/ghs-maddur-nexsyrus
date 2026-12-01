/**
 * curriculumAnalyticsClient.ts
 * Clean client-side interface for emitting curriculum analytics events.
 * 
 * Features:
 * - Anti-rerender session de-duplication cache (prevents duplicate events on component re-mount/tab changes)
 * - Transparent offline queueing via CurriculumAnalyticsQueue
 * - Strictly typed method signatures
 */

import { curriculumAnalyticsQueue } from './curriculumAnalyticsQueue';
import {
  CURRENT_CURRICULUM_EVENT_VERSION,
  ResourceType,
} from './curriculumAnalyticsContracts';

interface DeduplicationRecord {
  lastEmittedAt: number;
}

class CurriculumAnalyticsClient {
  // In-memory cache to debounce re-renders (maps entityId -> lastEmittedAt timestamp)
  private lessonOpenDebounceMap = new Map<string, DeduplicationRecord>();
  private resourceUsageDebounceMap = new Map<string, DeduplicationRecord>();

  private readonly LESSON_COOLDOWN_MS = 60000; // 60 seconds debounce window for same lesson
  private readonly RESOURCE_COOLDOWN_MS = 15000; // 15 seconds debounce window for same resource

  /**
   * Track: curriculum.lesson_opened
   * Safe against rapid re-renders and re-mounts.
   */
  async trackLessonOpened({
    lessonId,
    chapterId = null,
    subjectId = null,
    gradeId = null,
    classId = null,
    actorType = 'student',
    entrySource = 'direct_navigation',
    sessionId = null,
    force = false,
  }: {
    lessonId: string;
    chapterId?: string | null;
    subjectId?: string | null;
    gradeId?: string | null;
    classId?: string | null;
    actorType?: 'student' | 'teacher' | 'admin' | 'parent' | 'system';
    entrySource?: string;
    sessionId?: string | null;
    force?: boolean;
  }): Promise<{ queued: boolean; eventId?: string; reason?: string }> {
    const now = Date.now();
    const existing = this.lessonOpenDebounceMap.get(lessonId);

    if (!force && existing && now - existing.lastEmittedAt < this.LESSON_COOLDOWN_MS) {
      return {
        queued: false,
        reason: 'Debounced: Lesson opened recently within session cooldown window',
      };
    }

    this.lessonOpenDebounceMap.set(lessonId, { lastEmittedAt: now });

    const item = await curriculumAnalyticsQueue.enqueueEvent({
      event_name: 'curriculum.lesson_opened',
      event_version: CURRENT_CURRICULUM_EVENT_VERSION,
      entity_type: 'LESSON',
      entity_id: String(lessonId),
      session_id: sessionId,
      source_app: 'schoolims_mobile',
      source_version: '1.0.0',
      payload: {
        lesson_id: String(lessonId),
        chapter_id: chapterId ? String(chapterId) : null,
        subject_id: subjectId ? String(subjectId) : null,
        grade_id: gradeId ? String(gradeId) : null,
        class_id: classId ? String(classId) : null,
        actor_type: actorType,
        entry_source: entrySource,
      },
    });

    return { queued: true, eventId: item.event.event_id };
  }

  /**
   * Track: curriculum.resource_used
   * Safe against rapid repeated triggers.
   */
  async trackResourceUsed({
    resourceId,
    resourceType,
    lessonId = null,
    usageAction = 'opened',
    durationSeconds = 0,
    completionPercent = 0,
    sessionId = null,
    force = false,
  }: {
    resourceId: string;
    resourceType: ResourceType;
    lessonId?: string | null;
    usageAction?: 'opened' | 'started' | 'progressed' | 'completed' | 'downloaded';
    durationSeconds?: number;
    completionPercent?: number;
    sessionId?: string | null;
    force?: boolean;
  }): Promise<{ queued: boolean; eventId?: string; reason?: string }> {
    const now = Date.now();
    const cacheKey = `${resourceId}_${usageAction}`;
    const existing = this.resourceUsageDebounceMap.get(cacheKey);

    // If opened action and triggered within cooldown window, ignore
    if (
      !force &&
      usageAction === 'opened' &&
      existing &&
      now - existing.lastEmittedAt < this.RESOURCE_COOLDOWN_MS
    ) {
      return {
        queued: false,
        reason: 'Debounced: Resource opened recently within cooldown window',
      };
    }

    this.resourceUsageDebounceMap.set(cacheKey, { lastEmittedAt: now });

    const item = await curriculumAnalyticsQueue.enqueueEvent({
      event_name: 'curriculum.resource_used',
      event_version: CURRENT_CURRICULUM_EVENT_VERSION,
      entity_type: 'RESOURCE',
      entity_id: String(resourceId),
      session_id: sessionId,
      source_app: 'schoolims_mobile',
      source_version: '1.0.0',
      payload: {
        resource_id: String(resourceId),
        resource_type: resourceType,
        lesson_id: lessonId ? String(lessonId) : null,
        usage_action: usageAction,
        duration_seconds: durationSeconds,
        completion_percent: completionPercent,
      },
    });

    return { queued: true, eventId: item.event.event_id };
  }

  /**
   * Manually flush offline analytics queue.
   */
  async flushQueue() {
    return curriculumAnalyticsQueue.flushQueue();
  }

  /**
   * Get count of pending offline events.
   */
  getPendingCount(): number {
    return curriculumAnalyticsQueue.getPendingCount();
  }
}

export const CurriculumAnalytics = new CurriculumAnalyticsClient();
export default CurriculumAnalytics;
