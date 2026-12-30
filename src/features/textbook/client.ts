export interface TeachingContext {
  class_section_id: string;
  subject_id: string;
  class_name: string;
  section_name: string;
  subject_name: string;
}

export interface SubtractionModel {
  version: 1;
  type: 'subtract-tens-ones';
  minuend: number;
  subtrahend: number;
}

export interface PublishedPage {
  versionId: string;
  book: { id: string; stableId: string; revision: number; title: string; edition: string };
  page: { id: string; displayNumber: string; code: string; chapterId: string; layoutRevision: number };
  lesson: { id: string; title: string };
  activities: {
    id: string; revision: number; blockId: string; interactive?: SubtractionModel; title: string; instructions: string; skillCodes: string[];
  }[];
  skills: { code: string; title: string; prerequisites: string[]; competencyId: string }[];
}

const base = '/curriculum/published/page-links';
type Get = <T>(path: string, params: Record<string, string> | undefined, options: { silent: true }) => Promise<T>;

export function createTextbookClient(get: Get) {
  return {
    contexts: () => get<{ contexts: TeachingContext[]; classroomEnabled?: boolean }>(`${base}/contexts`, undefined, { silent: true }),
    resolve: (code: string, { class_section_id, subject_id }: TeachingContext) =>
      get<PublishedPage>(`${base}/resolve`, { code: code.trim().toUpperCase(), class_section_id, subject_id }, { silent: true }),
  };
}
export type TextbookClient = ReturnType<typeof createTextbookClient>;

export function lookupError(error: unknown): string {
  const { statusCode, code } = (error || {}) as { statusCode?: number; code?: string };
  if (statusCode === 0) return 'You’re offline. Reconnect and try again.';
  if (statusCode === 401 || statusCode === 403) return 'Access has changed. Close the textbook and refresh your assignments.';
  if (statusCode === 404) return 'No published page found. Check the code, class and subject.';
  if (code === 'AMBIGUOUS_PAGE') return 'This code matches multiple textbooks. Contact the curriculum team.';
  if (statusCode === 409) return 'The skill links need review. Contact the curriculum team.';
  if (statusCode === 422) return 'Check the page code and your selection.';
  return 'The textbook is unavailable. Try again.';
}
