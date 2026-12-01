/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { TextInput } from 'react-native';
import StaffPaperTemplates from '../../app/staff/paper-templates';
import PremiumButton from '../components/PremiumButton';
import AdminTemplateQueue from '../features/question-papers/AdminTemplateQueue';
import { PresetEditor } from '../features/question-papers/templateControls';
import { paperTemplateService } from '../services/paperTemplateService';
import type { FormatPreset, PaperFormat, PaperTemplate, PresetFormatOption, TemplateBank } from '../services/paperTemplateService';
import type { GeneratedPaperRecord } from '../services/paperforgeService';

const { create, act } = require('react-test-renderer');
jest.mock('../components/StaffHeader', () => () => null);
jest.mock('../components/PremiumButton', () => () => null);
jest.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: require('../theme/types').defaultLightTheme }),
}));
jest.mock('../services/paperTemplateService', () => ({
  TEMPLATE_PAGE: 25,
  paperTemplateService: {
    catalogue: jest.fn(), list: jest.fn(), presets: jest.fn(), formatOptions: jest.fn(), inventory: jest.fn(), detail: jest.fn(),
    savePreset: jest.fn(), save: jest.fn(), submit: jest.fn(), generate: jest.fn(), returnTemplate: jest.fn(),
  },
}));

const preset: FormatPreset = {
  id: 'unit-test', name: 'Unit Test 5', revision: 1, can_manage: true,
  format: { duration_minutes: 45, include_image_questions: false,
    sections: [{ question_type: 'MCQ', count: 5, marks_per_question: 1, difficulty: 'MEDIUM', bloom_target: 'KNOWLEDGE' }] },
};
const template: PaperTemplate = {
  id: 'submission', status: 'Draft', revision: 1, exam_title: 'Nutrition revision', class_id: 'class-10', subject_id: 'biology',
  preset_id: preset.id, preset_revision: 1, preset_name: preset.name, format: preset.format, return_reason: null, version_count: 0,
  scope: { className: 'Class 10', subjectName: 'Biology', banks: [
    { id: 'nutrition', chapter: 'Nutrition', topics: [{ id: 'starch', name: 'Starch testing' }] },
  ] },
};
const bank: TemplateBank = {
  id: 'nutrition', chapter: 'Nutrition', class_id: 'class-10', class_name: 'Class 10',
  subject_id: 'biology', subject_name: 'Biology', format_category: 'other', board: 'SCERT', language: 'en', edition: '2026',
  topics: [{ id: 'plants', name: 'Plant nutrition', parent_id: null }, { id: 'starch', name: 'Starch testing', parent_id: 'plants' }],
};
const formatOptions: PresetFormatOption[] = [
  { id: 'telugu', label: 'Telugu · తెలుగు', sections: [{ id: 'seen_poetry', label: 'పరిచిత పద్య అవగాహన' }],
    starter: [{ question_type: 'SA', section_type: 'seen_poetry' }] },
  { id: 'hindi', label: 'Hindi · हिन्दी', sections: [{ id: 'formal_letter', label: 'औपचारिक पत्र लेखन' }],
    starter: [{ question_type: 'LA', section_type: 'formal_letter' }] },
  { id: 'english', label: 'English', sections: [{ id: 'report', label: 'Report writing' }, { id: 'editing', label: 'Editing' }],
    starter: [{ question_type: 'LA', section_type: 'report' }] },
  { id: 'other', label: 'Other subjects', sections: [], starter: [{ question_type: 'MCQ' }] },
];

let tree: ReturnType<typeof create>;
const button = (label: string) => tree.root.findAll((node: {
  props: { accessibilityLabel?: string; onPress?: () => void };
}) => typeof node.props.onPress === 'function' && node.props.accessibilityLabel?.startsWith(label)).at(0);

const press = async (label: string) => {
  const node = button(label);
  if (!node) throw new Error(`Button ${label} was not found`);
  await act(async () => node.props.onPress());
};
const primary = (label: string) => tree.root.findAllByType(PremiumButton).find((node: {
  props: { title: string; disabled?: boolean; onPress: () => void };
}) => node.props.title === label);
const pressPrimary = async (label: string) => {
  const node = primary(label);
  if (!node || node.props.disabled) throw new Error(`Primary action ${label} is unavailable`);
  await act(async () => node.props.onPress());
};
const fill = async (label: string, value: string) => {
  const input = tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) =>
    node.props.accessibilityLabel === label);
  if (!input) throw new Error(`Input ${label} was not found`);
  await act(async () => input.props.onChangeText(value));
};

