import { isLocal, regionalLabels } from '../../config/language';
const en = {
  title: 'Attendance & calendar', daily: 'Daily attendance', tap: 'Choose a date to see attendance and activities', today: 'Today',
  present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half Day', NOT_MARKED: 'Not Marked', HOLIDAY: 'Holiday',
  UPCOMING: 'Upcoming', UNAVAILABLE: 'Unavailable', EXAM: 'Examination', SCHOOL_EVENT: 'School event',
  pending: 'Awaiting school submission. This day is not counted as absent.', holiday: 'Attendance is not expected.', weekly: 'Weekly holiday',
  future: 'Upcoming school day. Attendance will be available after it is marked.', outside: 'No enrollment applies on this date.',
  marked: 'Marked', monthly: 'Monthly summary', summary: 'Period summary', markedDays: 'Marked days', pendingDays: 'Awaiting submission',
  scheduled: 'Scheduled working days', elapsed: 'Working days so far', remaining: 'Upcoming working days', holidays: 'Holidays',
  percentage: 'Attendance', formula: 'Half days use the school’s approved weight. Pending days, holidays and future days are excluded.',
  activities: 'Academic activities', view: 'View activities', ALL: 'All Activities', presentFilter: 'Present Days', absentFilter: 'Absent Days',
  halfFilter: 'Half Days', examFilter: 'Examinations', eventsFilter: 'School Events', COMPLETED: 'Completed', all: 'All',
  thisMonth: 'Selected month', allUpcoming: 'All upcoming', noActivities: 'No activities match these filters.', more: 'Show more',
  report: 'Attendance report', currentMonth: 'This month', yearToDate: 'Academic year to date', custom: 'Custom range',
  from: 'From Date', to: 'To Date', generate: 'Generate report', generating: 'Generating…', download: 'Download PDF', print: 'Print',
  rangeError: 'Choose dates within this academic year, ending no later than today. From Date must come before To Date.',
  PROVISIONAL: 'Provisional', FINALIZED: 'Finalized', provisional: 'This report is provisional until the school resolves pending entries and finalizes the period.',
  finalized: 'Attendance for this period has been finalized by the school.', noData: 'No marked attendance for this period.',
  months: 'Month-wise breakdown', days: 'Day-wise details', year: 'Academic-year summary', openYear: 'Load year-to-date summary',
  loading: 'Loading attendance…', error: 'Could not load attendance. Please try again.', retry: 'Try again',
  offline: 'Showing saved data. Reconnect and refresh for the latest attendance.', refreshed: 'Last refreshed',
  previous: 'Previous month', next: 'Next month', selectMonth: 'Choose month', close: 'Close', details: 'Activity details',
  location: 'Venue', instructions: 'Details', attachments: 'Attachments', conflict: 'The school is reviewing a calendar conflict. This report remains provisional.',
  exportError: 'Could not export the report. Try again.', generated: 'Generated', student: 'Student', admission: 'Admission number',
  class: 'Class / section', academicYear: 'Academic year', range: 'Date range', status: 'Status', policy: 'Calculation policy',
  page: 'Page', of: 'of', noAttendance: 'No attendance recorded', apply: 'Apply',
} as const;
const regional = regionalLabels(en);
export type AttendanceCopy = Record<keyof typeof en, string>;
export const attendanceCopy = (language: string): AttendanceCopy => isLocal(language) ? regional : en;
