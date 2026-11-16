export type AttendanceOutcome = 'present' | 'absent' | 'late' | 'half_day';
export type DayType = 'INSTRUCTIONAL' | 'SPECIAL_WORKING_DAY' | 'WEEKLY_HOLIDAY' | 'FIXED_HOLIDAY' | 'LOCAL_HOLIDAY' | 'EMERGENCY_CLOSURE' | 'OUTSIDE_ENROLLMENT';
export type DisplayStatus = AttendanceOutcome | 'NOT_MARKED' | 'HOLIDAY' | 'UPCOMING' | 'UNAVAILABLE';
export interface AcademicActivity {
  source_module?: 'EXAM' | 'EVENTS' | 'ACADEMIC_CALENDAR'; source_entity_id?: string;
  id: string; master_event_id?: string; title: string; title_te?: string | null;
  description?: string | null; description_te?: string | null; event_type: string;
  start_date: string; end_date: string; start_datetime?: string; end_datetime?: string;
  is_all_day: boolean; location?: string | null; holiday_type?: string | null;
  attachments: { name?: string; url?: string }[];
}
export interface AttendanceDay {
  date: string; day_type: DayType; is_attendance_expected: boolean; is_future: boolean;
  attendance_display_status: DisplayStatus; holiday_name?: string | null; holiday_name_te?: string | null;
  attendance: { status: AttendanceOutcome; marked_at: string | null; source_label: string; teacher_name?: string } | null;
  class_name: string | null; section_name: string | null; events: AcademicActivity[];
  conflict: boolean; has_record_conflict: boolean; half_day_weight: number; policy_version: string;
  submission_overdue?: boolean;
}
export interface AttendanceMetrics {
  scheduled_working_days: number; elapsed_working_days: number; remaining_working_days: number;
  marked_days: number; present: number; absent: number; late: number; half_day: number;
  not_marked: number; holidays: number; effective_present: number; attendance_percentage: number | null;
  conflicts: number; report_status: 'PROVISIONAL' | 'FINALIZED';
}
export interface AttendanceCalendarData {
  days: AttendanceDay[]; summary: AttendanceMetrics; months: (AttendanceMetrics & { month: string })[];
  student: { id: string; admission_no: string; student_name: string; school_name: string };
  academic_year: { id: string; code: string; start_date: string; end_date: string };
  from_date: string; to_date: string; timezone: string; school_today: string; generated_at: string; snapshot_hash: string;
  policy: { half_day_weight: number; show_teacher_name: boolean };
  calculation: { version: string; formula: string; policy_versions: string[]; excludes: string[] };
}
export interface CalendarCapabilities { enabled: boolean; timezone: string; school_today: string }
export interface AttendancePolicy {
  id?: string; effective_from: string; working_weekdays: number[]; half_day_weight: number;
  submission_cutoff: string | null; show_teacher_name: boolean; notify_exams: boolean; notify_holidays: boolean;
  quiet_start: string | null; quiet_end: string | null;
}
export type ActivityFilter = 'ALL' | 'present' | 'absent' | 'half_day' | 'NOT_MARKED' | 'EXAM' | 'HOLIDAY' | 'SCHOOL_EVENT';
export type ActivityPeriod = 'UPCOMING' | 'COMPLETED' | 'ALL';
