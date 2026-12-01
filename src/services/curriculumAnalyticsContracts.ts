/**
 * curriculumAnalyticsContracts.ts
 * Strongly typed contracts for the Curriculum Analytics Event Backbone.
 * Canonical Event Vocabulary (Version: 1)
 */

export const CURRENT_CURRICULUM_EVENT_VERSION = 1;

export type CurriculumEventName =
  | 'curriculum.lesson_opened'
  | 'curriculum.resource_used'
  | 'curriculum.assessment_attempted'
  | 'curriculum.mastery_changed'
  | 'curriculum.plan_delayed';

export type QueueItemStatus =
  | 'PENDING'
  | 'SENDING'
  | 'SENT'
  | 'FAILED_RETRYABLE'
  | 'FAILED_PERMANENT';

// ─── Payloads ────────────────────────────────────────────────────────────────

export interface LessonOpenedPayload {
  lesson_id: string;
  chapter_id?: string | null;
  subject_id?: string | null;
  grade_id?: string | null;
  class_id?: string | null;
  actor_type?: 'student' | 'teacher' | 'admin' | 'parent' | 'system';
  entry_source?: string;
}

export type ResourceType =
  | 'video'
  | 'pdf'
  | 'image'
  | 'worksheet'
  | 'interactive'
  | 'audio'
  | 'link'
  | 'presentation'
  | 'document'
  | 'simulation';

export interface ResourceUsedPayload {
  resource_id: string;
  resource_type: ResourceType;
  lesson_id?: string | null;
  usage_action?: 'opened' | 'started' | 'progressed' | 'completed' | 'downloaded';
  duration_seconds?: number | null;
  completion_percent?: number | null;
}

export interface AssessmentAttemptedPayload {
  assessment_id: string;
  attempt_id: string;
  student_id: string;
  attempt_number?: number;
  assessment_type?: string;
  score: number;
  max_score: number;
  percentage: number;
  status?: string;
  duration_seconds?: number | null;
  submitted_at: string;
}

export interface MasteryChangedPayload {
  student_id: string;
  competency_id: string;
  previous_score?: number | null;
  new_score: number;
  previous_level?: string | null;
  new_level: string;
  change_direction: 'UP' | 'DOWN' | 'MAINTAINED' | 'INITIAL';
  reason: string;
  evidence_ids?: string[];
  mastery_model_version?: string;
}

export interface PlanDelayedPayload {
  academic_plan_id: string;
  class_id: string;
  section_id: string;
  subject_id: string;
  teacher_id?: string | null;
  previous_state?: string;
  new_state: 'DELAYED';
  expected_progress: number;
  actual_progress: number;
  variance: number;
  projected_delay_days: number;
  delay_reason: string;
  calendar_adjustments?: Record<string, any> | null;
}

export type AnyCurriculumPayload =
  | LessonOpenedPayload
  | ResourceUsedPayload
  | AssessmentAttemptedPayload
  | MasteryChangedPayload
  | PlanDelayedPayload;

// ─── Event Envelope ──────────────────────────────────────────────────────────

export interface CurriculumEventEnvelope<TPayload = AnyCurriculumPayload> {
  event_id: string;
  event_name: CurriculumEventName;
  event_version: number;
  school_id: number;
  academic_year_id?: string | null;
  actor_id?: string | null;
  actor_role?: string | null;
  entity_type: string;
  entity_id: string;
  session_id?: string | null;
  correlation_id?: string | null;
  source_app: string;
  source_version?: string | null;
  occurred_at: string;
  received_at?: string;
  payload: TPayload;
}

// ─── Queue Item ──────────────────────────────────────────────────────────────

export interface QueuedAnalyticsEvent {
  queue_id: string;
  event: CurriculumEventEnvelope;
  status: QueueItemStatus;
  attempt_count: number;
  next_retry_at: number;
  last_error?: string | null;
  created_at: number;
}

// ─── Batch Ingestion API Types ────────────────────────────────────────────────

export interface BatchEventIngestionRequest {
  source_app?: string;
  events: Array<Partial<CurriculumEventEnvelope>>;
}

export interface BatchEventIngestionResponse {
  accepted: string[];
  duplicates: string[];
  rejected: Array<{
    index: number;
    event_id: string | null;
    event_name: string;
    error: string;
  }>;
  summary: {
    total: number;
    accepted_count: number;
    duplicate_count: number;
    rejected_count: number;
  };
}
