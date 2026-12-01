import { appSchema, tableSchema } from '@nozbe/watermelondb';

export default appSchema({
  version: 3,
  tables: [
    tableSchema({
      name: 'diary_entries',
      columns: [
        { name: 'class_section_id', type: 'string' },
        { name: 'entry_date', type: 'string' },
        { name: 'subject_id', type: 'string', isOptional: true },
        { name: 'title', type: 'string', isOptional: true },
        { name: 'title_te', type: 'string', isOptional: true },
        { name: 'content', type: 'string' },
        { name: 'content_te', type: 'string', isOptional: true },
        { name: 'homework_due_date', type: 'string', isOptional: true },
        { name: 'attachments', type: 'string', isOptional: true }, // Stored as JSON
        { name: 'subject_name', type: 'string', isOptional: true },
        { name: 'created_by', type: 'string' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'users',
      columns: [
        { name: 'email', type: 'string' },
        { name: 'first_name', type: 'string' },
        { name: 'last_name', type: 'string' },
        { name: 'display_name', type: 'string' },
        { name: 'role', type: 'string' },
        { name: 'photo_url', type: 'string', isOptional: true },
        { name: 'permissions', type: 'string', isOptional: true }, // JSON
      ],
    }),

    // --- Offline-First Cached Domain Tables ---
    tableSchema({
      name: 'cached_attendance',
      columns: [
        { name: 'server_id', type: 'string', isIndexed: true },
        { name: 'student_enrollment_id', type: 'string', isIndexed: true },
        { name: 'class_section_id', type: 'string', isIndexed: true },
        { name: 'attendance_date', type: 'string', isIndexed: true },
        { name: 'morning_status', type: 'string' },
        { name: 'afternoon_status', type: 'string' },
        { name: 'overall_status', type: 'string' },
        { name: 'marked_by', type: 'string' },
        { name: 'server_version', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'cached_students',
      columns: [
        { name: 'server_id', type: 'string', isIndexed: true },
        { name: 'first_name', type: 'string' },
        { name: 'last_name', type: 'string' },
        { name: 'class_section_id', type: 'string', isIndexed: true },
        { name: 'roll_number', type: 'string', isOptional: true },
        { name: 'status', type: 'string' },
        { name: 'server_version', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),

    // --- Durable Mutation Queue ---
    tableSchema({
      name: 'mutation_queue',
      columns: [
        { name: 'mutation_id', type: 'string', isIndexed: true },
        { name: 'idempotency_key', type: 'string', isIndexed: true },
        { name: 'school_id', type: 'number', isIndexed: true },
        { name: 'actor_id', type: 'string', isIndexed: true },
        { name: 'device_id', type: 'string' },
        { name: 'entity_type', type: 'string', isIndexed: true },
        { name: 'entity_id', type: 'string', isIndexed: true },
        { name: 'operation', type: 'string' }, // 'INSERT' | 'UPDATE' | 'DELETE'
        { name: 'base_version', type: 'number', isOptional: true },
        { name: 'payload_json', type: 'string' },
        { name: 'payload_hash', type: 'string' },
        { name: 'dependency_ids_json', type: 'string', isOptional: true },
        { name: 'local_sequence', type: 'number', isIndexed: true },
        { name: 'status', type: 'string', isIndexed: true }, // 'draft'|'queued'|'in_flight'|'ack'|'conflict'|'rejected'
        { name: 'attempt_count', type: 'number' },
        { name: 'next_attempt_at', type: 'number', isIndexed: true },
        { name: 'last_error_code', type: 'string', isOptional: true },
        { name: 'last_error_message', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),

    // --- Checkpoints & Tombstones ---
    tableSchema({
      name: 'sync_checkpoints',
      columns: [
        { name: 'domain', type: 'string', isIndexed: true },
        { name: 'last_cursor', type: 'string' },
        { name: 'server_time_ms', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'sync_tombstones',
      columns: [
        { name: 'entity_type', type: 'string', isIndexed: true },
        { name: 'entity_id', type: 'string', isIndexed: true },
        { name: 'deleted_at_ms', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'auth_leases',
      columns: [
        { name: 'role_code', type: 'string' },
        { name: 'permission_epoch', type: 'number' },
        { name: 'lease_expires_at', type: 'number' },
        { name: 'last_verified_at', type: 'number' },
      ],
    }),
  ],
});