afterEach(() => {
  if (tree) act(() => tree.unmount());
  jest.clearAllMocks();
});

it('lets staff choose a subtopic, create a shared preset, and submit without generation controls', async () => {
  jest.mocked(paperTemplateService.list).mockResolvedValue([]);
  jest.mocked(paperTemplateService.catalogue).mockResolvedValue([bank]);
  jest.mocked(paperTemplateService.presets).mockResolvedValue([]);
  jest.mocked(paperTemplateService.formatOptions).mockResolvedValue(formatOptions);
  jest.mocked(paperTemplateService.inventory).mockResolvedValue([]);
  jest.mocked(paperTemplateService.savePreset).mockResolvedValue(preset);
  jest.mocked(paperTemplateService.save).mockResolvedValue(template);
  jest.mocked(paperTemplateService.submit).mockResolvedValue({ ...template, revision: 2, status: 'Submitted' });
  await act(async () => { tree = create(<StaffPaperTemplates />); });
  await pressPrimary('New template');
  await fill('Exam title', 'Nutrition revision');
  await press('Class: Choose');
  await press('Class 10');
  await press('Subject: Choose');
  await press('Biology');
  await press('Chapters: Choose');
  await press('Nutrition,');
  await press('Done');
  await press('Nutrition topics and subtopics: Whole chapter');
  await press('Plant nutrition');
  await press('Starch testing,');
  await press('Done');
  expect(button('Nutrition topics and subtopics: 1 selected')).toBeDefined();
  await press('New preset');
  await fill('Preset name', 'Unit Test 5');
  await pressPrimary('Save preset');
  await pressPrimary('Submit to admin');
  expect(paperTemplateService.savePreset).toHaveBeenCalledWith(preset.name, expect.objectContaining({ duration_minutes: 45, category: 'other' }), undefined);
  expect(paperTemplateService.save).toHaveBeenCalledWith({
    examTitle: 'Nutrition revision',
    selection: { classId: 'class-10', subjectId: 'biology', banks: [{ bankId: 'nutrition', topicIds: ['starch'] }] },
    preset: { id: preset.id, revision: 1 },
  }, undefined);
  expect(paperTemplateService.submit).toHaveBeenCalledWith(template);
  expect(primary('Generate paper')).toBeUndefined();
});

it('shows distinct starting formats and saves the chosen language question type', async () => {
  jest.mocked(paperTemplateService.formatOptions).mockResolvedValue(formatOptions);
  jest.mocked(paperTemplateService.savePreset).mockResolvedValue(preset);
  await act(async () => { tree = create(<PresetEditor onClose={jest.fn()} onSave={jest.fn()} />); });
  await press('Subject format: Choose');
  await press('Telugu · తెలుగు');
  expect(button('Section 1 content type: పరిచిత పద్య అవగాహన')).toBeDefined();
  await press('Subject format: Telugu');
  await press('Hindi · हिन्दी');
  expect(button('Section 1 content type: औपचारिक पत्र लेखन')).toBeDefined();
  await press('Subject format: Hindi');
  await press('English');
  expect(button('Section 1 content type: Report writing')).toBeDefined();
  await press('Section 1 content type: Report writing');
  await press('Editing');
  await fill('Preset name', 'English Unit Test');
  await pressPrimary('Save preset');
  expect(paperTemplateService.savePreset).toHaveBeenCalledWith('English Unit Test', expect.objectContaining({
    category: 'english', sections: [expect.objectContaining({ section_type: 'editing', question_type: 'LA' })],
  }), undefined);
});

