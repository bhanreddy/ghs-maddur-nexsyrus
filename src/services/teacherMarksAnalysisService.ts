import { api } from './apiClient';
import { getActiveContextId } from './activeContextStore';

export interface MarksAssignment {
  class_section_id: string;
  class_name: string;
  section_name: string;
  subject_id: string;
  subject_name: string;
  academic_year_id: string;
  academic_year: string;
}

export interface AnalysisStudent {
  student_id: string;
  student_name: string;
  roll_number: number | null;
}

export interface AnalysisExam {
  id: string;
  name: string;
  type: string;
  date: string | null;
}

export interface MarksAnalysisScope {
  exams: (AnalysisExam & { has_marks: boolean })[];
  students: AnalysisStudent[];
}

export interface AnalysisMark {
  state: 'assessed' | 'absent' | 'medical_absence' | 'unsubmitted' | 'pending' | 'exempt' | 'withheld' | 'invalid';
  score: number | null;
  percentage: number | null;
  meets_pass_mark: boolean | null;
}

export interface MarkComparison {
  previous: { exam_name: string; percentage: number } | null;
  change: number | null;
}

export interface ExamStudentMark extends AnalysisStudent, AnalysisMark, MarkComparison {}

export interface ExamMarksAnalysis {
  exam: AnalysisExam;
  max_marks: number;
  passing_marks: number;
  summary: { assessed: number; average: number | null; at_pass_mark: number; absent: number };
  students: ExamStudentMark[];
}

export interface StudentAssessment extends AnalysisMark, Partial<MarkComparison> {
  exam: AnalysisExam;
  max_marks: number;
  passing_marks: number;
  components: {
    key: 'participation' | 'written_work' | 'project_work' | 'slip_test';
    score: number | null;
    max_marks: number;
  }[];
}

export interface StudentMarksAnalysis {
  student: AnalysisStudent;
  assessments: StudentAssessment[];
}

const root = '/results/teacher-marks-analysis';
type AssignmentScope = Pick<MarksAssignment, 'class_section_id' | 'subject_id'>;

export function createTeacherMarksAnalysisService(authUserId: string, staffId?: string) {
  async function read<T>(path: string, params?: AssignmentScope & { exam_id?: string; student_id?: string; exam_type?: string }) {
    const contextId = await getActiveContextId();
    return api.get<T>(`${root}/${path}`, params, {
      silent: true,
      timeoutMs: 20_000,
      transportIdentity: { authUserId, contextId },
      _staffPortalId: staffId,
    });
  }

  return {
    assignments: () => read<MarksAssignment[]>('context'),
    scope: (assignment: AssignmentScope) => read<MarksAnalysisScope>('scope', assignment),
    exam: (assignment: AssignmentScope, examId: string) =>
      read<ExamMarksAnalysis>('exam', { ...assignment, exam_id: examId }),
    student: (assignment: AssignmentScope, studentId: string, examType: string) =>
      read<StudentMarksAnalysis>('student', { ...assignment, student_id: studentId, exam_type: examType }),
  };
}
