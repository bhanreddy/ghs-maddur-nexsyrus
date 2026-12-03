import type { ExamListEntry, SubjectResult } from '@/src/services/resultService';
import { compareResultSubjects, previousResultExam, sortResultExams } from './resultComparison';

function exam(name: string, start_date: string, overrides: Partial<ExamListEntry> = {}): ExamListEntry {
  return { id: name, name, exam_type: 'fa_results', start_date, end_date: '', status: 'completed', academic_year: '2026–27', subjects_count: 3, total_obtained: '49', total_max: '75', percentage: '65.33', ...overrides };
}

function subject(subject: string, marks_obtained: number | string | null, max_marks: number | string, is_absent = false): SubjectResult {
  return { subject, marks_obtained, max_marks, is_absent, passing_marks: 10, percentage: null, passed: true };
}

it('matches FA 2 with FA 1 of the same year regardless of API order or name spacing', () => {
  const current = exam('FA 2', '2026-10-18');
  const earlier = exam('FA-1', '2026-08-20');
  const otherYear = exam('FA-1', '2025-08-20', { id: 'older', academic_year: '2025–26' });
  const sa = exam('SA-1', '2026-09-10', { exam_type: 'sa_results' });
  const exams = [otherYear, exam('FA-3', '2026-12-01'), current, earlier, sa];
  expect(previousResultExam(current, exams)).toBe(earlier);
  expect(previousResultExam(earlier, exams)).toBeNull();
  expect(previousResultExam(exams[1], [exams[1], earlier])).toBeNull();
});

it('orders exams by date and compares custom exams to the nearest earlier same-year exam', () => {
  const custom = (name: string, date: string) => exam(name, date, { exam_type: 'special' });
  const earlier = custom('Science quiz', '2026-07-01');
  const previous = custom('Spelling quiz', '2026-08-01');
  const current = custom('General knowledge quiz', '2026-09-01');
  const undated = custom('Undated quiz', '');
  const entries = [undated, earlier, current, previous];
  expect(sortResultExams(entries)).toEqual([current, previous, earlier, undated]);
  expect(previousResultExam(current, entries)).toBe(previous);
  expect(previousResultExam(undated, entries)).toBeNull();
});

it('normalizes different maximum marks, compares common scored subjects, and keeps legitimate zeroes', () => {
  const current = [subject(' Mathematics ', '18.5', '25'), subject('English', 20, 25), subject('Science', 0, 25), subject('Social', 15, 25), subject('Telugu', null, 25, true)];
  const previous = [subject('Mathematics', 12, 20), subject('English', 18, 20), subject('Science', '0', 30), subject('Telugu', 16, 20)];
  const { rows, overall } = compareResultSubjects(current, previous);
  expect(rows.map(row => row.comparison?.delta ?? null)).toEqual([14, -10, 0, null, null]);
  expect(overall).toMatchObject({ count: 3, delta: 1.3, previous: 50 });
  expect(overall?.current).toBeCloseTo(51.333);
});

it('does not infer a change from missing, absent, ambiguous or unscorable marks', () => {
  const current = [subject('English', 12, 20), subject('Mathematics', 12, 20), subject('Science', 0, 0), subject('Telugu', null, 25)];
  const previous = [subject('English', null, 20, true), subject('Mathematics', 5, 20), subject('Mathematics', 9, 20), subject('Science', 10, 20), subject('Telugu', 12, 20)];
  const { rows, overall } = compareResultSubjects(current, previous);
  expect(overall).toBeNull();
  expect(rows.every(row => row.comparison === null)).toBe(true);
});
