import { Model } from '@nozbe/watermelondb';
import { text, field, date } from '@nozbe/watermelondb/decorators';

export default class MutationQueueItem extends Model {
  static table = 'mutation_queue';

  @text('mutation_id') mutationId!: string;
  @text('idempotency_key') idempotencyKey!: string;
  @field('school_id') schoolId!: number;
  @text('actor_id') actorId!: string;
  @text('device_id') deviceId!: string;
  @text('entity_type') entityType!: string;
  @text('entity_id') entityId!: string;
  @text('operation') operation!: string;
  @field('base_version') baseVersion?: number;
  @text('payload_json') payloadJson!: string;
  @text('payload_hash') payloadHash!: string;
  @text('dependency_ids_json') dependencyIdsJson?: string;
  @field('local_sequence') localSequence!: number;
  @text('status') status!: string; // 'draft'|'queued'|'in_flight'|'ack'|'conflict'|'rejected'
  @field('attempt_count') attemptCount!: number;
  @field('next_attempt_at') nextAttemptAt!: number;
  @text('last_error_code') lastErrorCode?: string;
  @text('last_error_message') lastErrorMessage?: string;
  @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  get parsedPayload(): any {
    try {
      return JSON.parse(this.payloadJson);
    } catch {
      return {};
    }
  }
}
