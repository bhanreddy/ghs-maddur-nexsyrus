import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { Radii, Spacing, Typography } from '../../theme/themes';
import PremiumButton from '../../components/PremiumButton';
import type { FormatPreset, PaperFormat, PaperFormatCategory, PaperFormatSection, PaperTemplate, PresetFormatOption, ScopeInventory } from '../../services/paperTemplateService';
import { paperTemplateService } from '../../services/paperTemplateService';
import { FORMAT_DEFAULTS, QUESTION_LABELS, QUESTION_TYPES } from './blueprint';
import { Action, Field, PickerField } from './controls';

export const templateError = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Try again.';
export const paperMarks = (format: PaperFormat) => Number(format.sections.reduce((total, section) =>
  total + section.count * section.marks_per_question, 0).toFixed(2));
const categoryLabels: Record<PaperFormatCategory, string> = {
  telugu: 'Telugu', hindi: 'Hindi', english: 'English', other: 'Other subjects',
};
export const formatCategoryLabel = (category?: PaperFormatCategory) => category ? categoryLabels[category] : 'Shared across subjects';
export const formatMatchesSubject = (format: PaperFormat, category: PaperFormatCategory) => format.category
  ? format.category === category : category !== 'other' || !format.sections.some(section => section.section_type);
export const formatSectionLabel = (section: PaperFormatSection) => section.section_type
  ? section.section_type.replace(/_/g, ' ').replace(/^./, letter => letter.toUpperCase()) : QUESTION_LABELS[section.question_type];

export function TemplateText({ children, title, error }: { children: React.ReactNode; title?: boolean; error?: boolean }) {
  const { theme: { colors } } = useTheme();
  return <Text accessibilityRole={title ? 'header' : error ? 'alert' : undefined}
    style={[title ? Typography.subheading : Typography.body, { color: error ? colors.alertTextDanger : title ? colors.textStrong : colors.textPrimary }]}>
    {children}
  </Text>;
}

