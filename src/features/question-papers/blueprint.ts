import type { BankFormat, BlueprintSection, BloomLevel, GeneratorBank, LanguageBankFormat, QuestionType, SectionChoiceType } from '../../services/paperforgeService';

export type Section = {
  id: string;
  type: QuestionType;
  sectionType?: string;
  sectionLabel?: string;
  paperPart?: BlueprintSection['paper_part'];
  bloom?: BloomLevel;
  sourceMarks: number;
  marks: string;
  count: string;
  choice: 'required' | SectionChoiceType;
  choiceCount: string;
};

export function makeSection(id: string, type: QuestionType, marks: number, count: number, sectionType?: string, sectionLabel?: string): Section {
  return { id, type, sectionType, sectionLabel, sourceMarks: marks, marks: String(marks), count: String(count), choice: 'required', choiceCount: '1' };
}

export const printedCount = (section: Section) => Number(section.count) + (section.choice === 'required' ? 0 : Number(section.choiceCount));

export const QUESTION_TYPES: QuestionType[] = ['MCQ', 'VSA', 'SA', 'LA'];
export const QUESTION_LABELS: Record<QuestionType, string> = {
  MCQ: 'Multiple choice', VSA: 'Very short answer', SA: 'Short answer', LA: 'Long answer',
};

export const FORMAT_DEFAULTS: Record<QuestionType, { count: number; marks: number; bloom: BloomLevel }> = {
  MCQ: { count: 5, marks: 1, bloom: 'KNOWLEDGE' },
  VSA: { count: 3, marks: 2, bloom: 'UNDERSTANDING' },
  SA: { count: 3, marks: 3, bloom: 'APPLICATION' },
  LA: { count: 1, marks: 5, bloom: 'ANALYSIS' },
};

export const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
export const classKey = (value: string) => normalize(value).replace(/^(class|grade|standard)\s*/, '');
export const className = (value: string) => /^\d+$/.test(value.trim()) ? `Class ${value}` : value;
export const isTelanganaSSC = (board: string, grade: string) => /\btelangana\b/.test(normalize(board)) && classKey(grade) === '10';
export const curriculumKey = (bank: GeneratorBank) => JSON.stringify([normalize(bank.board), bank.language]);
const languageNames = new Map([['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు'], ['kn', 'ಕನ್ನಡ']]);
export const languageName = (language: string) => languageNames.get(language.toLowerCase().split(/[-_]/)[0]) || language;
export const formatKey = (type: QuestionType, marks: number, sectionType?: string) => `${type}:${marks}${sectionType ? `:${sectionType}` : ''}`;
export const eligibleCount = (format: BankFormat, includeImages: boolean) => format.available - (includeImages ? 0 : format.with_images ?? 0);
export const bankFormatsFor = (bank: GeneratorBank): (BankFormat & Partial<LanguageBankFormat>)[] => [...(bank.formats || []), ...(bank.section_formats || [])];

export function getInventory(banks: GeneratorBank[], includeImages: boolean) {
  const result = new Map<string, { type: QuestionType; marks: number; available: number; sectionType?: string; sectionLabel?: string }>();
  for (const bank of banks) {
    for (const format of bankFormatsFor(bank)) {
      const type = format.pedagogical_type;
      const marks = Number(format.marks);
      const { section_type: sectionType, section_label: sectionLabel } = format;
      const key = formatKey(type, marks, sectionType);
      const available = (result.get(key)?.available || 0) + eligibleCount(format, includeImages);
      result.set(key, { type, marks, available, sectionType, sectionLabel });
    }
  }
  return result;
}

export function startingBlueprint(inventory: ReturnType<typeof getInventory>) {
  const formats = [...inventory.values()];
  return QUESTION_TYPES.flatMap(type => {
    const eligible = formats.filter(format => format.type === type && !format.sectionType && format.available > 0);
    eligible.sort((a, b) => b.available - a.available || a.marks - b.marks);
    const best = eligible[0];
    return best ? [makeSection(`preset-${type}`, type, best.marks, Math.min(FORMAT_DEFAULTS[type].count, best.available))] : [];
  });
}
