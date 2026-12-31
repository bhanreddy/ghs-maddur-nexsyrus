import { regionalText } from '../../config/language';
import type { AcademicActivity, ActivityFilter, ActivityPeriod, AttendanceDay } from './types';
export const monthShift = (month: string, offset: number) => {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
};
export const formatDay = (date: string, locale: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
export const rate = (value: number | null) => value == null ? '—' : `${value.toFixed(1)}%`;
export const isHoliday = (event: AcademicActivity) => ['HOLIDAY', 'VACATION'].includes(event.event_type) || !!event.holiday_type;
export const activityKind = (event: AcademicActivity) => isHoliday(event) ? 'HOLIDAY' : ['EXAM', 'TEST'].includes(event.event_type) ? 'EXAM' : 'SCHOOL_EVENT';
export const completedActivity = (event: AcademicActivity, today: string, now = Date.now()) =>
  event.is_all_day || !event.end_datetime ? event.end_date < today : new Date(event.end_datetime).getTime() < now;
export function uniqueActivities(days: AttendanceDay[]) {
  const weekly: AcademicActivity[] = days.filter(d => d.day_type === 'WEEKLY_HOLIDAY').map(d => ({
    id: `weekly:${d.date}`, title: 'Weekly holiday', title_te: regionalText('Weekly holiday'), event_type: 'HOLIDAY', start_date: d.date, end_date: d.date,
    is_all_day: true, holiday_type: 'WEEKLY', attachments: [],
  }));
  return [...new Map([...days.flatMap(day => day.events), ...weekly].map(e => [`${e.id}:${e.start_date}`, e])).values()];
}
export function filterActivities(events: AcademicActivity[], filter: ActivityFilter, period: ActivityPeriod, today: string, now = Date.now()) {
  return events.filter(e => (filter === 'ALL' || activityKind(e) === filter)
    && (period === 'ALL' || completedActivity(e, today, now) === (period === 'COMPLETED')))
    .sort((a, b) => {
      const doneA = completedActivity(a, today, now); const doneB = completedActivity(b, today, now);
      if (doneA !== doneB) return doneA ? 1 : -1;
      const order = `${a.start_date}:${a.start_datetime || ''}`.localeCompare(`${b.start_date}:${b.start_datetime || ''}`);
      return doneA ? -order : order;
    });
}
export function defaultSelectedDate(days: AttendanceDay[], today: string) {
  return days.find(d => d.date === today && d.day_type !== 'OUTSIDE_ENROLLMENT')?.date
    || days.filter(d => !d.is_future && d.day_type !== 'OUTSIDE_ENROLLMENT').at(-1)?.date || null;
}
