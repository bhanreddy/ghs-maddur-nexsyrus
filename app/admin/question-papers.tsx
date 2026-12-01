import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Modal, Pressable, StyleSheet, Switch, Text, View, type LayoutRectangle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TourScrollView, TourTarget } from '@/src/features/app-tour';
import AdminHeader from '../../src/components/AdminHeader';
import PremiumButton from '../../src/components/PremiumButton';
import { useTheme } from '../../src/hooks/useTheme';
import { Radii, Spacing, Typography } from '../../src/theme/themes';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { PaperForgeService } from '../../src/services/paperforgeService';
import type { Blueprint, DifficultyLevel, GeneratedPaperRecord, GeneratedQuestion, GeneratorBank, GeneratorFigure } from '../../src/services/paperforgeService';
import { paperTemplateService, type PresetFormatOption } from '../../src/services/paperTemplateService';
import { SyllabusService, type SyllabusChapter, type SyllabusOverviewItem } from '../../src/services/syllabusService';
import { Action, Field, PickerField } from '../../src/features/question-papers/controls';
import type { Choice, Icon } from '../../src/features/question-papers/controls';
import { bankFormatsFor, classKey, className, curriculumKey, eligibleCount, FORMAT_DEFAULTS, formatKey, getInventory, isTelanganaSSC, languageName, makeSection, normalize, printedCount, QUESTION_LABELS, QUESTION_TYPES, startingBlueprint, type Section } from '../../src/features/question-papers/blueprint';
import AdminTemplateQueue from '../../src/features/question-papers/AdminTemplateQueue';
import SectionOrderControls from '../../src/features/question-papers/SectionOrderControls';

type PaperTab = 'create' | 'saved' | 'templates';
const PAGE_SIZE = 20;
const EMPTY_SCOPE = { grade: '', subject: '', curriculum: '', chapters: [] as string[] };
const DEFAULT_ENGINE_SECTIONS = QUESTION_TYPES.map((type, index) => makeSection(`engine-${type}`, type, FORMAT_DEFAULTS[type].marks, [10, 5, 4, 2][index]));
const BOARD_LANGUAGE_SUBJECTS = { telugu: /\btelugu\b|తెలుగు/i, hindi: /\bhindi\b|हिंदी|हिन्दी/i, english: /\benglish\b/i };
const CHOICE_OPTIONS = [
  { id: 'required', label: 'All required' },
  { id: 'internal', label: 'Internal choice', detail: 'Answer one alternative in each OR pair' },
  { id: 'external', label: 'External choice', detail: 'Answer any set number of questions in this section' },
];
const sectionLetter = (index: number) => String.fromCharCode(65 + index);
const sectionMarks = (section: Section) => Number((Number(section.marks) * Number(section.count) || 0).toFixed(8));
const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const satisfies readonly DifficultyLevel[];
const DIFFICULTY_OPTIONS = [...DIFFICULTIES, 'MIXED'] as const;
const difficultyLabel = (level: string) => level[0] + level.slice(1).toLowerCase();
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const newRequestKey = () => `bank-${Date.now()}-${Math.random().toString(36).slice(2)}`;
type Conflict = { groupId: string; reason: string; codes: string[] };
type ApiError = Error & { code?: string; errors?: { selection_conflicts?: string[] } };
const message = (error: unknown, fallback: string) => error instanceof Error && error.message ? error.message : fallback;

function optionsFor<T>(items: T[], key: (item: T) => string, label: (item: T) => string): Choice[] {
  const options = new Map<string, Choice>();
  for (const item of items) {
    const id = key(item);
    if (!options.has(id)) options.set(id, { id, label: label(item) });
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

function Panel({ title, icon, children, action }: { title: string; icon: Icon; children: React.ReactNode; action?: React.ReactNode }) {
  const { theme: { colors } } = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.split}>
        <View style={styles.titleRow}>
          <View style={[styles.iconTile, { backgroundColor: colors.navPill }]}><Ionicons name={icon} size={19} color={colors.navIconActive} /></View>
          <Text accessibilityRole="header" style={[Typography.subheading, styles.grow, { color: colors.textStrong }]}>{title}</Text>
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

function Notice({ text, error = false }: { text: string; error?: boolean }) {
  const { theme: { colors } } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: error ? colors.alertBgDanger : colors.alertBgInfo, borderColor: error ? colors.alertBorderDanger : colors.alertBorderInfo }]}>
      <Ionicons name={error ? 'alert-circle-outline' : 'information-circle-outline'} size={19} color={error ? colors.alertIconDanger : colors.alertIconInfo} />
      <Text style={[Typography.caption, styles.grow, { color: error ? colors.alertTextDanger : colors.alertTextInfo }]}>{text}</Text>
    </View>
  );
}

