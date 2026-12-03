import { api } from './apiClient';
import { buildAccountsAssessmentPrint, type AccountsAssessmentPrintData } from '../utils/assessmentPrint';
import type { ResultRankingMethod } from '../utils/assessmentGrading';
import type { MarksPdfOrientation } from '../utils/assessmentMarksPrint';

export interface AccountsMarksExam {
  id: string;
  academic_year_id: string;
  name: string;
  exam_type: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  results_published: boolean;
  academic_year: string;
  subject_papers: number;
  class_count: number;
  section_count: number;
  class_ids: string[];
  class_section_ids?: string[];
}

export interface AccountsMarksClassSection {
  id: string;
  class_id: string;
  section_id: string;
  academic_year_id: string;
  class_name: string;
  section_name: string;
}

export type AccountsMarksResultFilter = 'all' | 'pass' | 'fail' | 'absent' | 'incomplete';
export type AccountsMarksPrintMode = 'original' | 'passing_criteria';
export type SpecialMarksPdfOrder = 'roll_number' | 'rank_asc';
export type SpecialMarksPdfLayout = 'by_section' | 'combined';

export interface AccountsMarksExportFilters {
  classId?: string;
  sectionId?: string;
  resultStatus: AccountsMarksResultFilter;
}

export interface AccountsMarksPrintFilters extends AccountsMarksExportFilters {
  marksMode?: AccountsMarksPrintMode;
  pdfOrder?: SpecialMarksPdfOrder;
  pdfLayout?: SpecialMarksPdfLayout;
}

export interface AccountsMarksContext {
  exams: AccountsMarksExam[];
  class_sections: AccountsMarksClassSection[];
  ranking_method: ResultRankingMethod;
}

export interface AccountsMarksPrintDocument {
  html: string;
  page_count: number;
  student_count: number;
  marks_mode?: AccountsMarksPrintMode;
  pdf_orientation?: MarksPdfOrientation;
}

const exportParams = (filters: AccountsMarksExportFilters) => {
  const params = new URLSearchParams({ result_status: filters.resultStatus });
  if (filters.classId) params.set('class_id', filters.classId);
  if (filters.sectionId) params.set('section_id', filters.sectionId);
  return params;
};

export const AccountsMarksService = {
  getContext: (): Promise<AccountsMarksContext> =>
    api.get('/results/accounts/marks-export/context', undefined, { silent: true }),

  getPrintDocument: async (
    exam: AccountsMarksExam,
    filters: AccountsMarksPrintFilters,
  ): Promise<AccountsMarksPrintDocument> => {
    const params = exportParams(filters);
    params.set('format', 'print');
    if (exam.exam_type === 'special') {
      if (filters.pdfOrder && filters.pdfOrder !== 'roll_number') params.set('pdf_order', filters.pdfOrder);
      if (filters.pdfLayout && filters.pdfLayout !== 'by_section') params.set('pdf_layout', filters.pdfLayout);
      return api.get<AccountsMarksPrintDocument>(
        `/results/accounts/exams/${exam.id}/marks/export?${params.toString()}`, undefined, { silent: true },
      );
    }
    params.set('renderer', 'client');
    const data = await api.get<AccountsAssessmentPrintData>(
      `/results/accounts/exams/${exam.id}/marks/export?${params.toString()}`, undefined, { silent: true },
    );
    return buildAccountsAssessmentPrint(data, { marksMode: filters.marksMode, resultStatus: filters.resultStatus });
  },

  exportSchoolMarks: async (
    exam: AccountsMarksExam,
    filters: AccountsMarksExportFilters,
  ): Promise<void> => {
    const safeExam = exam.name.replace(/[^A-Za-z0-9_-]+/g, '-');
    const params = exportParams(filters);
    return api.downloadFile(
      `/results/accounts/exams/${exam.id}/marks/export?${params.toString()}`,
      `${safeExam || 'exam'}-filtered-marks.xlsx`,
    );
  },
};