export function TemplatePanel({ children }: { children: React.ReactNode }) {
  const { theme: { colors } } = useTheme();
  return <View style={[templateStyles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>;
}

export function TemplateButton({ label, onPress, loading, disabled }: {
  label: string; onPress: () => void; loading?: boolean; disabled?: boolean;
}) {
  const { theme: { colors } } = useTheme();
  return <PremiumButton title={label} colors={[colors.primary, colors.primaryDark]} onPress={onPress} loading={loading} disabled={disabled} />;
}

export function TemplateSummary({ template }: { template: PaperTemplate }) {
  return <>
    <TemplateText title>{template.exam_title}</TemplateText>
    <TemplateText>{template.scope.className} · {template.scope.subjectName} · {template.status}</TemplateText>
    <TemplateText>{template.preset_name} · {paperMarks(template.format)} marks · {template.format.duration_minutes} min</TemplateText>
    {template.version_count > 0 && <TemplateText>{template.version_count} {template.version_count === 1 ? 'version' : 'versions'}</TemplateText>}
  </>;
}

export function TemplateDetails({ template }: { template: PaperTemplate }) {
  return <>
    {template.author_name && <TemplateText>Submitted by {template.author_name}</TemplateText>}
    {template.scope.banks.map(bank => <TemplateText key={bank.id}>
      {bank.chapter} · {bank.topics.length ? bank.topics.map(topic => topic.name).join(', ') : 'Whole chapter'}
    </TemplateText>)}
    <TemplateText>{template.format.include_image_questions ? 'Requires an image-based question' : 'Text only'}</TemplateText>
    {template.format.sections.map((section, index) => <TemplateText key={index}>
      {section.paper_part ? `Part ${section.paper_part} · ` : ''}{index + 1}. {formatSectionLabel(section)} · {section.count} × {section.marks_per_question} marks
      {section.source_marks_per_question && section.source_marks_per_question !== section.marks_per_question
        ? ` · ${section.source_marks_per_question}-mark bank format` : ''}
      {section.choice ? ` · ${section.choice.count} ${section.choice.type} choice` : ''}
    </TemplateText>)}
    {template.return_reason && <TemplateText error>{template.return_reason}</TemplateText>}
  </>;
}

type SectionInput = {
  key: number;
  section: PaperFormatSection;
  count: string;
  marks: string;
  sourceMarks: string;
  choice: 'required' | 'internal' | 'external';
  choices: string;
};
const choiceOptions = [
  { id: 'required', label: 'All required' },
  { id: 'internal', label: 'Internal choice' },
  { id: 'external', label: 'External choice' },
];

function sectionInput(key: number, section?: PaperFormatSection): SectionInput {
  const defaults = section || { question_type: 'MCQ', count: 5, marks_per_question: 1, difficulty: 'MEDIUM',
    bloom_target: 'KNOWLEDGE' } as const;
  return {
    key, section: defaults, count: String(defaults.count), marks: String(defaults.marks_per_question),
    sourceMarks: String(section?.source_marks_per_question ?? defaults.marks_per_question),
    choice: section?.choice?.type || 'required', choices: String(section?.choice?.count || 1),
  };
}

type EditorProps = {
  existing?: FormatPreset;
  initialCategory?: PaperFormatCategory;
  inventory?: ScopeInventory[];
  boardPartA?: Pick<PaperFormat, 'duration_minutes' | 'sections'>;
  boardLanguagePresets?: boolean;
  onClose: () => void;
  onSave: (preset: FormatPreset) => void;
};

export function PresetEditor(props: EditorProps) {
  const [options, setOptions] = useState<PresetFormatOption[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    paperTemplateService.formatOptions().then(result => {
      if (active) setOptions(result);
    }).catch(failure => {
      if (active) setError(templateError(failure));
    });
    return () => { active = false; };
  }, [attempt]);
  if (options) return <PresetForm {...props} options={options} />;
  return <View style={templateStyles.content}><TemplatePanel>
    <TemplateText error={!!error}>{error || 'Loading paper formats…'}</TemplateText>
    {!!error && <Action label="Retry" onPress={() => setAttempt(value => value + 1)} />}
    <Action label="Cancel" onPress={props.onClose} />
  </TemplatePanel></View>;
}

function starterSections(option: PresetFormatOption | undefined, inventory: ScopeInventory[]) {
  const formats = inventory.flatMap(scope => scope.formats);
  return option?.starter.map((section, index) => {
    const defaults = FORMAT_DEFAULTS[section.question_type];
    const matching = formats.filter(row =>
      row.pedagogical_type === section.question_type && (row.section_type || undefined) === section.section_type && row.available > row.with_images);
    const marks = matching.find(row => row.marks === defaults.marks)?.marks ?? matching[0]?.marks ?? defaults.marks;
    return sectionInput(index, { ...section, count: 1, marks_per_question: marks, bloom_target: defaults.bloom, difficulty: 'MEDIUM' });
  }) ?? [sectionInput(0)];
}

function PresetForm({ existing, initialCategory, inventory = [], boardPartA, boardLanguagePresets = true, options, onClose, onSave }: EditorProps & { options: PresetFormatOption[] }) {
  const { theme: { colors } } = useTheme();
  const [category, setCategory] = useState(existing ? existing.format.category : initialCategory);
  const option = options.find(item => item.id === category);
  const boardBlueprints = !existing && boardLanguagePresets ? option?.board_blueprints ?? [] : [];
  const [selectedBlueprint, setSelectedBlueprint] = useState('');
  const [name, setName] = useState(existing?.name || '');
  const [duration, setDuration] = useState(String(existing?.format.duration_minutes ?? 45));
  const [images, setImages] = useState(existing?.format.include_image_questions || false);
  const [sections, setSections] = useState(() => existing
    ? existing.format.sections.map((section, index) => sectionInput(index, section)) : starterSections(option, inventory));
  const nextKey = useRef(sections.length);
  const changedSections = useRef(false);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const patch = (key: number, fields: Partial<SectionInput>) => {
    changedSections.current = true;
    setSections(rows => rows.map(row => row.key === key ? { ...row, ...fields } : row));
  };
  const move = (index: number, direction: -1 | 1) => {
    changedSections.current = true;
    setSections(rows => {
      const next = [...rows];
      const [row] = next.splice(index, 1);
      next.splice(index + direction, 0, row);
      return next;
    });
  };
  const format: PaperFormat = {
    ...(category ? { category } : {}),
    duration_minutes: Number(duration),
    include_image_questions: images,
    sections: sections.map(row => ({
      question_type: row.section.question_type, count: Number(row.count), marks_per_question: Number(row.marks),
      source_marks_per_question: Number(row.sourceMarks), bloom_target: row.section.bloom_target, difficulty: row.section.difficulty,
      ...(row.section.section_type ? { section_type: row.section.section_type } : {}),
      ...(row.section.paper_part ? { paper_part: row.section.paper_part } : {}),
      ...(row.choice === 'required' ? {} : { choice: { type: row.choice, count: Number(row.choices) } }),
    })),
  };
  const isReady = !!existing || !!category;
  const needsLanguageFormat = category === 'other' && sections.some(row => row.section.section_type);
  const save = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { onSave(await paperTemplateService.savePreset(name.trim(), format, existing)); }
    catch (failure) { setError(templateError(failure)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={templateStyles.content}>
    <TemplatePanel>
      <TemplateText title>{existing ? 'Edit format preset' : 'New format preset'}</TemplateText>
      {((existing && existing.format.category) || (!existing && initialCategory))
        ? <TemplateText>{option?.label ?? formatCategoryLabel(category)}</TemplateText>
        : <PickerField label="Subject format" placeholder={existing ? 'Shared across subjects' : 'Choose a subject format'} disabled={busy}
          options={options.map(({ id, label }) => ({ id, label }))} value={category ? [category] : []}
          onChange={([id]) => {
            const nextOption = options.find(item => item.id === id);
            if (!nextOption || nextOption.id === category) return;
            setSelectedBlueprint('');
            if (!existing && !changedSections.current) {
              const initial = starterSections(nextOption, inventory);
              nextKey.current = initial.length;
              setSections(initial);
            }
            setCategory(nextOption.id);
          }} />}
      {isReady && <>
        {!!boardBlueprints.length && <PickerField label="Board blueprint" placeholder="Choose a Telangana SSC Class 10 format"
          options={boardBlueprints.map(({ id, name }) => ({ id, label: name, detail: '80 marks · 180 min' }))}
          value={selectedBlueprint ? [selectedBlueprint] : []} disabled={busy}
          onChange={([id]) => {
            const blueprint = boardBlueprints.find(item => item.id === id);
            if (!blueprint) return;
            changedSections.current = true;
            setSelectedBlueprint(id);
            setName(`Telangana SSC · ${blueprint.name}`);
            setDuration(String(blueprint.format.duration_minutes));
            setImages(blueprint.format.include_image_questions);
            setSections(blueprint.format.sections.map((section, index) => sectionInput(index, section)));
            nextKey.current = blueprint.format.sections.length;
          }} />}
        <Field label="Preset name" value={name} onChangeText={setName} maxLength={100} editable={!busy} />
        <Field label="Duration (minutes)" value={duration} onChangeText={setDuration} keyboardType="number-pad" maxLength={4} editable={!busy} />
        {!existing && boardPartA && <Action label="Use March 2026 SSC Part A layout" disabled={busy} onPress={() => {
          changedSections.current = true;
          setDuration(String(boardPartA.duration_minutes));
          setSections(boardPartA.sections.map((section, index) => sectionInput(index, section)));
          nextKey.current = boardPartA.sections.length;
        }} />}
        <View style={templateStyles.row}>
          <TemplateText>Include an image-based question</TemplateText>
          <Switch accessibilityLabel="Include an image-based question" value={images} onValueChange={setImages} disabled={busy}
            trackColor={{ true: colors.primary }} />
        </View>
      </>}
    </TemplatePanel>
    {isReady && sections.map((row, index) => <TemplatePanel key={row.key}>
      <View style={templateStyles.row}>
        <TemplateText title>{row.section.paper_part ? `Part ${row.section.paper_part} · ` : ''}Section {index + 1}</TemplateText>
        <Action label={`Move section ${index + 1} up`} icon="arrow-up" disabled={busy || index === 0} onPress={() => move(index, -1)} />
        <Action label={`Move section ${index + 1} down`} icon="arrow-down" disabled={busy || index === sections.length - 1} onPress={() => move(index, 1)} />
        <Action label={`Remove section ${index + 1}`} disabled={busy || sections.length === 1} onPress={() => {
          changedSections.current = true;
          setSections(items => items.filter(item => item.key !== row.key));
        }} />
      </View>
      <PickerField label={`Section ${index + 1} question type`} placeholder="Choose a question type" disabled={busy}
        options={QUESTION_TYPES.map(id => ({ id, label: QUESTION_LABELS[id] }))} value={[row.section.question_type]}
        onChange={([type]) => {
          const question_type = type as PaperFormatSection['question_type'];
          const defaults = FORMAT_DEFAULTS[question_type];
          patch(row.key, { marks: String(defaults.marks), sourceMarks: String(defaults.marks),
            section: { ...row.section, question_type, bloom_target: defaults.bloom } });
        }} />
      {(option?.sections.length || row.section.section_type) ? <PickerField label={`Section ${index + 1} content type`}
        placeholder="General question type" disabled={busy}
        options={[{ id: '', label: 'General question type' }, ...(option?.sections ?? []),
          ...(row.section.section_type && !option?.sections.some(section => section.id === row.section.section_type)
            ? [{ id: row.section.section_type, label: formatSectionLabel(row.section) }] : [])]}
        value={[row.section.section_type ?? '']} onChange={([sectionType]) => patch(row.key, {
          section: { ...row.section, section_type: sectionType || undefined },
        })} /> : null}
      <Field label="Questions to answer" value={row.count} onChangeText={count => patch(row.key, { count })} keyboardType="number-pad" maxLength={2} editable={!busy} />
      <Field label="Bank marks per question" value={row.sourceMarks} onChangeText={sourceMarks => patch(row.key, { sourceMarks })} keyboardType="decimal-pad" maxLength={6} editable={!busy} />
      <Field label="Exam marks per question" value={row.marks} onChangeText={marks => patch(row.key, { marks })} keyboardType="decimal-pad" maxLength={6} editable={!busy} />
      <PickerField label={`Section ${index + 1} choice rule`} placeholder="Choose a choice rule" disabled={busy}
        options={choiceOptions} value={[row.choice]} onChange={([choice]) => patch(row.key, { choice: choice as SectionInput['choice'] })} />
      {row.choice !== 'required' && <Field label="Extra printed alternatives" value={row.choices} onChangeText={choices => patch(row.key, { choices })}
        keyboardType="number-pad" maxLength={2} editable={!busy} />}
    </TemplatePanel>)}
    <TemplatePanel>
      {isReady && <>
        <Action label="Add section" icon="add" disabled={busy || sections.length >= 20} onPress={() => {
          changedSections.current = true;
          const section = sectionInput(nextKey.current++);
          setSections(rows => [...rows, section]);
        }} />
        <TemplateText>{paperMarks(format)} marks · {format.duration_minutes || '—'} min</TemplateText>
        {!!error && <TemplateText error>{error}</TemplateText>}
        {needsLanguageFormat && <TemplateText error>Choose a language format or clear the language section types.</TemplateText>}
        <TemplateButton label="Save preset" loading={busy} disabled={!name.trim() || !duration || needsLanguageFormat} onPress={() => void save()} />
      </>}
      <Action label="Cancel" disabled={busy} onPress={onClose} />
    </TemplatePanel>
  </ScrollView>;
}

export const templateStyles = StyleSheet.create({
  content: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: Spacing.md, gap: Spacing.sm },
  panel: { borderWidth: 1, borderRadius: Radii.lg, padding: Spacing.md, gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.sm },
});
