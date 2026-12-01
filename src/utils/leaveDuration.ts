export type HalfDayPeriod = 'morning' | 'afternoon';

export function leaveDays(start: string, end: string, includesHalfDay = false): number {
  if (!start || !end || end.slice(0, 10) < start.slice(0, 10)) return 0;
  const utc = (value: string) => { const [y, m, d] = value.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((utc(end) - utc(start)) / 86400000) + 1 - (includesHalfDay ? 0.5 : 0);
}

export function formatLeaveDays(days: number): string {
  return days === 0.5 ? 'Half day' : `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function halfDayDescription(leave: { half_day?: boolean; half_day_date?: string | null; half_day_period?: string | null; start_date: string }): string {
  if (!leave.half_day || !['morning', 'afternoon'].includes(leave.half_day_period || '')) return '';
  const selectedDate = (leave.half_day_date || leave.start_date).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return '';
  const [y, m, d] = selectedDate.split('-').map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `${leave.half_day_period === 'morning' ? 'Morning' : 'Afternoon'} leave · ${date}`;
}