function BankFigure({ paperId, asset }: { paperId: string; asset: GeneratorFigure }) {
  const { theme: { colors } } = useTheme();
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setUrl(undefined);
    setError(false);
    PaperForgeService.figure(paperId, asset.assetId)
      .then(result => { if (active) setUrl(result.url); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [paperId, asset.assetId, retry]);
  return (
    <View style={styles.stack}>
      {error ? <Action label="Retry figure" icon="refresh" onPress={() => setRetry(value => value + 1)} />
        : url ? <Image accessibilityLabel={asset.alt} source={{ uri: url }} resizeMode="contain" onError={() => setError(true)} style={[styles.figure, { aspectRatio: asset.printWidthMm / asset.printHeightMm }]} />
          : <ActivityIndicator color={colors.navIconActive} accessibilityLabel="Loading figure" />}
      <Text style={[Typography.caption, { color: colors.textSecondary }]}>{asset.alt}</Text>
    </View>
  );
}

export default function QuestionPapersScreen() {
  const { theme: { colors } } = useTheme();
  const [wide, setWide] = useState(false);
  const [tab, setTab] = useState<PaperTab>('create');
  const [source, setSource] = useState<'bank' | 'engine'>('bank');
  const [engineScope, setEngineScope] = useState<'catalogue' | 'syllabus'>('catalogue');
  const [banks, setBanks] = useState<GeneratorBank[]>([]);
  const [bankLoading, setBankLoading] = useState(true);
  const [bankError, setBankError] = useState<{ message: string; disabled: boolean } | null>(null);
  const [scope, setScope] = useState(EMPTY_SCOPE);
  const [syllabusClass, setSyllabusClass] = useState('');
  const [syllabusSubject, setSyllabusSubject] = useState('');
  const [syllabusBoard, setSyllabusBoard] = useState('CBSE');
  const [syllabusChapterIds, setSyllabusChapterIds] = useState<string[]>([]);
  const [syllabus, setSyllabus] = useState<SyllabusOverviewItem[] | null>(null);
  const [syllabusChapters, setSyllabusChapters] = useState<SyllabusChapter[] | null>(null);
  const [syllabusError, setSyllabusError] = useState('');
  const [chapterError, setChapterError] = useState('');
  const [syllabusReload, setSyllabusReload] = useState(0);
  const [examName, setExamName] = useState('');
  const [durationText, setDurationText] = useState('90');
  const [includeImages, setIncludeImages] = useState(false);
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTY_OPTIONS)[number]>('MEDIUM');
  const [bankSections, setBankSections] = useState<Section[] | null>(null);
  const [boardFormats, setBoardFormats] = useState<PresetFormatOption[]>();
  const [boardFormatError, setBoardFormatError] = useState('');
  const [boardFormatRetry, setBoardFormatRetry] = useState(0);
  const [appliedBlueprint, setAppliedBlueprint] = useState('');
  const [engineSections, setEngineSections] = useState(DEFAULT_ENGINE_SECTIONS);
  const sectionSequence = useRef(0);
  const sectionLayouts = useRef<Record<string, LayoutRectangle>>({});
  const [dragTarget, setDragTarget] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const generateLock = useRef(false);
  const requestKey = useRef(newRequestKey());
  const [genError, setGenError] = useState('');
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, string>>({});
  const [paper, setPaper] = useState<GeneratedPaperRecord | null>(null);
  const [returnTab, setReturnTab] = useState<PaperTab>('create');
  const [showAnswers, setShowAnswers] = useState(false);
  const [printOutput, setPrintOutput] = useState<'student' | 'teacher' | null>(null);
  const [edit, setEdit] = useState<{ index: number; text: string; answer: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedPapers, setSavedPapers] = useState<GeneratedPaperRecord[]>([]);
  const savedOffset = useRef(0);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const historyLock = useRef(false);

  const loadBanks = useCallback(async () => {
    setBankLoading(true);
    setBankError(null);
    try {
      const catalogue = await PaperForgeService.listBanks();
      setBanks(catalogue);
      setScope(value => ({ ...value, chapters: value.chapters.filter(id => catalogue.some(bank => bank.id === id)) }));
    } catch (error) {
      const disabled = (error as ApiError)?.code === 'FEATURE_DISABLED';
      setBankError({
        disabled,
        message: disabled ? 'Question Bank access is disabled for this school. Retry after access is restored.'
          : message(error, 'Could not load question banks.'),
      });
    } finally {
      setBankLoading(false);
    }
  }, []);
  useEffect(() => { void loadBanks(); }, [loadBanks]);

  const loadSaved = useCallback(async (offset = 0) => {
    if (historyLock.current) return;
    historyLock.current = true;
    setSavedLoading(true);
    setSavedError('');
    try {
      const next = await PaperForgeService.listPapers({ limit: PAGE_SIZE, offset });
      setSavedPapers(items => offset ? [...new Map([...items, ...next].map(item => [item.id, item])).values()] : next);
      savedOffset.current = offset + next.length;
      setHasMore(next.length === PAGE_SIZE);
    } catch (error) {
      setSavedError(message(error, 'Could not load saved papers.'));
    } finally {
      setSavedLoading(false);
      historyLock.current = false;
    }
  }, []);
  useEffect(() => { if (tab === 'saved') void loadSaved(); }, [tab, loadSaved]);

  const catalogue = useMemo(() => {
    const classes = optionsFor(banks, bank => classKey(bank.class_level), bank => className(bank.class_level));
    const grade = classes.some(option => option.id === scope.grade) ? scope.grade : classes.length === 1 ? classes[0].id : '';
    const classBanks = banks.filter(bank => classKey(bank.class_level) === grade);
    const subjects = optionsFor(classBanks, bank => normalize(bank.subject), bank => bank.subject);
    const subjectBanks = classBanks.filter(bank => normalize(bank.subject) === scope.subject);
    const curricula = optionsFor(subjectBanks, curriculumKey, bank => `${bank.board} · ${languageName(bank.language)}`);
    const curriculum = curricula.length === 1 ? curricula[0].id : scope.curriculum;
    // Catalogue order puts newer imports first for the same chapter title.
    const byChapter = new Map<string, GeneratorBank>();
    for (const bank of subjectBanks) {
      const chapter = normalize(bank.chapter);
      if (curriculumKey(bank) === curriculum && !byChapter.has(chapter)) byChapter.set(chapter, bank);
    }
    const chapterBanks = [...byChapter.values()];
    const selected = chapterBanks.filter(bank => scope.chapters.includes(bank.id));
    return { classes, grade, subjects, curricula, curriculum, chapterBanks, selected };
  }, [banks, scope]);

  const useCatalogue = source === 'bank' || engineScope === 'catalogue';
  useEffect(() => {
    if (useCatalogue || syllabus) return;
    let current = true;
    setSyllabusError('');
    SyllabusService.getCoordinatorOverview()
      .then(items => { if (current) setSyllabus(items); })
      .catch(error => { if (current) setSyllabusError(message(error, 'Could not load the school syllabus.')); });
    return () => { current = false; };
  }, [useCatalogue, syllabus, syllabusReload]);

  useEffect(() => {
    if (useCatalogue || !syllabusClass || !syllabusSubject) return;
    let current = true;
    setSyllabusChapters(null);
    setChapterError('');
    SyllabusService.getStructure(syllabusClass, syllabusSubject)
      .then(items => { if (current) setSyllabusChapters(items); })
      .catch(error => { if (current) setChapterError(message(error, 'Could not load syllabus chapters.')); });
    return () => { current = false; };
  }, [useCatalogue, syllabusClass, syllabusSubject, syllabusReload]);

  const syllabusClasses = optionsFor(syllabus ?? [], item => item.class_id, item => item.class_name);
  const syllabusSubjects = optionsFor((syllabus ?? []).filter(item => item.class_id === syllabusClass),
    item => item.subject_id, item => item.subject_name);
  const syllabusChapterOptions = (syllabusChapters ?? []).map(chapter => ({
    id: chapter.id, label: chapter.title, detail: `Chapter ${chapter.chapter_number}`,
  }));
  const firstBank = catalogue.selected[0];
  const grade = (useCatalogue
    ? catalogue.classes.find(option => option.id === catalogue.grade)
    : syllabusClasses.find(option => option.id === syllabusClass))?.label ?? '';
  const subject = (useCatalogue
    ? catalogue.subjects.find(option => option.id === scope.subject)
    : syllabusSubjects.find(option => option.id === syllabusSubject))?.label ?? '';
  const boardScope = catalogue.chapterBanks[0];
  const boardCategory = source === 'bank' && boardScope && isTelanganaSSC(boardScope.board, grade)
    ? Object.entries(BOARD_LANGUAGE_SUBJECTS).find(([, pattern]) => pattern.test(subject))?.[0] : undefined;
  useEffect(() => {
    if (!boardCategory || boardFormats) return;
    let current = true;
    setBoardFormatError('');
    paperTemplateService.formatOptions()
      .then(formats => { if (current) setBoardFormats(formats); })
      .catch(() => { if (current) setBoardFormatError('Could not load Telangana SSC blueprints.'); });
    return () => { current = false; };
  }, [boardCategory, boardFormats, boardFormatRetry]);
  const boardFormat = boardFormats?.find(option => option.id === boardCategory);
  const boardBlueprints = boardFormat?.board_blueprints ?? [];
  const selectedBlueprint = boardBlueprints.find(option => option.id === appliedBlueprint);
  const chapters = useCatalogue ? catalogue.selected.map(bank => bank.chapter) : [...new Map(
    syllabusChapterOptions.filter(option => syllabusChapterIds.includes(option.id))
      .map(option => [normalize(option.label), option.label]),
  ).values()];
  const inventory = useMemo(() => getInventory(catalogue.selected, includeImages), [catalogue.selected, includeImages]);
  const presets = useMemo(() => startingBlueprint(inventory), [inventory]);
  const imageCount = catalogue.selected.reduce((sum, bank) => sum + (bank.image_question_count || 0), 0);
  const availableCount = catalogue.selected.reduce((sum, bank) => sum + bank.question_count, 0) - (includeImages ? 0 : imageCount);
  const sections = source === 'bank' ? bankSections ?? presets : engineSections;
  const bankFormats = source === 'bank' ? [...inventory.values()].filter(format => format.available > 0)
    .sort((a, b) => Number(Boolean(b.sectionType)) - Number(Boolean(a.sectionType))
      || (a.sectionLabel || '').localeCompare(b.sectionLabel || '')
      || QUESTION_TYPES.indexOf(a.type) - QUESTION_TYPES.indexOf(b.type) || a.marks - b.marks) : [];
  const activeSections = sections.filter(section => Number(section.count) > 0);
  const activeFormats = new Set(activeSections.map(section => formatKey(section.type, section.sourceMarks, section.sectionType)));
  const matchesActiveFormat = (format: ReturnType<typeof bankFormatsFor>[number]) => activeFormats.has(
    formatKey(format.pedagogical_type, Number(format.marks), format.section_type),
  );
  const eligibleImageCount = catalogue.selected.reduce((sum, bank) => sum + bankFormatsFor(bank).reduce((count, format) => {
    const countedInBaseFormat = format.section_type && activeFormats.has(formatKey(format.pedagogical_type, Number(format.marks)));
    return count + (!countedInBaseFormat && matchesActiveFormat(format) ? format.with_images || 0 : 0);
  }, 0), 0);
  const totalQuestions = activeSections.reduce((sum, section) => sum + Number(section.count), 0);
  const totalPrinted = activeSections.reduce((sum, section) => sum + printedCount(section), 0);
  const totalMarks = Number(activeSections.reduce((sum, section) => sum + sectionMarks(section), 0).toFixed(8));
  const duration = Number(durationText);
  const demandByFormat = new Map<string, number>();
  for (const section of activeSections) {
    const keys = [formatKey(section.type, section.sourceMarks)];
    if (section.sectionType) keys.push(formatKey(section.type, section.sourceMarks, section.sectionType));
    for (const key of keys) demandByFormat.set(key, (demandByFormat.get(key) ?? 0) + printedCount(section));
  }
  const shortSection = source === 'bank' ? activeSections.find(section => {
    const key = formatKey(section.type, section.sourceMarks, section.sectionType);
    return (inventory.get(key)?.available ?? 0) < (demandByFormat.get(key) ?? 0);
  }) : undefined;
  const sharedShortage = source === 'bank' && [...demandByFormat].some(([key, demand]) => (inventory.get(key)?.available ?? 0) < demand);
  const uncoveredBank = source === 'bank' ? catalogue.selected.find(bank => !bankFormatsFor(bank).some(format =>
    eligibleCount(format, includeImages) > 0 && matchesActiveFormat(format),
  )) : undefined;
  const issue = (() => {
    if (useCatalogue && bankLoading) return 'Loading the question bank catalogue…';
    if (useCatalogue && bankError) return 'Reload the question bank catalogue to continue.';
    if (!useCatalogue && (syllabusError || chapterError)) return 'Reload the school syllabus to continue.';
    if (!grade || !subject) return 'Choose a class and subject.';
    if (!chapters.length) return 'Select at least one chapter.';
    if (chapters.length > 20 || chapters.some(chapter => chapter.length > 200)) return 'Use up to 20 chapters with names up to 200 characters.';
    if (!useCatalogue && !syllabusBoard.trim()) return 'Enter the curriculum board.';
    if (!examName.trim()) return 'Enter the exam title.';
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) return 'Enter a duration from 1 to 1,440 minutes.';
    if (sections.some(section => !section.count.trim() || Number(section.count) > 50)) return 'Enter a question count from 0 to 50 for every section.';
    if (activeSections.some(section => {
      const marks = Number(section.marks);
      return !Number.isFinite(marks) || marks <= 0 || marks > 100 || (source === 'engine' ? !Number.isInteger(marks) : marks !== section.sourceMarks && Number(marks.toFixed(2)) !== marks);
    })) return source === 'bank' ? 'Enter 0.01 to 100 marks per question, using up to two decimal places.' : 'Enter 1 to 100 whole marks per question.';
    if (activeSections.some(section => section.choice !== 'required' && (
      Number(section.choiceCount) < 1 || printedCount(section) > 50 ||
      (section.choice === 'internal' && Number(section.choiceCount) > Number(section.count))
    ))) return 'Use at least one choice, up to 50 printed prompts per section and at most one internal pair per answer.';
    if (!totalQuestions || totalPrinted > 200) return 'Use 1 to 200 printed question prompts.';
    if (difficulty === 'MIXED' && totalPrinted < DIFFICULTIES.length) return 'Add at least three printed questions for Mixed difficulty.';
    if (source === 'bank' && totalPrinted < chapters.length) return 'Add at least one printed question per selected chapter.';
    if (shortSection) {
      const available = inventory.get(formatKey(shortSection.type, shortSection.sourceMarks, shortSection.sectionType))?.available ?? 0;
      return `Reduce printed questions for Section ${sectionLetter(sections.indexOf(shortSection))} or choose another bank format. ${available} available in this format.`;
    }
    if (sharedShortage) return 'Sections sharing the same bank format need more distinct questions than are available. Reduce their counts.';
    if (uncoveredBank) return `Add a question type and mark value available in ${uncoveredBank.chapter}, or adjust the image setting.`;
    if (source === 'bank' && includeImages && !eligibleImageCount) return 'No image-based questions match these formats. Add an eligible format or turn images off.';
    if (conflicts.some(conflict => (resolutions[conflict.groupId] || '').trim().length < 10)) return 'Enter a reason for each overlapping objective.';
    return '';
  })();

  const resetRequest = () => {
    requestKey.current = newRequestKey();
    setGenError('');
    setConflicts([]);
    setResolutions({});
  };
  const changeScope = (next: typeof scope, resetBlueprint = false) => {
    resetRequest();
    setScope(next);
    if (resetBlueprint) {
      setBankSections(null);
      setAppliedBlueprint('');
    }
  };
  const applyBoardBlueprint = (id: string) => {
    const blueprint = boardBlueprints.find(option => option.id === id);
    if (!blueprint) return;
    resetRequest();
    setAppliedBlueprint(id);
    setDurationText(String(blueprint.format.duration_minutes));
    setIncludeImages(blueprint.format.include_image_questions);
    setBankSections(blueprint.format.sections.map((entry, index) => ({
      ...makeSection(`${id}-${index}`, entry.question_type,
        entry.source_marks_per_question ?? entry.marks_per_question, entry.count, entry.section_type,
        boardFormat?.sections.find(section => section.id === entry.section_type)?.label),
      marks: String(entry.marks_per_question), paperPart: entry.paper_part, bloom: entry.bloom_target,
      choice: entry.choice?.type ?? 'required', choiceCount: String(entry.choice?.count ?? 1),
    })));
  };
  const updateSections = (next: Section[]) => {
    resetRequest();
    if (source === 'bank') setBankSections(next);
    else setEngineSections(next);
  };
  const updateSection = (next: Section) => updateSections(sections.map(item => item.id === next.id ? next : item));
  const moveSection = (from: number, to: number) => {
    if (generating || from === to || to < 0 || to >= sections.length) return;
    const next = sections.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    updateSections(next);
  };
  const dragSection = (from: number, offset: number, phase: 'move' | 'release' | 'cancel') => {
    const start = sectionLayouts.current[sections[from].id];
    if (phase === 'cancel' || !start) { setDragTarget(null); return; }
    const position = start.y + start.height / 2 + offset;
    let to = from;
    sections.forEach((section, index) => {
      const layout = sectionLayouts.current[section.id];
      if (!layout) return;
      const middle = layout.y + layout.height / 2;
      if (offset > 0 && index > to && position >= middle) to = index;
      if (offset < 0 && index < to && position <= middle) to = index;
    });
    setDragTarget(phase === 'move' ? sections[to].id : null);
    if (phase === 'release') moveSection(from, to);
  };
  const showPaper = (record: GeneratedPaperRecord, origin: PaperTab) => {
    setReturnTab(origin);
    setShowAnswers(false);
    setPaper(record);
  };
  const generate = async () => {
    if (issue || generateLock.current) return;
    generateLock.current = true;
    setGenerating(true);
    setGenError('');
    const blueprint: Blueprint = {
      class_level: grade,
      board: useCatalogue ? firstBank?.board : syllabusBoard.trim(),
      language: useCatalogue ? firstBank?.language : 'en',
      duration_minutes: duration,
      ...(difficulty === 'MIXED' ? { difficulty_mode: 'MIXED' } : {}),
      ...(source === 'bank' ? {
        source: 'question_bank',
        question_bank: { bankIds: catalogue.selected.map(bank => bank.id) },
        include_image_questions: includeImages,
        selection_resolutions: Object.entries(resolutions).filter(([, reason]) => reason.trim().length >= 10).map(([groupId, reason]) => ({ groupId, reason: reason.trim() })),
      } : { tolerance_pct: 10 }),
      sections: activeSections.map(section => ({
        subject, chapters, difficulty: difficulty === 'MIXED' ? 'MEDIUM' : difficulty, question_type: section.type,
        count: Number(section.count), marks_per_question: Number(section.marks), bloom_target: section.bloom ?? FORMAT_DEFAULTS[section.type].bloom,
        ...(source === 'bank' && section.sectionType ? { section_type: section.sectionType } : {}),
        ...(source === 'bank' && section.paperPart ? { paper_part: section.paperPart } : {}),
        ...(source === 'bank' && Number(section.marks) !== section.sourceMarks ? { source_marks_per_question: section.sourceMarks } : {}),
        ...(section.choice !== 'required' ? { choice: { type: section.choice, count: Number(section.choiceCount) } } : {}),
      })),
    };
    try {
      const record = await PaperForgeService.generatePaper({
        subject, class_level: grade, exam_name: examName.trim(), title: `${examName.trim()} · ${subject}`.slice(0, 300), blueprint,
      }, source === 'bank' ? requestKey.current : undefined);
      showPaper(record, 'create');
      resetRequest();
    } catch (error) {
      const failure = error as ApiError;
      if (failure?.code === 'SELECTION_REVIEW_REQUIRED') {
        try { setConflicts(JSON.parse(failure.errors?.selection_conflicts?.[0] || '[]')); }
        catch { setConflicts([]); }
      }
      setGenError(message(error, 'Generation failed. Try again.'));
    } finally {
      generateLock.current = false;
      setGenerating(false);
    }
  };

  const openSaved = async (id: string, origin: PaperTab = 'saved') => {
    if (opening) return;
    setOpening(id);
    try {
      const record = await PaperForgeService.getPaper(id);
      if (!record) throw new Error('This paper is unavailable.');
      showPaper(record, origin);
    } catch (error) {
      alertCompat('Could not open paper', message(error, 'Try again.'));
    } finally {
      setOpening(null);
    }
  };
  const bankPaper = paper?.blueprint?.source === 'question_bank';
  const print = async (teacher = false) => {
    if (!paper || printOutput) return;
    setPrintOutput(teacher ? 'teacher' : 'student');
    try {
      if (bankPaper) await PaperForgeService.printBankPaper(paper.id, teacher);
      else await PaperForgeService.exportPaper(paper.id);
    } catch (error) {
      alertCompat('Could not export paper', message(error, 'Try again.'));
    } finally {
      setPrintOutput(null);
    }
  };
  const saveQuestions = async (questions: GeneratedQuestion[]) => {
    if (!paper || bankPaper || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await PaperForgeService.updatePaper(paper.id, { questions });
      setPaper(updated?.questions ? updated : { ...paper, questions });
      setEdit(null);
    } catch (error) {
      alertCompat('Could not save changes', message(error, 'Try again.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const caption = [Typography.caption, { color: colors.textSecondary }];
  const strong = [Typography.title, { color: colors.textStrong }];
  const body = [Typography.body, { color: colors.textPrimary }];
  const sectionActions = source === 'bank' && bankSections
    ? <Action label="Reset blueprint" disabled={generating} icon="refresh" onPress={() => {
      resetRequest(); setBankSections(null); setAppliedBlueprint('');
    }} /> : undefined;
  const distribution = paper?.compliance?.distribution;
  const mixedCounts = paper?.blueprint?.difficulty_mode === 'MIXED' ? DIFFICULTIES.map(level =>
    `${difficultyLabel(level)} ${(paper.questions || []).filter(question => question.difficulty === level).length}`,
  ).join(' · ') : '';
  const coverage = distribution?.scopes?.map(scope => [scope.label, scope.count] as const) || Object.entries(distribution?.chapters || {});
  const achieved = bankPaper ? paper?.compliance?.achieved : undefined;
  const hasChoices = totalPrinted > totalQuestions;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} onLayout={event => setWide(event.nativeEvent.layout.width >= 1030)}>
      <TourTarget id="screen.admin-question-papers.overview"><AdminHeader title="Question Paper Generator" /></TourTarget>
      <TourTarget id="screen.admin-question-papers.workspace" native>
        <View style={[styles.tabs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Action label="Create paper" icon="document-text-outline" selected={tab === 'create'} disabled={generating || savingEdit}
            onPress={() => { setPaper(null); setTab('create'); }} />
          {!bankError?.disabled && <Action label="Submitted templates" icon="clipboard-outline" selected={tab === 'templates'} disabled={generating || savingEdit}
            onPress={() => { setPaper(null); setTab('templates'); }} />}
          <Action label="Saved papers" icon="folder-open-outline" selected={tab === 'saved'} disabled={generating || savingEdit}
            onPress={() => { setPaper(null); setTab('saved'); }} />
        </View>
      </TourTarget>

      {paper ? (
        <FlatList
          key={paper.id}
          data={paper.questions || []}
          initialNumToRender={8}
          windowSize={7}
          keyExtractor={(question, index) => question.code ? `${question.code}-${index}` : String(index)}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <Panel title={paper.exam_name || paper.title || 'Paper preview'} icon="document-text-outline">
              <Text style={body}>
                {[paper.class_level, paper.subject, paper.template_version && `Version ${paper.template_version}`, paper.blueprint?.duration_minutes && `${paper.blueprint.duration_minutes} min`, plural(paper.questions?.length || 0, 'question'),
                  achieved?.answer_count != null && achieved.answer_count !== paper.questions?.length && `${achieved.answer_count} to answer`,
                  `${achieved?.total_marks ?? (paper.questions || []).reduce((sum, q) => sum + Number(q.marks), 0)} marks`].filter(Boolean).join(' · ')}
              </Text>
              {mixedCounts !== '' && <Text style={caption}>{mixedCounts}</Text>}
              {coverage.length > 0 && <Text style={caption}>{coverage.map(([chapter, count]) => `${chapter} (${count})`).join(' · ')} · {plural(paper.compliance?.distribution?.image_questions || 0, 'image-based question')}</Text>}
              {bankPaper && <Notice text="Academic review pending. Check the questions, figures and marking before student use." />}
              {bankPaper && paper.blueprint.include_image_questions && paper.compliance?.distribution?.image_questions === 0 &&
                <Notice text="This saved paper has zero figure-based questions. Generate a new paper with Include image-based questions turned on to print figures." />}
              <View style={styles.actions}>
                <Action label="Back" icon="arrow-back" disabled={savingEdit} onPress={() => { setPaper(null); setTab(returnTab); }} />
                <Action label={printOutput === 'student' ? 'Preparing paper…' : bankPaper ? 'Print / Save PDF' : 'Export PDF'} selected icon="print-outline" disabled={!!printOutput} onPress={() => void print()} />
                {bankPaper && <Action label={printOutput === 'teacher' ? 'Preparing key…' : 'Print teacher key'} icon="key-outline" disabled={!!printOutput} onPress={() => void print(true)} />}
                <Action label={showAnswers ? 'Hide answers' : 'Show answers'} icon={showAnswers ? 'eye-off-outline' : 'eye-outline'} onPress={() => setShowAnswers(value => !value)} />
              </View>
            </Panel>
          }
          renderItem={({ item, index }) => {
            const section = item.section == null ? undefined : paper.blueprint?.sections?.[item.section];
            const startsSection = item.section != null && paper.questions[index - 1]?.section !== item.section;
            const figures = (item.assets || []).filter(asset => asset.role === 'student').sort((a, b) => (a.order || 0) - (b.order || 0));
            const figure = (asset: GeneratorFigure) => <BankFigure key={asset.assetId} paperId={paper.id} asset={asset} />;
            return (
            <View style={[styles.previewQuestion, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              {startsSection && section?.section_label && <Text accessibilityRole="header" style={strong}>{section.section_label}</Text>}
              {startsSection && section?.choice && <Text style={caption}>{section.choice.type === 'external'
                ? `Answer any ${section.count} of the ${section.count + section.choice.count} questions in this section.`
                : 'Answer one alternative for each question marked OR.'}</Text>}
              {item.choice_option === 'b' && <Text style={[strong, { color: colors.navIconActive }]}>OR</Text>}
              <View style={styles.split}>
                <View style={styles.grow}>
                  <Text style={strong}>Question {item.question_number ?? index + 1}{item.choice_option && `(${item.choice_option})`}</Text>
                  <Text style={caption}>{[item.section != null && `Section ${String.fromCharCode(65 + item.section)}`, item.question_type, `${item.marks} marks`, item.chapter].filter(Boolean).join(' · ')}</Text>
                </View>
                {!bankPaper && <View style={styles.actions}>
                  <Action label="Edit" disabled={savingEdit} onPress={() => setEdit({ index, text: item.question_text, answer: item.correct_answer })} />
                  <Action label="Remove" disabled={savingEdit || paper.questions.length <= 1} onPress={() => alertCompat('Remove question?', 'This saves the updated question list.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => void saveQuestions(paper.questions.filter((_, i) => i !== index)) },
                  ])} />
                </View>}
              </View>
              {figures.filter(asset => asset.placement === 'above_question').map(figure)}
              <Text style={body}>{item.question_text}</Text>
              {item.options?.map((option, i) => {
                const id = typeof option === 'string' ? String.fromCharCode(65 + i) : option.id;
                return <View key={id} style={styles.stack}>
                  <Text style={body}>{id}. {typeof option === 'string' ? option : option.text}</Text>
                  {figures.filter(asset => asset.placement === 'option' && asset.optionId === id).map(figure)}
                </View>;
              })}
              {figures.filter(asset => asset.placement !== 'above_question' && asset.placement !== 'option').map(figure)}
              {showAnswers && <Notice text={`Answer key · ${item.correct_answer}`} />}
            </View>
            );
          }}
          ListEmptyComponent={<Notice text="This saved paper has no questions available to preview." />}
        />
      ) : tab === 'templates' ? (
        <AdminTemplateQueue onPaper={record => showPaper(record, 'templates')} onOpenPaper={id => void openSaved(id, 'templates')} />
      ) : tab === 'saved' ? (
        <FlatList
          data={savedPapers}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.content}
          refreshing={savedLoading && !savedPapers.length}
          onRefresh={() => void loadSaved()}
          ListHeaderComponent={<Panel title="Saved papers" icon="folder-open-outline" action={<Action label="Refresh" icon="refresh" disabled={savedLoading} onPress={() => void loadSaved()} />}>
            {savedError && <Notice text={savedError} error />}
            {!savedLoading && !savedError && !savedPapers.length && <Text style={caption}>Generated papers will appear here. Create a paper to get started.</Text>}
          </Panel>}
          renderItem={({ item }) => (
            <View style={[styles.historyItem, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.grow}>
                <Text style={strong}>{item.title || item.exam_name || item.subject}</Text>
                <Text style={caption}>{[item.class_level, item.subject, item.template_version && `Version ${item.template_version}`, plural(item.question_count || 0, 'question'), new Date(item.created_at).toLocaleDateString()].filter(Boolean).join(' · ')}</Text>
              </View>
              <Action label={opening === item.id ? 'Opening…' : 'Open paper'} disabled={!!opening} icon="chevron-forward" onPress={() => void openSaved(item.id)} />
            </View>
          )}
          ListFooterComponent={hasMore ? <Action label={savedLoading ? 'Loading…' : 'Load more'} disabled={savedLoading} onPress={() => void loadSaved(savedOffset.current)} /> : null}
        />
      ) : (
        <TourScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" scrollEnabled={!dragTarget}>
          <View style={[styles.workspace, wide && styles.workspaceWide]}>
            <View style={[styles.column, wide && styles.scopeColumn]}>
              <Panel title="Assessment scope" icon="layers-outline" action={useCatalogue && !bankError && !bankLoading
                ? <Action label="Refresh catalogue" icon="refresh" disabled={generating} onPress={() => void loadBanks()} /> : undefined}>
                <View style={styles.actions}>
                  <Action label="Question bank" icon="library-outline" selected={source === 'bank'} disabled={generating} onPress={() => { if (source !== 'bank') { resetRequest(); setSource('bank'); } }} />
                  <Action label="PaperForge AI" icon="sparkles-outline" selected={source === 'engine'} disabled={generating} onPress={() => { if (source !== 'engine') { resetRequest(); setSource('engine'); } }} />
                </View>
                {source === 'engine' && <View style={styles.stack}>
                  <Text style={caption}>AI generation requires PaperForge to be enabled for your school. Image controls apply to question-bank papers.</Text>
                  <View style={styles.actions}>
                    <Action label="Use bank catalogue" selected={useCatalogue} disabled={generating} onPress={() => { resetRequest(); setEngineScope('catalogue'); }} />
                    <Action label="Use school syllabus" selected={!useCatalogue} disabled={generating} onPress={() => { resetRequest(); setEngineScope('syllabus'); }} />
                  </View>
                </View>}
                {useCatalogue ? <>
                  {bankLoading ? <View style={styles.inline}><ActivityIndicator color={colors.navIconActive} /><Text style={caption}>Loading assigned chapter banks…</Text></View>
                    : bankError ? <><Notice text={bankError.message} error /><View style={styles.actions}><Action label="Retry catalogue" icon="refresh" onPress={() => void loadBanks()} /></View></>
                      : !banks.length ? <Notice text="Your school has no assigned chapter banks. Ask your administrator to assign banks for the syllabus you need." /> : <>
                        <View style={styles.formRow}>
                          <View style={styles.formCell}><PickerField label="Class" placeholder="Select class" options={catalogue.classes} value={[catalogue.grade].filter(Boolean)} disabled={generating}
                            onChange={([gradeKey]) => { if (gradeKey !== catalogue.grade) changeScope({ ...EMPTY_SCOPE, grade: gradeKey }, true); }} /></View>
                          <View style={styles.formCell}><PickerField label="Subject" placeholder={catalogue.grade ? 'Select subject' : 'Choose a class first'} options={catalogue.subjects} value={[scope.subject].filter(Boolean)} disabled={generating}
                            onChange={([subjectKey]) => { if (subjectKey !== scope.subject) changeScope({ ...EMPTY_SCOPE, grade: catalogue.grade, subject: subjectKey }, true); }} /></View>
                        </View>
                        {catalogue.curricula.length > 1 && <PickerField label="Curriculum and language" placeholder="Select curriculum" options={catalogue.curricula} value={[catalogue.curriculum].filter(Boolean)} disabled={generating}
                          onChange={([curriculum]) => { if (curriculum !== catalogue.curriculum) changeScope({ ...scope, curriculum, chapters: [] }, true); }} />}
                        <PickerField label="Chapters" placeholder={scope.subject ? 'Select one or more chapters' : 'Choose a subject first'}
                          options={catalogue.chapterBanks.map(bank => ({ id: bank.id, label: bank.chapter, detail: `${plural(bank.question_count, 'question')}${bank.image_question_count ? ` · ${bank.image_question_count} with figures` : ''}` }))}
                          value={catalogue.selected.map(bank => bank.id)} multiple disabled={generating}
                          onChange={ids => changeScope({ ...scope, chapters: ids })} />
                        {catalogue.selected.length > 0 && <View style={styles.actions}>
                          {catalogue.selected.map(bank => <Pressable key={bank.id} accessibilityRole="button" accessibilityLabel={`Remove chapter ${bank.chapter}`} disabled={generating}
                            onPress={() => changeScope({ ...scope, chapters: scope.chapters.filter(id => id !== bank.id) })}
                            style={({ pressed }) => [styles.chip, { backgroundColor: colors.navPill, opacity: pressed ? 0.65 : 1 }]}>
                            <Text style={[Typography.caption, { color: colors.navIconActive, flexShrink: 1 }]}>{bank.chapter}</Text><Ionicons name="close" size={16} color={colors.navIconActive} />
                          </Pressable>)}
                        </View>}
                        {catalogue.curricula.length === 1 && <Text style={caption}>{catalogue.curricula[0].label}{source === 'bank' ? ' · Academic review pending' : ''}</Text>}
                      </>}
                </> : <>
                  {syllabusError || chapterError ? <><Notice text={syllabusError || chapterError} error />
                    <View style={styles.actions}><Action label="Retry syllabus" icon="refresh" onPress={() => setSyllabusReload(value => value + 1)} /></View></> : null}
                  {!syllabus && !syllabusError && <View style={styles.inline}><ActivityIndicator color={colors.navIconActive} /><Text style={caption}>Loading school syllabus…</Text></View>}
                  {syllabus && !syllabusClasses.length && <Notice text="No classes have chapters configured in Syllabus Tracker for the current academic year." />}
                  {!!syllabusClasses.length && <>
                    <View style={styles.formRow}>
                      <View style={styles.formCell}><PickerField label="Class" placeholder="Select class" options={syllabusClasses}
                        value={[syllabusClass].filter(Boolean)} disabled={generating} onChange={([id]) => {
                          if (id === syllabusClass) return;
                          resetRequest(); setSyllabusClass(id); setSyllabusSubject(''); setSyllabusChapters(null);
                          setSyllabusChapterIds([]); setChapterError('');
                        }} /></View>
                      <View style={styles.formCell}><PickerField label="Subject" placeholder={syllabusClass ? 'Select subject' : 'Choose a class first'}
                        options={syllabusSubjects} value={[syllabusSubject].filter(Boolean)} disabled={generating} onChange={([id]) => {
                          if (id === syllabusSubject) return;
                          resetRequest(); setSyllabusSubject(id); setSyllabusChapters(null); setSyllabusChapterIds([]); setChapterError('');
                        }} /></View>
                    </View>
                    <PickerField label="Chapters" placeholder={!syllabusSubject ? 'Choose a subject first' : chapterError
                      ? 'Chapters unavailable' : !syllabusChapters ? 'Loading chapters…' : syllabusChapterOptions.length ? 'Select one or more chapters' : 'No chapters configured'}
                      options={syllabusChapterOptions} value={syllabusChapterIds} multiple disabled={generating}
                      onChange={ids => { resetRequest(); setSyllabusChapterIds(ids); }} />
                    <Field label="Board" value={syllabusBoard} maxLength={200} editable={!generating}
                      onChangeText={value => { resetRequest(); setSyllabusBoard(value); }} />
                  </>}
                </>}
              </Panel>

              <Panel title="Paper settings" icon="options-outline">
                <View style={styles.formRow}>
                  <View style={styles.formCell}><Field label="Exam title" placeholder="e.g. Mid-term examination" value={examName} maxLength={200} editable={!generating} onChangeText={value => { resetRequest(); setExamName(value); }} /></View>
                  <View style={styles.durationCell}><Field label="Duration (min)" value={durationText} maxLength={4} keyboardType="number-pad" editable={!generating} onChangeText={value => { resetRequest(); setDurationText(value.replace(/\D/g, '')); }} /></View>
                </View>
                <View style={styles.stack}>
                  <Text style={strong}>Target difficulty</Text>
                  <View style={styles.actions}>{DIFFICULTY_OPTIONS.map(level => <Action key={level} label={difficultyLabel(level)} selected={difficulty === level} disabled={generating}
                    onPress={() => { if (difficulty !== level) { resetRequest(); setDifficulty(level); } }} />)}</View>
                  {difficulty === 'MIXED'
                    ? <Text style={caption}>Includes easy, medium and hard questions across the paper. Requires at least three printed questions.</Text>
                    : source === 'bank' && <Text style={caption}>Question types, marks and chapter coverage are required. Difficulty is a preference.</Text>}
                </View>
                {source === 'bank' && <View style={[styles.toggleRow, { borderColor: colors.border, backgroundColor: colors.background }]}>
                  <Ionicons name="image-outline" size={20} color={colors.navIconActive} />
                  <View style={styles.grow}>
                    <Text style={strong}>Include image-based questions</Text>
                    <Text style={caption}>{!includeImages ? 'Text-only student paper.' : eligibleImageCount ? `At least one figure-based question · ${plural(eligibleImageCount, 'eligible question')}` : 'A figure-based question is required when this is on.'}</Text>
                  </View>
                  <Switch accessibilityLabel="Include image-based questions" value={includeImages} disabled={generating} trackColor={{ false: colors.border, true: colors.primary }}
                    onValueChange={value => { resetRequest(); setIncludeImages(value); }} />
                </View>}
              </Panel>
            </View>

            <View style={[styles.column, wide && styles.blueprintColumn]}>
              <Panel title="Paper blueprint" icon="list-outline" action={sectionActions}>
                {boardCategory && !boardFormats && !boardFormatError && <Text style={caption}>Loading Telangana SSC blueprints…</Text>}
                {boardCategory && !!boardFormatError && <View style={styles.stack}>
                  <Notice text={boardFormatError} error />
                  <Action label="Retry board blueprints" icon="refresh" onPress={() => setBoardFormatRetry(value => value + 1)} />
                </View>}
                {!!boardBlueprints.length && <PickerField label="Board blueprint" placeholder="Choose a Telangana SSC format"
                  options={boardBlueprints.map(({ id, name }) => ({ id, label: name, detail: '80 marks · 180 min' }))}
                  value={selectedBlueprint ? [selectedBlueprint.id] : []} disabled={generating}
                  onChange={([id]) => applyBoardBlueprint(id)} />}
                {selectedBlueprint && <View style={styles.actions}>
                  {Object.values(selectedBlueprint.sources).map(evidence => <Action key={evidence.url} label={evidence.label}
                    icon="open-outline" onPress={() => { void Linking.openURL(evidence.url).catch(() => setGenError('Could not open the board paper reference.')); }} />)}
                </View>}
                <View style={[styles.summary, { backgroundColor: colors.navPill }]}>
                  {[[totalQuestions, hasChoices ? 'To answer' : 'Questions'], ...(hasChoices ? [[totalPrinted, 'Printed prompts']] : []), [totalMarks, 'Total marks'], [chapters.length, 'Chapters']].map(([value, label]) =>
                    <View key={label} style={styles.metric}><Text style={[Typography.subheading, { color: colors.navIconActive }]}>{value}</Text><Text style={caption}>{label}</Text></View>)}
                </View>
                {source === 'bank' && catalogue.selected.length > 0 && <Text style={caption}>{plural(availableCount, 'eligible question')} across the selected chapters. Each selected chapter must appear in the paper.</Text>}
                {sections.length === 0 && <Text style={caption}>{catalogue.selected.length ? 'There are no eligible formats with these image settings.' : 'Select chapters to see available question types and marks.'}</Text>}
                {sections.length > 1 && <Text style={caption}>Drag the grip or use the arrows to reorder sections.</Text>}
                {source === 'engine' && <Text style={caption}>Use the question bank for optional questions and half marks.</Text>}
                <View style={styles.sectionList}>
                {sections.map((section, index) => {
                  const letter = sectionLetter(index);
                  const key = formatKey(section.type, section.sourceMarks, section.sectionType);
                  const available = inventory.get(key)?.available ?? 0;
                  const formats = bankFormats.filter(format => format.type === section.type && format.sectionType === section.sectionType);
                  const shortage = source === 'bank' && (demandByFormat.get(key) ?? 0) > available;
                  const label = section.sectionLabel || QUESTION_LABELS[section.type];
                  return (
                    <View key={section.id} onLayout={event => { sectionLayouts.current[section.id] = event.nativeEvent.layout; }}
                      style={[styles.format, { borderColor: dragTarget === section.id ? colors.navIconActive : colors.border, backgroundColor: dragTarget === section.id ? colors.navPill : colors.background }]}>
                      <View style={styles.split}>
                        <View style={styles.grow}>
                          <Text style={[Typography.caption, { color: colors.navIconActive }]}>{section.paperPart ? `Part ${section.paperPart} · ` : ''}Section {letter} · {sectionMarks(section)} marks</Text>
                          <Text style={strong}>{label}</Text>
                        </View>
                        <View style={styles.inline}>
                          <SectionOrderControls section={letter} disabled={generating} canMoveUp={index > 0} canMoveDown={index < sections.length - 1}
                            onMove={direction => moveSection(index, index + direction)} onDrag={(offset, phase) => dragSection(index, offset, phase)} />
                          {source === 'bank' && <Pressable accessibilityRole="button" accessibilityLabel={`Remove Section ${letter}`} disabled={generating}
                            onPress={() => updateSections(sections.filter(item => item.id !== section.id))}
                            style={({ pressed }) => [styles.removeSection, { borderColor: colors.border, opacity: generating ? 0.45 : pressed ? 0.72 : 1 }]}>
                            <Ionicons name="trash-outline" size={17} color={colors.textSecondary} />
                          </Pressable>}
                        </View>
                      </View>
                      <View style={styles.formRow}>
                        <View style={styles.formCell}><Field label={section.choice === 'required' ? `${section.type} count` : 'Questions to answer'} value={section.count} keyboardType="number-pad" maxLength={2} editable={!generating}
                          onChangeText={value => updateSection({ ...section, count: value.replace(/\D/g, '') })} /></View>
                        <View style={styles.formCell}><Field label={`Marks per ${section.type}`} value={section.marks} keyboardType={source === 'bank' ? 'decimal-pad' : 'number-pad'} maxLength={6} editable={!generating}
                          onChangeText={value => {
                            const marks = value.replace(',', '.');
                            if ((source === 'bank' ? /^\d{0,3}(\.\d{0,2})?$/ : /^\d{0,3}$/).test(marks)) updateSection({ ...section, marks });
                          }} /></View>
                      </View>
                      {source === 'bank' && <>
                        {formats.length > 1 && <PickerField label="Bank format" placeholder="Select bank format" disabled={generating}
                          options={formats.map(format => ({ id: String(format.marks), label: `${plural(format.marks, 'bank mark')} · ${format.available} available` }))}
                          value={[String(section.sourceMarks)]} onChange={([value]) => updateSection({ ...section, sourceMarks: Number(value) })} />}
                        <Text style={[caption, shortage && { color: colors.alertTextDanger }]}>{available} available in the {plural(section.sourceMarks, 'mark')} bank format{shortage ? ` · ${demandByFormat.get(key)} needed. Add chapters or edit this section` : ''}.</Text>
                        <View style={styles.formRow}>
                          <View style={styles.formCell}><PickerField label={`Choice for Section ${letter}`} placeholder="Select choice rule" disabled={generating}
                            options={CHOICE_OPTIONS} value={[section.choice]} onChange={([value]) => {
                              if (value === 'required' || value === 'internal' || value === 'external') updateSection({ ...section, choice: value });
                            }} /></View>
                          {section.choice !== 'required' && <View style={styles.formCell}><Field label={section.choice === 'internal' ? 'OR pairs' : 'Extra questions'}
                            value={section.choiceCount} keyboardType="number-pad" maxLength={2} editable={!generating}
                            onChangeText={value => updateSection({ ...section, choiceCount: value.replace(/\D/g, '') })} /></View>}
                        </View>
                        {section.choice !== 'required' && <Text style={caption}>{printedCount(section)} prompts printed · {Number(section.count)} to answer</Text>}
                      </>}
                    </View>
                  );
                })}
                </View>
                {bankFormats.length > 0 && <PickerField label="Add question format" placeholder={sections.length < 20 ? 'Select type and marks' : 'Section limit reached'} value={[]}
                  options={bankFormats.map(format => ({
                    id: formatKey(format.type, format.marks, format.sectionType),
                    label: `${format.sectionLabel || QUESTION_LABELS[format.type]} · ${plural(format.marks, 'mark')}`,
                    detail: format.sectionType ? `${QUESTION_LABELS[format.type]} · ${format.available} available` : `${format.available} available`,
                  }))}
                  disabled={generating || sections.length >= 20} onChange={([id]) => {
                    const format = inventory.get(id);
                    if (!format) return;
                    updateSections([...sections, {
                      ...makeSection(`added-${++sectionSequence.current}`, format.type, format.marks, 1, format.sectionType, format.sectionLabel),
                      paperPart: sections.at(-1)?.paperPart,
                    }]);
                  }} />}
                {genError && <Notice text={genError} error />}
                {conflicts.map(conflict => <View key={conflict.groupId} style={styles.stack}>
                  <Text style={caption}>{conflict.reason}</Text>
                  <Field label={`Overlap review · ${conflict.codes.join(', ')}`} placeholder="Give a reason (at least 10 characters)"
                    value={resolutions[conflict.groupId] || ''} maxLength={2000} multiline editable={!generating}
                    onChangeText={reason => setResolutions(previous => ({ ...previous, [conflict.groupId]: reason }))} />
                </View>)}
                {issue && <Text accessibilityLiveRegion="polite" style={caption}>{issue}</Text>}
                <PremiumButton title={generating ? 'Generating paper…' : genError ? 'Retry generation' : 'Generate paper'} height={50}
                  colors={[colors.primary, colors.primaryDark]} loading={generating} disabled={Boolean(issue)} onPress={() => void generate()} />
              </Panel>
            </View>
          </View>
        </TourScrollView>
      )}

      {edit && <Modal visible transparent animationType="fade" onRequestClose={() => { if (!savingEdit) setEdit(null); }}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={[styles.editDialog, { backgroundColor: colors.surface }]}>
            <Text style={strong}>Edit question {edit.index + 1}</Text>
            <Field label="Question text" multiline value={edit.text} editable={!savingEdit} onChangeText={text => setEdit({ ...edit, text })} />
            <Field label="Answer" multiline value={edit.answer} editable={!savingEdit} onChangeText={answer => setEdit({ ...edit, answer })} />
            <View style={styles.actions}>
              <Action label="Cancel" disabled={savingEdit} onPress={() => setEdit(null)} />
              <Action label={savingEdit ? 'Saving…' : 'Save changes'} selected disabled={savingEdit || !edit.text.trim() || !edit.answer.trim()}
                onPress={() => { if (paper) void saveQuestions(paper.questions.map((q, i) => i === edit.index ? { ...q, question_text: edit.text.trim(), correct_answer: edit.answer.trim() } : q)); }} />
            </View>
          </View>
        </View>
      </Modal>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md, borderBottomWidth: 1 },
  content: { width: '100%', maxWidth: 1360, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xxxl, gap: Spacing.md },
  workspace: { gap: Spacing.md },
  workspaceWide: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  column: { gap: Spacing.md, minWidth: 0 },
  scopeColumn: { flex: 1.15 },
  blueprintColumn: { flex: 1 },
  panel: { borderWidth: 1, borderRadius: Radii.xxl, padding: Spacing.md, gap: Spacing.md },
  iconTile: { width: 38, height: 38, borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: Spacing.sm },
  split: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  stack: { gap: Spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  formRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  formCell: { flexGrow: 1, flexShrink: 1, flexBasis: 130, minWidth: 0 },
  durationCell: { flexGrow: 0.35, flexShrink: 1, flexBasis: 115 },
  chip: { minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, borderRadius: Radii.pill, paddingHorizontal: Spacing.sm },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderWidth: 1, borderRadius: Radii.lg, padding: Spacing.sm },
  summary: { flexDirection: 'row', justifyContent: 'space-around', borderRadius: Radii.lg, padding: Spacing.sm, gap: Spacing.xxs },
  metric: { alignItems: 'center' },
  format: { borderWidth: 1, borderRadius: Radii.lg, padding: Spacing.sm, gap: Spacing.xs },
  sectionList: { gap: Spacing.md },
  removeSection: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: Radii.md },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs, borderWidth: 1, borderRadius: Radii.md, padding: Spacing.sm },
  previewQuestion: { borderWidth: 1, borderRadius: Radii.lg, marginTop: Spacing.sm, padding: Spacing.md, gap: Spacing.xs },
  historyItem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', borderWidth: 1, borderRadius: Radii.lg, marginTop: Spacing.sm, padding: Spacing.md, gap: Spacing.sm },
  figure: { width: '100%', maxWidth: 400, maxHeight: 310 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.md, backgroundColor: 'rgba(11,15,25,0.58)' },
  editDialog: { width: '100%', maxWidth: 580, padding: Spacing.md, gap: Spacing.sm, borderRadius: Radii.xxl },
});