it('filters shared presets by the selected subject and clears the old selection on subject changes', async () => {
  jest.mocked(paperTemplateService.list).mockResolvedValue([]);
  jest.mocked(paperTemplateService.catalogue).mockResolvedValue([
    bank,
    { ...bank, id: 'hindi-prose', subject_id: 'hindi', subject_name: 'Hindi', language: 'hi', format_category: 'hindi' },
  ]);
  jest.mocked(paperTemplateService.presets).mockResolvedValue([
    preset,
    { ...preset, id: 'hindi-test', name: 'Hindi Unit Test', format: { ...preset.format, category: 'hindi' } },
    { ...preset, id: 'other-test', name: 'Science Unit Test', format: { ...preset.format, category: 'other' } },
  ]);
  await act(async () => { tree = create(<StaffPaperTemplates />); });
  await pressPrimary('New template');
  await press('Class: Choose');
  await press('Class 10');
  await press('Subject: Choose');
  await press('Hindi');
  await press('Shared preset: Select');
  expect(button('Science Unit Test')).toBeUndefined();
  expect(button('Unit Test 5')).toBeDefined();
  await press('Hindi Unit Test');
  await press('Subject: Hindi');
  await press('Biology');
  await press('Shared preset: Select');
  expect(button('Hindi Unit Test')).toBeUndefined();
  expect(button('Science Unit Test')).toBeDefined();
});

it('loads the observed SSC Part A section counts, marks and choices into an editable preset', async () => {
  const partA: Pick<PaperFormat, 'duration_minutes' | 'sections'> = { duration_minutes: 75, sections: [
    { question_type: 'VSA', count: 3, marks_per_question: 2, difficulty: 'MEDIUM', bloom_target: 'UNDERSTANDING' },
    { question_type: 'SA', count: 3, marks_per_question: 4, difficulty: 'MEDIUM', bloom_target: 'APPLICATION' },
    { question_type: 'LA', count: 2, marks_per_question: 6, difficulty: 'MEDIUM', bloom_target: 'ANALYSIS',
      choice: { type: 'external', count: 1 } },
  ] };
  jest.mocked(paperTemplateService.list).mockResolvedValue([]);
  jest.mocked(paperTemplateService.catalogue).mockResolvedValue([{ ...bank, board: 'SCERT Telangana', ssc_reference: {
    session: 'Telangana SSC · March 2027', marks: 40, source_url: 'https://bse.cgg.gov.in/sscapi/api/circulars/view/2', part_a_format: partA,
  } }]);
  jest.mocked(paperTemplateService.presets).mockResolvedValue([]);
  jest.mocked(paperTemplateService.formatOptions).mockResolvedValue(formatOptions);
  jest.mocked(paperTemplateService.savePreset).mockResolvedValue(preset);
  await act(async () => { tree = create(<StaffPaperTemplates />); });
  await pressPrimary('New template');
  await press('Class: Choose');
  await press('Class 10');
  await press('Subject: Choose');
  await press('Biology');
  expect(button('Open SSC board circular')).toBeDefined();
  await press('New preset');
  await press('Use March 2026 SSC Part A layout');
  await fill('Preset name', 'Biology · SSC Part A');
  await pressPrimary('Save preset');
  expect(paperTemplateService.savePreset).toHaveBeenCalledWith('Biology · SSC Part A', expect.objectContaining({
    category: 'other', duration_minutes: 75,
    sections: partA.sections.map(section => ({ ...section, source_marks_per_question: section.marks_per_question })),
  }), undefined);
});

it('lets admins open older versions and retry the next version with the same request key', async () => {
  const generated: PaperTemplate = { ...template, status: 'Generated', revision: 2, version_count: 1,
    versions: [{ id: 'paper-1', template_version: 1, created_at: '2026-11-20T00:00:00Z' }] };
  const nextPaper = { id: 'paper-2', template_version: 2 } as GeneratedPaperRecord;
  jest.mocked(paperTemplateService.list).mockResolvedValue([generated]);
  jest.mocked(paperTemplateService.detail).mockResolvedValue(generated);
  jest.mocked(paperTemplateService.generate).mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValueOnce(nextPaper);
  const openPaper = jest.fn();
  const showPaper = jest.fn();
  await act(async () => { tree = create(<AdminTemplateQueue onPaper={showPaper} onOpenPaper={openPaper} />); });
  await press('Review Nutrition revision');
  await press('Open version 1');
  expect(openPaper).toHaveBeenCalledWith('paper-1');
  await pressPrimary('Generate another version');
  await pressPrimary('Generate another version');
  const [first, retry] = jest.mocked(paperTemplateService.generate).mock.calls;
  expect(first[0]).toEqual(generated);
  expect(retry).toEqual(first);
  expect(showPaper).toHaveBeenCalledWith(nextPaper);
});
