import type { ExamListEntry, SubjectResult } from '@/src/services/resultService';

export function resultNumber(value: number | string | null | undefined) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function scorePercent(obtained: number | string | null, maximum: number | string) {
  const marks = resultNumber(obtained);
  const max = resultNumber(maximum);
  return marks !== null && marks >= 0 && max !== null && max > 0 ? (marks / max) * 100 : null;
}

export function examDate(exam: ExamListEntry) {
  return exam.start_date || exam.end_date;
}

function examTime(exam: ExamListEntry) {
  const time = Date.parse(examDate(exam));
  return Number.isFinite(time) ? time : -Infinity;
}

function roundNumber(exam: ExamListEntry) {
  const prefixes: Record<string, string> = {
    fa_results: 'FA|Formative Assessment',
    sa_results: 'SA|Summative Assessment',
    slip_test: 'ST|Slip Test',
    weekend: 'W|Weekend',
  };
  const prefix = prefixes[exam.exam_type];
  if (!prefix) return null;
  const match = exam.name.match(new RegExp(`^(?:${prefix})[ ._-]*(\\d+)(?=$|[ :._–—-])`, 'i'));
  return match ? Number(match[1]) : null;
}

export function sortResultExams(exams: ExamListEntry[]) {
  return [...exams].sort((left, right) => {
    const leftTime = examTime(left);
    const rightTime = examTime(right);
    if (leftTime !== rightTime) return leftTime > rightTime ? -1 : 1;
    return (roundNumber(right) ?? 0) - (roundNumber(left) ?? 0);
  });
}

export function previousResultExam(current: ExamListEntry, exams: ExamListEntry[]) {
  if (!current.academic_year) return null;
  const candidates = exams.filter(exam => exam.id !== current.id
    && exam.exam_type === current.exam_type && exam.academic_year === current.academic_year);
  const currentRound = roundNumber(current);
  if (currentRound !== null) {
    const previous = candidates.filter(exam => roundNumber(exam) === currentRound - 1);
    if (previous.length === 1) return previous[0];
    const currentTime = examTime(current);
    const dated = sortResultExams(previous.filter(exam => examTime(exam) < currentTime && Number.isFinite(examTime(exam))));
    return dated.length && (dated.length === 1 || examTime(dated[0]) !== examTime(dated[1])) ? dated[0] : null;
  }
  const dated = sortResultExams(candidates.filter(exam => examTime(exam) < examTime(current) && Number.isFinite(examTime(exam))));
  return dated[0] && (dated.length === 1 || examTime(dated[0]) !== examTime(dated[1])) ? dated[0] : null;
}

const subjectKey = (subject: SubjectResult) => subject.subject.trim().replace(/\s+/g, ' ').toLowerCase();

function uniqueSubjects(subjects: SubjectResult[]) {
  const rows = new Map<string, SubjectResult | null>();
  for (const subject of subjects) {
    const key = subjectKey(subject);
    if (key) rows.set(key, rows.has(key) ? null : subject);
  }
  return rows;
}

const roundPoints = (value: number) => (Math.sign(value) * Math.round(Math.abs(value) * 10)) / 10 || 0;

export function compareResultSubjects(current: SubjectResult[], previous: SubjectResult[]) {
  const currentByName = uniqueSubjects(current);
  const previousByName = uniqueSubjects(previous);
  const rows = current.map(subject => {
    const key = subjectKey(subject);
    const earlier = currentByName.get(key) ? previousByName.get(key) ?? null : null;
    const currentScore = subject.is_absent ? null : scorePercent(subject.marks_obtained, subject.max_marks);
    const previousScore = !earlier || earlier.is_absent ? null : scorePercent(earlier.marks_obtained, earlier.max_marks);
    const comparison = currentScore === null || previousScore === null ? null : {
      current: currentScore,
      previous: previousScore,
      delta: roundPoints(currentScore - previousScore),
    };
    return { subject, earlier, comparison };
  });

  let count = 0;
  let currentTotal = 0;
  let previousTotal = 0;
  for (const { comparison } of rows) {
    if (!comparison) continue;
    count += 1;
    currentTotal += comparison.current;
    previousTotal += comparison.previous;
  }
  const overall = count ? {
    current: currentTotal / count,
    previous: previousTotal / count,
    delta: roundPoints((currentTotal - previousTotal) / count),
    count,
  } : null;
  return { rows, overall };
}
