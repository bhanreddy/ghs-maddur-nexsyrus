import { api } from './apiClient';
import type { BankFormat, BlueprintSection, GeneratedPaperRecord } from './paperforgeService';

export type PaperFormatSection = Omit<BlueprintSection, 'subject' | 'chapters' | 'section_label' | 'topic'>;
export type PaperFormatCategory = 'telugu' | 'hindi' | 'english' | 'other';
export type PresetFormatOption = {
  id: PaperFormatCategory;
  label: string;
  sections: { id: string; label: string }[];
  starter: Pick<PaperFormatSection, 'question_type' | 'section_type'>[];
  board_blueprints?: BoardBlueprint[];
};
export type BoardBlueprint = {
  id: string;
  name: string;
  paper_code: string;
  board: string;
  class_level: string;
  format: PaperFormat;
  sources: Record<'part_a' | 'part_b', { url: string; label: string }>;
};
export type PaperFormat = {
  category?: PaperFormatCategory;
  duration_minutes: number;
  include_image_questions: boolean;
  sections: PaperFormatSection[];
};
export type FormatPreset = {
  id: string;
  name: string;
  revision: number;
  format: PaperFormat;
  can_manage: boolean;
};
export type PaperTopic = { id: string; name: string; parent_id: string | null };
export type TemplateBank = {
  id: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  format_category: PaperFormatCategory;
  ssc_reference?: {
    session: string;
    marks: number;
    note?: string;
    source_url: string;
    observed_part_a?: string;
    part_a_format?: Pick<PaperFormat, 'duration_minutes' | 'sections'>;
  };
  chapter: string;
  board: string;
  language: string;
  edition: string;
  topics: PaperTopic[];
};
export type TemplateSelection = {
  classId: string;
  subjectId: string;
  banks: { bankId: string; topicIds: string[] }[];
};
export type ScopeInventory = {
  key: string;
  label: string;
  formats: (BankFormat & { section_type: string | null; section_label?: string; related_sections?: string[] })[];
};
export type PaperTemplate = {
  id: string;
  revision: number;
  status: 'Draft' | 'Submitted' | 'Returned' | 'Generated';
  exam_title: string;
  author_name?: string;
  class_id: string;
  subject_id: string;
  preset_id: string;
  preset_name: string;
  preset_revision: number;
  format: PaperFormat;
  return_reason: string | null;
  version_count: number;
  versions?: { id: string; template_version: number; created_at: string }[];
  scope: {
    className: string;
    subjectName: string;
    banks: { id: string; chapter: string; topics: { id: string; name: string }[] }[];
  };
};
type PresetRef = { id: string; revision: number };
type Draft = { examTitle: string; selection: TemplateSelection; preset?: PresetRef };
export type SelectionResolution = { groupId: string; reason: string };
const options = { silent: true, cache: 'no-store' } as const;
const path = '/paperforge';
export const TEMPLATE_PAGE = 25;

async function listAll<T extends { id: string }>(resource: string): Promise<T[]> {
  const results = new Map<string, T>();
  const limit = 50;
  for (let offset = 0; ; offset += limit) {
    const page = await api.get<T[]>(`${path}/${resource}`, { offset, limit }, options);
    const previousSize = results.size;
    page.forEach(row => results.set(row.id, row));
    if (page.length < limit || results.size === previousSize) return [...results.values()];
  }
}

export const paperTemplateService = {
  catalogue: () => listAll<TemplateBank>('template-catalogue'),
  inventory: (selection: TemplateSelection) => api.post<ScopeInventory[]>(`${path}/template-inventory`, selection, options),
  formatOptions: () => api.get<PresetFormatOption[]>(`${path}/preset-format-options`, undefined, options),
  presets: () => listAll<FormatPreset>('presets'),
  savePreset(name: string, format: PaperFormat, existing?: FormatPreset) {
    return existing
      ? api.put<FormatPreset>(`${path}/presets/${existing.id}`, { name, format, revision: existing.revision }, options)
      : api.post<FormatPreset>(`${path}/presets`, { name, format }, options);
  },
  archivePreset: (preset: FormatPreset) => api.post(`${path}/presets/${preset.id}/archive`, { revision: preset.revision }, options),
  list: (offset = 0, status?: PaperTemplate['status']) =>
    api.get<PaperTemplate[]>(`${path}/templates`, { limit: TEMPLATE_PAGE, offset, status }, options),
  detail: (id: string) => api.get<PaperTemplate>(`${path}/templates/${id}`, undefined, options),
  save(draft: Draft, existing?: PaperTemplate) {
    return existing
      ? api.put<PaperTemplate>(`${path}/templates/${existing.id}`, { ...draft, revision: existing.revision }, options)
      : api.post<PaperTemplate>(`${path}/templates`, draft, options);
  },
  submit: ({ id, revision }: PaperTemplate) =>
    api.post<PaperTemplate>(`${path}/templates/${id}/submit`, { revision }, options),
  returnTemplate: ({ id, revision }: PaperTemplate, reason: string) =>
    api.post<PaperTemplate>(`${path}/templates/${id}/return`, { revision, reason }, options),
  generate: ({ id, revision, version_count }: PaperTemplate, key: string, resolutions: SelectionResolution[]) =>
    api.post<GeneratedPaperRecord>(`${path}/templates/${id}/generate`, { revision, versionCount: version_count, resolutions },
      { ...options, headers: { 'Idempotency-Key': key } }),
};
