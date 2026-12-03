import React, { useMemo, type ReactNode } from 'react';
import { useAuth } from '@/src/hooks/useAuth';
import { useStudentQuery } from '@/src/hooks/useStudentQuery';
import type { ExamListEntry, StudentResultDetail } from '@/src/services/resultService';
import { isStudentRole } from '@/src/utils/roleHelpers';
import { sortResultExams } from './resultComparison';

const emptyExams: ExamListEntry[] = [];

function useResultsStudent(enabled: boolean) {
  const { user, role } = useAuth();
  const userId = user?.userId;
  const context = user?.portalContexts?.activeContext;
  const contextStudent = context?.portal_type === 'student' ? context.student_id : null;
  const activeContextId = user?.portalContexts?.activeContextId ?? '';
  const parent = role === 'parent';
  const eligible = Boolean(userId && isStudentRole(role));
  const account = useStudentQuery<{ id?: string; profile?: { id?: string } }>(
    parent ? '/student/dashboard' : '/students/profile/me',
    `results:student:${activeContextId}:${role}`,
    180_000,
    userId,
    { enabled: enabled && eligible && !contextStudent },
  );
  const studentId = contextStudent ?? (parent ? account.data?.profile?.id : account.data?.id);
  return {
    userId,
    eligible,
    studentId: eligible ? studentId : undefined,
    missing: Boolean(account.data && !studentId),
    error: !contextStudent ? account.error : null,
    refetch: account.refetch,
  };
}

type ResultsStudentProps = { enabled: boolean; children: (student: ReturnType<typeof useResultsStudent>) => ReactNode };

export function ResultsStudentScope(props: ResultsStudentProps) {
  const { user, role } = useAuth();
  const contextId = user?.portalContexts?.activeContextId;
  return <ResultsStudentIdentity key={`${user?.userId}:${contextId}:${role}`} {...props} />;
}

function ResultsStudentIdentity({ enabled, children }: ResultsStudentProps) {
  return <>{children(useResultsStudent(enabled))}</>;
}

export function useResultExams(studentId: string, userId: string, type?: string) {
  const query = useStudentQuery<ExamListEntry[] | { records: ExamListEntry[] }>(
    `/results/list/student/${studentId}`,
    `results:list:${studentId}:${type}`,
    90_000,
    userId,
    { enabled: Boolean(type), query: { exam_type: type } },
  );
  const exams = useMemo(() => {
    if (!query.data || !type) return emptyExams;
    const rows = Array.isArray(query.data) ? query.data : query.data.records;
    return sortResultExams((rows ?? emptyExams).filter(exam => exam.exam_type === type));
  }, [query.data, type]);
  return { ...query, exams };
}

export function useExamResult(studentId: string, userId: string, examId?: string) {
  const query = useStudentQuery<{ results: StudentResultDetail[] }>(
    `/results/student/${studentId}`,
    `results:detail:${studentId}:${examId}`,
    90_000,
    userId,
    { enabled: Boolean(examId), query: { exam_id: examId } },
  );
  return { ...query, result: query.data?.results?.find(result => result.exam_id === examId) };
}
