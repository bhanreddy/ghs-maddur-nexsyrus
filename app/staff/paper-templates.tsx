import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, ScrollView, StyleSheet, View } from 'react-native';
import StaffHeader from '../../src/components/StaffHeader';
import { useTheme } from '../../src/hooks/useTheme';
import { Action, Field, PickerField } from '../../src/features/question-papers/controls';
import { languageName, normalize } from '../../src/features/question-papers/blueprint';
import {
  formatCategoryLabel, formatMatchesSubject, formatSectionLabel, paperMarks, PresetEditor, TemplateButton, TemplateDetails,
  templateError, TemplatePanel, templateStyles, TemplateSummary, TemplateText,
} from '../../src/features/question-papers/templateControls';
import { paperTemplateService, TEMPLATE_PAGE } from '../../src/services/paperTemplateService';
import type { FormatPreset, PaperTemplate, ScopeInventory, TemplateBank, TemplateSelection } from '../../src/services/paperTemplateService';

const blank: TemplateSelection = { classId: '', subjectId: '', banks: [] };
type PresetEdit = { existing?: FormatPreset };
const editable = (item: PaperTemplate | null) => !item || item.status === 'Draft' || item.status === 'Returned';

function priorSelection(template: PaperTemplate): TemplateSelection {
  return { classId: template.class_id, subjectId: template.subject_id,
    banks: template.scope.banks.map(bank => ({ bankId: bank.id, topicIds: bank.topics.map(topic => topic.id) })) };
}

function hierarchy(bank: TemplateBank, id: string) {
  const parents = new Map(bank.topics.map(topic => [topic.id, topic.parent_id]));
  const result: string[] = [];
  for (let parent = parents.get(id); parent; parent = parents.get(parent)) result.push(parent);
  return result;
}

