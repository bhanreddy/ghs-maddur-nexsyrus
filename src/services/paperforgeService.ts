import { api } from './apiClient';
import { Platform } from 'react-native';
import * as Print from 'expo-print';

export type QuestionType = 'MCQ' | 'VSA' | 'SA' | 'LA';
export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';
export type SectionChoiceType = 'internal' | 'external';
export type BloomLevel = 'KNOWLEDGE' | 'UNDERSTANDING' | 'APPLICATION' | 'ANALYSIS' | 'EVALUATION' | 'CREATION';

export interface BlueprintSection {
  subject: string;
  chapters: string[];
  question_type: QuestionType;
  count: number;
  marks_per_question: number;
  source_marks_per_question?: number;
  section_type?: string;
  paper_part?: 'A' | 'B';
  section_label?: string;
  choice?: { type: SectionChoiceType; count: number };
  bloom_target: BloomLevel;
  difficulty: DifficultyLevel;
  topic?: string | null;
}

export interface BankFormat {
  pedagogical_type: QuestionType;
  marks: number;
  available: number;
  with_images: number;
}

export interface LanguageBankFormat extends BankFormat {
  section_type: string;
  section_label: string;
}

export interface GeneratorBank {
  id: string;
  board: string;
  class_level: string;
  subject: string;
  language: string;
  edition: string;
  chapter: string;
  review_state: string;
  question_count: number;
  image_question_count: number;
  formats: BankFormat[];
  section_formats?: LanguageBankFormat[];
}
export interface GeneratorFigure {
  assetId: string;
  revision: number;
  checksum: string;
  role: 'student' | 'teacher';
  alt: string;
  printWidthMm: number;
  printHeightMm: number;
  placement?: 'above_question' | 'below_question' | 'option' | 'subpart';
  optionId?: string;
  order?: number;
}
export interface Blueprint {
  source?: 'question_bank';
  question_bank?: { bankId: string } | { bankIds: string[] };
  difficulty_mode?: 'MIXED';
  include_image_questions?: boolean;
  duration_minutes?:number;
  selection_resolutions?:{groupId:string;reason:string}[];
  blueprint_id?: string;
  class_level: string;
  board?: string;
  tolerance_pct?: number;
  language?: string;
  sections: BlueprintSection[];
}

export interface GeneratedQuestion {
  code?:string;
  assets?:GeneratorFigure[];
  question_type: QuestionType;
  bloom_level: BloomLevel;
  difficulty: DifficultyLevel;
  marks: number;
  question_text: string;
  correct_answer: string;
  options?: (string | {id:string;text:string})[] | null;
  answer_explanation?: string;
  solution_steps?: string[] | null;
  chapter?: string | null;
  topic?: string | null;
  section?: number;
  question_number?: number;
  choice_option?: 'a' | 'b';
  verification_status?: string;
}

export interface GeneratedPaperRecord {
  source?:string;
  id: string;
  paper_id?: string | null;
  subject: string;
  class_level: string;
  exam_name?: string | null;
  title?: string | null;
  blueprint: Blueprint;
  questions: GeneratedQuestion[];
  question_count?: number;
  template_version?: number | null;
  compliance?: {
    distribution?: { chapters?: Record<string, number>; image_questions?: number; scopes?: { key: string; label: string; count: number }[] };
    achieved?: { total_marks: number; question_count: number; answer_count?: number };
  };
  status: 'CONFIGURING' | 'GENERATING' | 'READY' | 'FAILED';
  created_at: string;
  updated_at: string;
  created_by_name?: string;
}

export const PaperForgeService = {
  async listBanks(): Promise<GeneratorBank[]> {
    const pageSize = 100;
    const banks = new Map<string, GeneratorBank>();
    for (let offset = 0; ; offset += pageSize) {
      const page = await api.get<GeneratorBank[]>('/paperforge/banks', { limit: pageSize, offset }, { silent: true, cache: 'no-store' });
      const previousSize = banks.size;
      for (const bank of page) banks.set(bank.id, bank);
      if (page.length < pageSize || banks.size === previousSize) return [...banks.values()];
    }
  },
  async figure(paperId:string,assetId:string):Promise<{url:string}> {return api.get(`/paperforge/papers/${paperId}/figures/${assetId}`,undefined,{silent:true,cache:'no-store'});},
  async printBankPaper(id:string,teacherKey=false):Promise<void> {
    // Open synchronously on web so the user's click authorizes the print window.
    const popup=Platform.OS==='web'?window.open('','_blank'):null;
    if(Platform.OS==='web'&&!popup)throw new Error('Allow the print window, then retry.');
    try {
      if (popup) {
        popup.document.title = 'Preparing question paper';
        popup.document.body.textContent = 'Preparing the paper and its figures…';
      }
      const {html}=await api.get<{html:string}>(`/paperforge/papers/${id}/print`,{teacher_key:String(teacherKey)},{silent:true,cache:'no-store'});
      if(popup){
        popup.document.open();popup.document.write(html);popup.document.close();
        await popup.document.fonts.ready;
        await Promise.all(Array.from(popup.document.images).map(img=>img.decode()));
        popup.focus();popup.print();
      } else await Print.printAsync({html});
    } catch(error){popup?.close();throw error;}
  },
  async listPapers(params?: { limit?: number; offset?: number }): Promise<GeneratedPaperRecord[]> {
    const res = await api.get<GeneratedPaperRecord[]>('/paperforge/papers', params, { silent: true, cache: 'no-store' });
    return Array.isArray(res) ? res : [];
  },

  async getPaper(id: string): Promise<GeneratedPaperRecord | null> {
    const res = await api.get<GeneratedPaperRecord>(`/paperforge/papers/${id}`, undefined, { silent: true, cache: 'no-store' });
    return res || null;
  },

  async generatePaper(payload: {
    subject: string;
    class_level: string;
    exam_name?: string;
    title?: string;
    blueprint: Blueprint;
  }, key?:string): Promise<GeneratedPaperRecord> {
    return api.post<GeneratedPaperRecord>('/paperforge/generate', payload, {silent:true,...(key?{headers:{'Idempotency-Key':key}}:{})});
  },

  async updatePaper(id: string, payload: {
    questions?: GeneratedQuestion[];
    title?: string;
    exam_name?: string;
  }): Promise<GeneratedPaperRecord> {
    return api.put<GeneratedPaperRecord>(`/paperforge/papers/${id}`, payload);
  },

  async exportPaper(paperId: string, format: 'pdf' | 'docx' = 'pdf'): Promise<void> {
    const extension = format === 'docx' ? 'docx' : 'pdf';
    return api.downloadFile(
      `/paperforge/export/${encodeURIComponent(paperId)}?format=${format}`,
      `question-paper.${extension}`,
    );
  },
};
