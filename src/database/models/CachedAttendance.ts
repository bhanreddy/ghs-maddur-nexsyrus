import { Model } from '@nozbe/watermelondb';
import { text, field, date } from '@nozbe/watermelondb/decorators';

export default class CachedAttendance extends Model {
  static table = 'cached_attendance';

  @text('server_id') serverId!: string;
  @text('student_enrollment_id') studentEnrollmentId!: string;
  @text('class_section_id') classSectionId!: string;
  @text('attendance_date') attendanceDate!: string;
  @text('morning_status') morningStatus!: string;
  @text('afternoon_status') afternoonStatus!: string;
  @text('overall_status') overallStatus!: string;
  @text('marked_by') markedBy!: string;
  @field('server_version') serverVersion!: number;
  @date('updated_at') updatedAt!: Date;
}
