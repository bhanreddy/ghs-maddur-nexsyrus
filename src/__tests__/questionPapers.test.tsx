/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Switch, Text, TextInput } from 'react-native';
import QuestionPapersScreen from '../../app/admin/question-papers';
import PremiumButton from '../components/PremiumButton';
import SectionOrderControls from '../features/question-papers/SectionOrderControls';
import { PaperForgeService } from '../services/paperforgeService';
import type { GeneratorBank } from '../services/paperforgeService';
import { paperTemplateService } from '../services/paperTemplateService';
import { SyllabusService } from '../services/syllabusService';

const { create, act } = require('react-test-renderer');
jest.mock('../components/AdminHeader', () => () => null);
jest.mock('../components/PremiumButton', () => () => null);
jest.mock('../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../features/app-tour', () => ({
  TourTarget: ({ children }: { children: React.ReactNode }) => children,
  TourScrollView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: require('../theme/types').defaultLightTheme }),
}));
jest.mock('../services/paperforgeService', () => ({
  PaperForgeService: { listBanks: jest.fn(), generatePaper: jest.fn(), listPapers: jest.fn() },
}));
jest.mock('../services/paperTemplateService', () => ({
  paperTemplateService: { formatOptions: jest.fn() },
}));
jest.mock('../services/syllabusService', () => ({
  SyllabusService: { getCoordinatorOverview: jest.fn(), getStructure: jest.fn() },
}));

function bank(id: string, chapter: string, subject = 'Biology', classLevel = '10'): GeneratorBank {
  return {
    id, chapter, subject, class_level: classLevel, board: 'SCERT Telangana', language: 'en',
    edition: '2026–27', review_state: 'READY_FOR_REVIEW', question_count: 10, image_question_count: 2,
    formats: [{ pedagogical_type: 'MCQ', marks: 1, available: 10, with_images: 2 }],
  };
}

let tree: ReturnType<typeof create>;
beforeEach(() => jest.mocked(paperTemplateService.formatOptions).mockResolvedValue([]));
const getButton = (label: string) => tree.root.findAll((node: { props: { accessibilityLabel?: string; onPress?: () => void } }) =>
  typeof node.props.onPress === 'function' && node.props.accessibilityLabel?.startsWith(label)).at(0);
const press = async (label: string) => {
  const button = getButton(label);
  if (!button) throw new Error(`Button ${label} was not found`);
  await act(async () => button.props.onPress());
};

afterEach(() => {
  if (tree) act(() => tree.unmount());
  jest.clearAllMocks();
});

it('keeps Question Bank selected when access is disabled and restores the dropdowns on retry', async () => {
  jest.mocked(PaperForgeService.listBanks)
    .mockRejectedValueOnce(Object.assign(new Error('Feature disabled'), { code: 'FEATURE_DISABLED' }))
    .mockResolvedValueOnce([bank('social-issues-id', 'Social Issues', 'English')]);

  await act(async () => { tree = create(<QuestionPapersScreen />); });
  expect(getButton('Question bank')?.props.accessibilityState.selected).toBe(true);
  expect(getButton('PaperForge AI')?.props.accessibilityState.selected).toBe(false);
  await press('Retry catalogue');
  expect(getButton('Class: Class 10')).toBeDefined();
  await press('Subject: Select subject');
  await press('English');
  await press('Chapters: Select one');
  await press('Social Issues,');
  await press('Done');
  expect(getButton('Chapters: 1 selected')).toBeDefined();
});