export default function StaffPaperTemplates() {
  const { theme: { colors } } = useTheme();
  const [templates, setTemplates] = useState<PaperTemplate[]>([]);
  const [banks, setBanks] = useState<TemplateBank[]>([]);
  const [presets, setPresets] = useState<FormatPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<PaperTemplate | null>(null);
  const [selection, setSelection] = useState<TemplateSelection>(blank);
  const [examTitle, setExamTitle] = useState('');
  const [preset, setPreset] = useState<FormatPreset | undefined>();
  const [presetEditor, setPresetEditor] = useState<PresetEdit | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [inventory, setInventory] = useState<ScopeInventory[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listLock = useRef(false);
  const writeLock = useRef(false);

  const load = useCallback(async (offset = 0) => {
    if (listLock.current) return;
    listLock.current = true;
    setLoading(true);
    setError('');
    try {
      const page = await paperTemplateService.list(offset);
      setTemplates(previous => offset ? [...new Map([...previous, ...page].map(row => [row.id, row])).values()] : page);
      setMore(page.length === TEMPLATE_PAGE);
    } catch (failure) { setError(templateError(failure)); }
    finally { listLock.current = false; setLoading(false); }
  }, []);

  const loadOptions = useCallback(async () => {
    try {
      const [catalogue, shared] = await Promise.all([paperTemplateService.catalogue(), paperTemplateService.presets()]);
      setBanks(catalogue);
      setPresets(shared);
    } catch (failure) { setError(templateError(failure)); }
  }, []);

  useEffect(() => { void load(); void loadOptions(); }, [load, loadOptions]);

  const canEdit = editable(current);
  useEffect(() => {
    setInventory([]);
    setInventoryError('');
    if (!open || !canEdit || !selection.banks.length) {
      setInventoryLoading(false);
      return;
    }
    setInventoryLoading(true);
    let stale = false;
    const timer = setTimeout(() => {
      paperTemplateService.inventory(selection).then(result => {
        if (!stale) setInventory(result);
      }).catch(failure => {
        if (!stale) setInventoryError(templateError(failure));
      }).finally(() => {
        if (!stale) setInventoryLoading(false);
      });
    }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [open, canEdit, selection]);

  const classOptions = useMemo(() => [...new Map(banks.map(bank =>
    [bank.class_id, { id: bank.class_id, label: bank.class_name }])).values()], [banks]);
  const subjectOptions = useMemo(() => [...new Map(banks.filter(bank => bank.class_id === selection.classId)
    .map(bank => [bank.subject_id, { id: bank.subject_id, label: bank.subject_name }])).values()], [banks, selection.classId]);
  const classBanks = banks.filter(bank => bank.class_id === selection.classId && bank.subject_id === selection.subjectId);
  const selectedBanks = selection.banks.map(item => ({ ...item, bank: classBanks.find(bank => bank.id === item.bankId) }));
  const firstBank = selectedBanks.find(item => item.bank)?.bank;
  const chapterOptions = classBanks.filter(bank => {
    if (!firstBank || selection.banks.some(item => item.bankId === bank.id)) return true;
    return normalize(bank.board) === normalize(firstBank.board) && bank.language === firstBank.language &&
      !selectedBanks.some(item => normalize(item.bank?.chapter || '') === normalize(bank.chapter));
  }).map(bank => ({ id: bank.id, label: bank.chapter, detail: `${bank.board} · ${languageName(bank.language)} · ${bank.edition}` }));
  const category = (firstBank || classBanks[0])?.format_category;
  const sscReference = (firstBank || classBanks[0])?.ssc_reference;
  const applicablePresets = category ? presets.filter(item => formatMatchesSubject(item.format, category)) : [];
  const format = preset?.format || (current && category && formatMatchesSubject(current.format, category) ? current.format : undefined);
  const selectionValid = selection.banks.length > 0 && selectedBanks.every(item => item.bank);
  const available = (scope: ScopeInventory, section: NonNullable<typeof format>['sections'][number]) => scope.formats
    .filter(row => row.pedagogical_type === section.question_type && row.marks === (section.source_marks_per_question ?? section.marks_per_question)
      && (!section.section_type || section.section_type === row.section_type || row.related_sections?.includes(section.section_type)))
    .reduce((sum, row) => sum + row.available - (format?.include_image_questions ? 0 : row.with_images), 0);

  function openTemplate(template: PaperTemplate | null) {
    setCurrent(template);
    setPreset(undefined);
    setPresetEditor(null);
    setArchiveConfirm(false);
    setExamTitle(template?.exam_title || '');
    setSelection(template ? priorSelection(template) : blank);
    setError('');
    setOpen(true);
  }

  const updateLocal = (saved: PaperTemplate) => {
    setCurrent(saved);
    setPreset(undefined);
    setTemplates(items => [saved, ...items.filter(item => item.id !== saved.id)]);
  };

  async function save(submit: boolean) {
    if (writeLock.current) return;
    writeLock.current = true;
    setBusy(true);
    setError('');
    try {
      const unchanged = current && !preset && current.exam_title === examTitle.trim()
        && JSON.stringify(selection) === JSON.stringify(priorSelection(current));
      const saved = unchanged ? current : await paperTemplateService.save({
        examTitle: examTitle.trim(), selection, ...(preset ? { preset: { id: preset.id, revision: preset.revision } } : {}),
      }, current || undefined);
      updateLocal(saved);
      if (submit) updateLocal(await paperTemplateService.submit(saved));
    } catch (failure) { setError(templateError(failure)); }
    finally { writeLock.current = false; setBusy(false); }
  }

  async function refreshStatus() {
    if (!current || writeLock.current) return;
    writeLock.current = true;
    setBusy(true);
    setError('');
    try { updateLocal(await paperTemplateService.detail(current.id)); }
    catch (failure) { setError(templateError(failure)); }
    finally { writeLock.current = false; setBusy(false); }
  }

  async function archive() {
    if (!preset || writeLock.current) return;
    writeLock.current = true;
    setBusy(true);
    try {
      await paperTemplateService.archivePreset(preset);
      setPresets(items => items.filter(item => item.id !== preset.id));
      setPreset(undefined);
      setArchiveConfirm(false);
    } catch (failure) { setError(templateError(failure)); }
    finally { writeLock.current = false; setBusy(false); }
  }

  const chooseChapters = (ids: string[]) => setSelection(previous => {
    const chosen = ids.reduce<TemplateBank[]>((items, id) => {
      const bank = classBanks.find(item => item.id === id);
      if (bank && !items.some(item => normalize(item.chapter) === normalize(bank.chapter))) items.push(bank);
      return items;
    }, []);
    return { ...previous, banks: chosen.map(bank => previous.banks.find(item => item.bankId === bank.id) || { bankId: bank.id, topicIds: [] }) };
  });

  const chooseTopics = (bank: TemplateBank, previousIds: string[], ids: string[]) => {
    const added = ids.find(id => !previousIds.includes(id));
    const ancestors = added ? hierarchy(bank, added) : [];
    const topics = added ? ids.filter(id => id === added || (!ancestors.includes(id) && !hierarchy(bank, id).includes(added))) : ids;
    setSelection(previous => ({ ...previous, banks: previous.banks.map(item => item.bankId === bank.id ? { ...item, topicIds: topics } : item) }));
  };

  const invalid = !examTitle.trim() || !selectionValid || !format || busy;
  return <View style={[styles.screen, { backgroundColor: colors.background }]}>
    <StaffHeader title="Paper Templates" showBackButton />
    {presetEditor ? <PresetEditor existing={presetEditor.existing} initialCategory={category} inventory={inventory}
      boardPartA={sscReference?.part_a_format}
      boardLanguagePresets={!!sscReference}
      onClose={() => setPresetEditor(null)} onSave={saved => {
      setPresets(items => [...items.filter(item => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
      setPreset(category && formatMatchesSubject(saved.format, category) ? saved : undefined);
      setPresetEditor(null);
    }} /> : open ? <ScrollView contentContainerStyle={templateStyles.content} keyboardShouldPersistTaps="handled">
      <TemplatePanel>
        <View style={templateStyles.row}>
          <Action label="Back to templates" icon="arrow-back" disabled={busy} onPress={() => { setOpen(false); setError(''); }} />
          {current && !canEdit && <Action label="Refresh status" icon="refresh" disabled={busy}
            onPress={() => void refreshStatus()} />}
          {current && canEdit && <TemplateText>{current.status}</TemplateText>}
        </View>
        {current?.return_reason && canEdit && <TemplateText error>{current.return_reason}</TemplateText>}
        {!canEdit && current && <><TemplateSummary template={current} /><TemplateDetails template={current} />
          {!!error && <TemplateText error>{error}</TemplateText>}</>}
        {canEdit && <>
          <TemplateText title>{current ? 'Edit paper template' : 'New paper template'}</TemplateText>
          <Field label="Exam title" value={examTitle} onChangeText={setExamTitle} maxLength={200} editable={!busy} />
          <PickerField label="Class" placeholder="Choose an assigned class" options={classOptions}
            value={selection.classId ? [selection.classId] : []} disabled={busy} onChange={([classId]) => {
              if (classId === selection.classId) return;
              setSelection({ ...blank, classId });
              setPreset(undefined);
              setArchiveConfirm(false);
            }} />
          <PickerField label="Subject" placeholder="Choose an assigned subject" options={subjectOptions}
            value={selection.subjectId ? [selection.subjectId] : []} disabled={busy}
            onChange={([subjectId]) => {
              if (subjectId === selection.subjectId) return;
              setSelection({ classId: selection.classId, subjectId, banks: [] });
              setPreset(undefined);
              setArchiveConfirm(false);
            }} />
          <PickerField label="Chapters" placeholder="Choose chapters" options={chapterOptions} multiple showSelectAll={false}
            value={selection.banks.map(item => item.bankId)} disabled={busy} onChange={chooseChapters} />
          {!classOptions.length && <TemplateText>Available classes need a teaching assignment and a mapped question bank.</TemplateText>}
          {selectedBanks.some(item => !item.bank) && <TemplateText error>A selected bank is unavailable. Choose the class, subject, and chapters again.</TemplateText>}
        </>}
      </TemplatePanel>
      {canEdit && selectedBanks.map(({ bank, bankId, topicIds }) => bank && <TemplatePanel key={bankId}>
        <TemplateText title>{bank.chapter}</TemplateText>
        {bank.topics.length ? <>
          <PickerField label={`${bank.chapter} topics and subtopics`} placeholder="Whole chapter" multiple showSelectAll={false} limit={200}
            disabled={busy} options={bank.topics.map(topic => ({ id: topic.id, label: topic.name,
              detail: bank.topics.find(item => item.id === topic.parent_id)?.name }))}
            value={topicIds} onChange={ids => chooseTopics(bank, topicIds, ids)} />
          <TemplateText>{topicIds.length ? bank.topics.filter(topic => topicIds.includes(topic.id)).map(topic => topic.name).join(' · ') : 'Whole chapter selected'}</TemplateText>
        </> : <TemplateText>Whole chapter selected</TemplateText>}
      </TemplatePanel>)}
      {canEdit && <>
        <TemplatePanel>
          <TemplateText title>Paper format</TemplateText>
          {category && <TemplateText>{formatCategoryLabel(category)}</TemplateText>}
          {sscReference && <>
            <TemplateText>{sscReference.session} · {sscReference.marks} marks for the regular written paper</TemplateText>
            {sscReference.note && <TemplateText>{sscReference.note}</TemplateText>}
            {sscReference.observed_part_a && <TemplateText>March 2026 Part A · {sscReference.observed_part_a}</TemplateText>}
            <Action label="Open SSC board circular" onPress={() => {
              void Linking.openURL(sscReference.source_url).catch(() => setError('Could not open the SSC board circular.'));
            }} />
          </>}
          <PickerField label="Shared preset" placeholder={!category ? 'Choose a subject first' : format && current ? 'Choose a different preset' : 'Select a preset'}
            disabled={busy} options={applicablePresets.map(item => ({ id: item.id, label: item.name, detail: `${paperMarks(item.format)} marks · ${item.format.duration_minutes} min` }))}
            value={preset ? [preset.id] : []} onChange={([id]) => { setPreset(applicablePresets.find(item => item.id === id)); setArchiveConfirm(false); }} />
          <View style={templateStyles.row}>
            <Action label="New preset" icon="add" disabled={busy || !category} onPress={() => setPresetEditor({})} />
            {preset?.can_manage && <>
              <Action label="Edit preset" disabled={busy} onPress={() => setPresetEditor({ existing: preset })} />
              <Action label="Archive preset" disabled={busy} onPress={() => setArchiveConfirm(true)} />
            </>}
          </View>
          {archiveConfirm && <View style={templateStyles.row}>
            <TemplateText>Archive {preset?.name} for this school?</TemplateText>
            <Action label="Confirm archive" disabled={busy} onPress={() => void archive()} />
            <Action label="Cancel archive" disabled={busy} onPress={() => setArchiveConfirm(false)} />
          </View>}
          {format && <TemplateText>{preset?.name || current?.preset_name} · {paperMarks(format)} marks · {format.duration_minutes} min</TemplateText>}
        </TemplatePanel>
        {selection.banks.length > 0 && <TemplatePanel>
          <TemplateText title>Eligible questions</TemplateText>
          {inventoryLoading && <ActivityIndicator color={colors.primary} accessibilityLabel="Checking eligible questions" />}
          {!!inventoryError && <TemplateText error>{inventoryError}</TemplateText>}
          {inventory.map(scope => <View key={scope.key}>
            <TemplateText>{scope.label}</TemplateText>
            {format ? format.sections.map((section, index) => <TemplateText key={index}>
              Section {index + 1} · {scope.formats.find(row => row.section_type && row.section_type === section.section_type)?.section_label ?? formatSectionLabel(section)} · {available(scope, section)} available
            </TemplateText>) : <TemplateText>{scope.formats.reduce((sum, row) => sum + row.available, 0)} available across all formats</TemplateText>}
          </View>)}
        </TemplatePanel>}
        <TemplatePanel>
          {!!error && <TemplateText error>{error}</TemplateText>}
          <TemplateButton label="Submit to admin" loading={busy} disabled={invalid || !!inventoryError} onPress={() => void save(true)} />
          <Action label="Save draft" disabled={invalid} onPress={() => void save(false)} />
        </TemplatePanel>
      </>}
    </ScrollView> : <FlatList
      data={templates} keyExtractor={item => item.id} contentContainerStyle={templateStyles.content}
      refreshing={loading} onRefresh={() => { void load(); void loadOptions(); }}
      ListHeaderComponent={<TemplatePanel>
        <View style={templateStyles.row}>
          <TemplateText title>My templates</TemplateText>
          <Action label="Refresh templates" icon="refresh" disabled={loading} onPress={() => { void load(); void loadOptions(); }} />
        </View>
        <TemplateButton label="New template" onPress={() => openTemplate(null)} />
        {!!error && <TemplateText error>{error}</TemplateText>}
      </TemplatePanel>}
      ListEmptyComponent={!loading && !error ? <TemplateText>No paper templates yet.</TemplateText> : null}
      renderItem={({ item }) => <TemplatePanel>
        <TemplateSummary template={item} />
        <Action label={`Open ${item.exam_title}`} onPress={() => openTemplate(item)} />
      </TemplatePanel>}
      ListFooterComponent={more ? <Action label="Load more" disabled={loading} onPress={() => void load(templates.length)} /> : null}
    />}
  </View>;
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
