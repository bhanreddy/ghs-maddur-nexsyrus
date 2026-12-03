import { AccountsMarksExam, AccountsMarksPrintFilters, AccountsMarksService } from './accountsMarksService';
import { api } from './apiClient';
import { buildAccountsAssessmentPrint } from '../utils/assessmentPrint';

jest.mock('./apiClient', () => ({ api: { get: jest.fn(), downloadFile: jest.fn() } }));
const exam = { id: 'exam-1', name: 'FA 1', exam_type: 'fa_results' } as AccountsMarksExam;
const printData = { print_data_version: 1 as const, exam, sections: [], formativeRows: [], rankingMethod: 'competition' as const };

describe('accounts marks print requests', () => {
  beforeEach(() => { jest.clearAllMocks(); (api.get as jest.Mock).mockResolvedValue(printData); });

  it('fetches a print document with the same class, section and result filters as Excel', async () => {
    const document = await AccountsMarksService.getPrintDocument(exam, { classId: 'class-4', sectionId: 'section-a', resultStatus: 'absent' });
    expect(api.get).toHaveBeenCalledWith('/results/accounts/exams/exam-1/marks/export?result_status=absent&class_id=class-4&section_id=section-a&format=print&renderer=client', undefined, { silent: true });
    expect(document).toEqual(buildAccountsAssessmentPrint(printData, { resultStatus: 'absent' }));
  });

  it('keeps the existing Excel export endpoint and download behavior', async () => {
    await AccountsMarksService.exportSchoolMarks(exam, { resultStatus: 'all' });
    expect(api.downloadFile).toHaveBeenCalledWith('/results/accounts/exams/exam-1/marks/export?result_status=all', 'FA-1-filtered-marks.xlsx');
  });

  it('uses the ranked Special Exam print document with the selected filters', async () => {
    const report = { html: '<html>Special marks</html>', page_count: 1, student_count: 1 };
    (api.get as jest.Mock).mockResolvedValueOnce(report);
    await expect(AccountsMarksService.getPrintDocument({ ...exam, exam_type: 'special' },
      { sectionId: 'section-a', resultStatus: 'pass' })).resolves.toBe(report);
    expect(api.get).toHaveBeenCalledWith('/results/accounts/exams/exam-1/marks/export?result_status=pass&section_id=section-a&format=print', undefined, { silent: true });
  });

  it.each([
    [{ pdfOrder: 'rank_asc' }, '&pdf_order=rank_asc'],
    [{ pdfLayout: 'combined' }, '&pdf_layout=combined'],
    [{ pdfOrder: 'rank_asc', pdfLayout: 'combined' }, '&pdf_order=rank_asc&pdf_layout=combined'],
  ] as const)('sends independent Special Exam PDF options %o', async (options, suffix) => {
    await AccountsMarksService.getPrintDocument({ ...exam, exam_type: 'special' }, {
      classId: 'class-4', resultStatus: 'pass', ...options,
    });
    expect(api.get).toHaveBeenLastCalledWith(`/results/accounts/exams/exam-1/marks/export?result_status=pass&class_id=class-4&format=print${suffix}`, undefined, { silent: true });
  });

  it('applies the selected print mode locally and can switch back to original', async () => {
    await AccountsMarksService.getPrintDocument(exam, { resultStatus: 'all', marksMode: 'passing_criteria' });
    expect(api.get).toHaveBeenLastCalledWith('/results/accounts/exams/exam-1/marks/export?result_status=all&format=print&renderer=client', undefined, { silent: true });
    await AccountsMarksService.getPrintDocument(exam, { resultStatus: 'all', marksMode: 'original' });
    expect(api.get).toHaveBeenLastCalledWith('/results/accounts/exams/exam-1/marks/export?result_status=all&format=print&renderer=client', undefined, { silent: true });
    const filters: AccountsMarksPrintFilters = { resultStatus: 'all', marksMode: 'passing_criteria' };
    await AccountsMarksService.exportSchoolMarks(exam, filters);
    expect(api.downloadFile).toHaveBeenLastCalledWith('/results/accounts/exams/exam-1/marks/export?result_status=all', 'FA-1-filtered-marks.xlsx');
  });
});
