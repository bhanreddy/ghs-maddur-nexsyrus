import type { AttendanceCalendarData, AcademicActivity, AttendanceDay, AttendanceMetrics } from './types';
export const examFixture: AcademicActivity = { id: 'exam-1', title: 'Mathematics Examination', title_te: 'గణిత పరీక్ష', event_type: 'EXAM',
  start_date: '2026-11-18', end_date: '2026-11-18', start_datetime: '2026-11-18T03:30:00Z', end_datetime: '2026-11-18T06:30:00Z', is_all_day: false, location: 'Room 5', attachments: [] };
export const metricsFixture: AttendanceMetrics = { scheduled_working_days: 26, elapsed_working_days: 12, remaining_working_days: 14,
  marked_days: 10, present: 8, absent: 1, half_day: 1, late: 0, not_marked: 2, holidays: 4, effective_present: 8.5,
  attendance_percentage: 85, conflicts: 0, report_status: 'PROVISIONAL' };
export const dayFixture = (date: string, status: AttendanceDay['attendance_display_status'], events: AcademicActivity[] = []): AttendanceDay => ({
  date, day_type: status === 'HOLIDAY' ? 'WEEKLY_HOLIDAY' : 'INSTRUCTIONAL', is_attendance_expected: status !== 'HOLIDAY', is_future: date > '2026-11-15',
  attendance_display_status: status, attendance: ['present','absent','half_day','late'].includes(status) ? { status: status as 'present', marked_at: `${date}T05:00:00Z`, source_label: 'School' } : null,
  events, class_name: 'Class 5', section_name: 'A', conflict: false, has_record_conflict: false, half_day_weight: 0.5, policy_version: 'default:1',
});
export const calendarFixture: AttendanceCalendarData = {
  student: { id: 'student-1', student_name: 'Ananya Reddy', school_name: 'Geethanjali High School', admission_no: 'GHS-001' },
  academic_year: { id: 'year-1', code: '2026–27', start_date: '2026-06-01', end_date: '2027-04-30' },
  from_date: '2026-11-01', to_date: '2026-11-30', school_today: '2026-11-15', timezone: 'Asia/Kolkata',
  generated_at: '2026-11-15T06:30:00Z', snapshot_hash: 'snapshot-1', policy: { half_day_weight: 0.5, show_teacher_name: false },
  calculation: { version: 'attendance-calendar-v1', formula: '(Present + Late + weighted Half Days) / marked days × 100', policy_versions: ['default:1'], excludes: ['NOT_MARKED','HOLIDAYS','FUTURE'] },
  days: [dayFixture('2026-11-12', 'present', [{ ...examFixture, id: 'past-exam', start_date: '2026-11-12', end_date: '2026-11-12', end_datetime: '2026-11-12T06:30:00Z' }]), dayFixture('2026-11-13', 'NOT_MARKED'), dayFixture('2026-11-14', 'half_day'), dayFixture('2026-11-15', 'HOLIDAY'), dayFixture('2026-11-18', 'UPCOMING', [examFixture])],
  summary: metricsFixture, months: [{ month: '2026-11', ...metricsFixture }],
};