it('applies a board blueprint to the selected subject and sends both paper parts', async () => {
  const chapter = bank('social-issues-id', 'Social Issues', 'English');
  chapter.formats = [
    { pedagogical_type: 'SA', marks: 12, available: 5, with_images: 0 },
    { pedagogical_type: 'MCQ', marks: 1, available: 20, with_images: 0 },
  ];
  jest.mocked(PaperForgeService.listBanks).mockResolvedValue([chapter]);
  jest.mocked(PaperForgeService.generatePaper).mockRejectedValue(new Error('Connection lost'));
  const evidence = { url: 'https://example.test', label: 'Sample' };
  jest.mocked(paperTemplateService.formatOptions).mockResolvedValue([{
    id: 'english', label: 'English', sections: [], starter: [],
    board_blueprints: [{
      id: 'ssc-english', name: 'English Third Language · 13E/14E', board: 'Telangana SSC',
      class_level: '10', paper_code: '13E/14E', sources: { part_a: evidence, part_b: { ...evidence, url: 'https://example.test/b' } },
      format: { category: 'english', duration_minutes: 180, include_image_questions: false, sections: [
        { question_type: 'SA', count: 5, marks_per_question: 12, paper_part: 'A', difficulty: 'MEDIUM', bloom_target: 'UNDERSTANDING' },
        { question_type: 'MCQ', count: 20, marks_per_question: 1, paper_part: 'B', difficulty: 'MEDIUM', bloom_target: 'KNOWLEDGE' },
      ] },
    }],
  }]);
  await act(async () => { tree = create(<QuestionPapersScreen />); });
  await press('Subject: Select subject');
  await press('English');
  await press('Board blueprint: Choose');
  await press('English Third Language');
  await press('Chapters: Select one');
  await press('Social Issues,');
  await press('Done');
  await act(async () => {
    tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) =>
      node.props.accessibilityLabel === 'Exam title').props.onChangeText('Board practice');
  });
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(false);
  await act(async () => tree.root.findByType(PremiumButton).props.onPress());
  expect(jest.mocked(PaperForgeService.generatePaper).mock.calls[0][0].blueprint).toMatchObject({
    duration_minutes: 180, sections: [{ paper_part: 'A', count: 5 }, { paper_part: 'B', count: 20 }],
  });
});

it('uses class, subject and chapter dropdowns for the AI school syllabus', async () => {
  jest.mocked(PaperForgeService.listBanks).mockResolvedValue([]);
  jest.mocked(SyllabusService.getCoordinatorOverview).mockResolvedValue([
    { class_id: 'class-10', class_name: 'Class 10', subject_id: 'english-id', subject_name: 'English' },
    { class_id: 'class-9', class_name: 'Class 9', subject_id: 'math-id', subject_name: 'Mathematics' },
  ] as Awaited<ReturnType<typeof SyllabusService.getCoordinatorOverview>>);
  jest.mocked(SyllabusService.getStructure).mockResolvedValue([
    { id: 'chapter-id', title: 'Social Issues', chapter_number: 5 },
  ] as Awaited<ReturnType<typeof SyllabusService.getStructure>>);
  jest.mocked(PaperForgeService.generatePaper).mockRejectedValue(new Error('Connection lost'));

  await act(async () => { tree = create(<QuestionPapersScreen />); });
  await press('PaperForge AI');
  await press('Use school syllabus');
  await press('Class: Select class');
  await press('Class 10');
  await press('Subject: Select subject');
  expect(getButton('Mathematics')).toBeUndefined();
  await press('English');
  expect(SyllabusService.getStructure).toHaveBeenCalledWith('class-10', 'english-id');
  await press('Chapters: Select one');
  await press('Social Issues, Chapter 5');
  await press('Done');
  await act(async () => {
    tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) =>
      node.props.accessibilityLabel === 'Exam title').props.onChangeText('Revision');
  });
  await act(async () => tree.root.findByType(PremiumButton).props.onPress());
  expect(PaperForgeService.generatePaper).toHaveBeenCalledWith(expect.objectContaining({
    class_level: 'Class 10', subject: 'English',
    blueprint: expect.objectContaining({
      sections: expect.arrayContaining([expect.objectContaining({ chapters: ['Social Issues'] })]),
    }),
  }), undefined);
});

