import { localLanguage, isNamma } from '../../config/language';
import { activityKind, completedActivity, defaultSelectedDate, filterActivities, monthShift, rate, uniqueActivities } from './model';
import { attendanceReportHtml, attendanceReportPages } from './reportHtml';
import { attendancePalette } from './palette';
import { attendanceCopy } from './copy';
import { calendarFixture, dayFixture, examFixture } from './fixtures.test-data';

it('keeps future attendance unselected and uses the school-local today', () => {
  expect(defaultSelectedDate(calendarFixture.days, '2026-11-15')).toBe('2026-11-15');
  expect(defaultSelectedDate([dayFixture('2026-11-18', 'UPCOMING')], '2026-11-15')).toBeNull();
  expect(monthShift('2026-12', 1)).toBe('2027-01');
});
it('keeps event lifecycle separate from event dates, with upcoming ascending and completed descending', () => {
  const events = [examFixture, { ...examFixture, id: 'past1', start_date: '2026-11-10', end_date: '2026-11-10', is_all_day: true },
    { ...examFixture, id: 'past2', start_date: '2026-11-12', end_date: '2026-11-12', is_all_day: true }, { ...examFixture, id: 'soon', start_date: '2026-11-16', end_date: '2026-11-16', is_all_day: true }];
  expect(filterActivities(events, 'EXAM', 'ALL', '2026-11-15', Date.parse('2026-11-15')).map(e => e.id)).toEqual(['soon','exam-1','past2','past1']);
  expect(completedActivity({ ...examFixture, is_all_day: true }, '2026-11-18')).toBe(false);
  expect(activityKind({ ...examFixture, event_type: 'TEST' })).toBe('EXAM');
});
it('includes generated weekly holidays in holiday browsing without inventing attendance', () => {
  expect(uniqueActivities(calendarFixture.days).some(e => e.id === 'weekly:2026-11-15')).toBe(true);
  expect(calendarFixture.days.find(d => d.date === '2026-11-15')!.attendance).toBeNull();
});
it('keeps the precise backend percentage and neutral no-data presentation', () => {
  expect(rate(87.5)).toBe('87.5%'); expect(rate(null)).toBe('—'); expect(rate(0)).toBe('0.0%');
});
it('exports the same snapshot, selected range, policy, marked/pending counts and escaped identity', () => {
  const data = { ...calendarFixture, student: { ...calendarFixture.student, student_name: '<script>alert(1)</script>' }, from_date: '2026-11-05', to_date: '2026-11-14' };
  const html = attendanceReportHtml(data, 'en');
  expect(html).toContain('85.0%'); expect(html).toContain('2026-11-05 — 2026-11-14');
  expect(html).toContain('Awaiting submission'); expect(html).toContain('attendance-calendar-v1');
  expect(html).not.toContain('<script>'); expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('Class 5 / A'); expect(html).toContain('Asia/Kolkata');
});
it('paginates long reports and includes translated labels and page counts', () => {
  const data = { ...calendarFixture, days: Array.from({ length: 31 }, (_, i) => dayFixture(`2026-11-${String(i + 1).padStart(2, '0')}`, 'present')) };
  expect(attendanceReportPages(data, 'en')).toHaveLength(6);
  expect(attendanceReportHtml(data, localLanguage)).toContain(isNamma ? 'ಹಾಜರಾತಿ ವರದಿ' : 'హాజరు నివేదిక');
  expect(Object.keys(attendanceCopy(localLanguage))).toEqual(Object.keys(attendanceCopy('en')));
});
it('maintains text contrast for every status in both themes', () => {
  const luminance = (hex: string) => {
    const rgb = [1,3,5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  };
  for (const theme of Object.values(attendancePalette)) for (const [key, value] of Object.entries(theme)) {
    if (typeof value === 'string') continue;
    const a = luminance(value.ink), b = luminance(value.bg);
    expect({ key, ratio: (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05) }.ratio).toBeGreaterThanOrEqual(4.5);
  }
});