it('sends every selected chapter, excludes images on request, and reuses the key on retry', async () => {
  jest.mocked(PaperForgeService.listBanks).mockResolvedValue([
    bank('nutrition-id', 'Nutrition'), {
      ...bank('respiration-id', 'Respiration'), formats: [{ pedagogical_type: 'MCQ', marks: 2, available: 10, with_images: 2 }],
    },
    bank('progressions-id', 'Progressions', 'Mathematics'), bank('another-grade-id', 'Plants', 'Biology', '5'),
  ]);
  jest.mocked(PaperForgeService.listPapers).mockResolvedValue([]);
  jest.mocked(PaperForgeService.generatePaper).mockRejectedValue(new Error('Connection lost'));

  await act(async () => { tree = create(<QuestionPapersScreen />); });
  await press('Class: Select class');
  await press('Class 10');
  await press('Subject: Select subject');
  await press('Biology');
  await press('Chapters: Select one');
  expect(getButton('Plants')).toBeUndefined();
  expect(getButton('Progressions')).toBeUndefined();
  await press('Nutrition,');
  await press('Respiration,');
  await press('Done');
  expect(getButton('Chapters: 2 selected')).toBeDefined();

  await act(async () => {
    tree.root.findByType(Switch).props.onValueChange(false);
    tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) => node.props.accessibilityLabel === 'Exam title').props.onChangeText('Revision test');
  });
  await press('Saved papers');
  await press('Create paper');
  expect(tree.root.findByType(Switch).props.value).toBe(false);
  expect(getButton('Chapters: 2 selected')).toBeDefined();
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(true);
  await press('Add question format: Select type and marks');
  await press('Multiple choice · 2 marks');
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(false);

  const generate = async () => { await act(async () => tree.root.findByType(PremiumButton).props.onPress()); };
  await generate();
  await generate();
  const [[first, key], [second, retryKey]] = jest.mocked(PaperForgeService.generatePaper).mock.calls;
  expect(first.blueprint).toMatchObject({
    source: 'question_bank', question_bank: { bankIds: ['nutrition-id', 'respiration-id'] },
    include_image_questions: false, sections: [
      { chapters: ['Nutrition', 'Respiration'], subject: 'Biology', marks_per_question: 1 },
      { chapters: ['Nutrition', 'Respiration'], subject: 'Biology', marks_per_question: 2 },
    ],
  });
  expect(first.exam_name).toBe('Revision test');
  expect(second).toEqual(first);
  expect(retryKey).toBe(key);

  await press('Subject: Biology');
  await press('Mathematics');
  expect(getButton('Chapters: Select one')).toBeDefined();
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(true);
});

it('reorders sections and sends choice counts with half-mark scoring separately from bank marks', async () => {
  const nutrition = bank('nutrition-id', 'Nutrition');
  nutrition.formats.push({ pedagogical_type: 'SA', marks: 2, available: 8, with_images: 0 });
  jest.mocked(PaperForgeService.listBanks).mockResolvedValue([nutrition]);
  jest.mocked(PaperForgeService.generatePaper).mockRejectedValue(new Error('Connection lost'));
  await act(async () => { tree = create(<QuestionPapersScreen />); });
  await press('Subject: Select subject');
  await press('Biology');
  await press('Chapters: Select one');
  await press('Nutrition,');
  await press('Done');
  const fill = async (label: string, value: string) => {
    await act(async () => tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) => node.props.accessibilityLabel === label).props.onChangeText(value));
  };
  await fill('Exam title', 'Half-mark revision');
  await press('Move section B up');
  await press('Move section A down');
  const cardLayouts = tree.root.findAll((node: { type: unknown; props: { onLayout?: unknown } }) =>
    typeof node.type === 'string' && typeof node.props.onLayout === 'function');
  const first = tree.root.findAllByType(SectionOrderControls)[0];
  const cards = cardLayouts.filter((node: { findAllByType: (type: unknown) => unknown[] }) => node.findAllByType(SectionOrderControls).length === 1);
  expect(cards).toHaveLength(2);
  await act(async () => {
    cards.forEach((card: { props: { onLayout: (event: unknown) => void } }, index: number) =>
      card.props.onLayout({ nativeEvent: { layout: { x: 0, y: index * 220, width: 500, height: 200 } } }));
    first.props.onDrag(240, 'move');
    first.props.onDrag(240, 'release');
  });
  await press('Choice for Section A: All required');
  await press('External choice,');
  await fill('Extra questions', '2');
  await fill('Marks per SA', '1.5');
  await press('Choice for Section B: All required');
  await press('Internal choice,');
  await fill('Marks per MCQ', '0.5');
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(false);
  await act(async () => tree.root.findByType(PremiumButton).props.onPress());
  expect(jest.mocked(PaperForgeService.generatePaper).mock.calls[0][0].blueprint.sections).toMatchObject([
    { question_type: 'SA', count: 3, marks_per_question: 1.5, source_marks_per_question: 2, choice: { type: 'external', count: 2 } },
    { question_type: 'MCQ', count: 5, marks_per_question: 0.5, source_marks_per_question: 1, choice: { type: 'internal', count: 1 } },
  ]);
});

it('requires three printed questions for Mixed and displays the generated breakdown', async () => {
  jest.mocked(PaperForgeService.listBanks).mockResolvedValue([bank('maths-id', 'Progressions', 'Mathematics')]);
  jest.mocked(PaperForgeService.generatePaper).mockImplementation(async payload => ({
    ...payload, id: 'paper-id', status: 'READY', created_at: '', updated_at: '',
    questions: (['EASY', 'MEDIUM', 'HARD'] as const).map((difficulty, index) => ({
      code: `q${index}`, question_type: 'MCQ', bloom_level: 'KNOWLEDGE',
      difficulty, marks: 1, question_text: 'Test question', correct_answer: 'Test answer',
    })),
  }));
  await act(async () => { tree = create(<QuestionPapersScreen />); });
  await press('Subject: Select subject');
  await press('Mathematics');
  await press('Chapters: Select one');
  await press('Progressions,');
  await press('Done');
  await press('Mixed');
  const fill = async (label: string, value: string) => {
    await act(async () => tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) => node.props.accessibilityLabel === label).props.onChangeText(value));
  };
  await fill('Exam title', 'Progressions test');
  await fill('MCQ count', '2');
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(true);
  await fill('MCQ count', '3');
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(false);
  await act(async () => tree.root.findByType(PremiumButton).props.onPress());
  expect(PaperForgeService.generatePaper).toHaveBeenCalledWith(expect.objectContaining({
    blueprint: expect.objectContaining({ source: 'question_bank', difficulty_mode: 'MIXED' }),
  }), expect.any(String));
  expect(tree.root.findAllByType(Text).some((node: { props: { children: unknown } }) =>
    node.props.children === 'Easy 1 · Medium 1 · Hard 1')).toBe(true);
});

it.each([
  ['English', 'en', 'Grammar'],
  ['Telugu', 'te', 'వ్యాకరణం'],
  ['Hindi', 'hi', 'व्याकरण'],
])('adds an inventory-backed section to a %s paper', async (subject, language, label) => {
  const chapter = {
    ...bank('language-id', 'Chapter 1', subject), language,
    section_formats: [{ pedagogical_type: 'MCQ' as const, marks: 1, available: 2, with_images: 0,
      section_type: 'grammar', section_label: label }],
  };
  jest.mocked(PaperForgeService.listBanks).mockResolvedValue([chapter]);
  jest.mocked(PaperForgeService.generatePaper).mockRejectedValue(new Error('Connection lost'));
  await act(async () => { tree = create(<QuestionPapersScreen />); });
  await press('Subject: Select subject');
  await press(subject);
  await press('Chapters: Select one');
  await press('Chapter 1,');
  await press('Done');
  await press('Add question format: Select type and marks');
  await press(`${label} · 1 mark`);
  await press('Remove Section A');
  const fill = async (label: string, value: string) => {
    await act(async () => tree.root.findAllByType(TextInput).find((node: { props: { accessibilityLabel: string } }) => node.props.accessibilityLabel === label).props.onChangeText(value));
  };
  await fill('Exam title', 'Chapter 1 test');
  await fill('MCQ count', '3');
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(true);
  await fill('MCQ count', '2');
  expect(tree.root.findByType(PremiumButton).props.disabled).toBe(false);
  await act(async () => tree.root.findByType(PremiumButton).props.onPress());
  const [{ blueprint }] = jest.mocked(PaperForgeService.generatePaper).mock.calls[0];
  expect(blueprint.language).toBe(language);
  expect(blueprint.sections).toHaveLength(1);
  expect(blueprint.sections[0]).toMatchObject({ question_type: 'MCQ', section_type: 'grammar', count: 2 });
});
