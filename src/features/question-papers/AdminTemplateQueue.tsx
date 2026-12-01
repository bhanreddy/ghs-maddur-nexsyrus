import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import type { GeneratedPaperRecord } from '../../services/paperforgeService';
import { paperTemplateService, TEMPLATE_PAGE } from '../../services/paperTemplateService';
import type { FormatPreset, PaperTemplate } from '../../services/paperTemplateService';
import { Action, Field, PickerField } from './controls';
import {
  formatCategoryLabel, paperMarks, PresetEditor, TemplateButton, TemplateDetails, templateError, TemplatePanel, templateStyles, TemplateSummary, TemplateText,
} from './templateControls';

type Conflict = { groupId: string; reason: string; codes: string[] };
type GenerationError = { code?: string; errors?: { selection_conflicts?: string[] } };
type Filter = 'all' | 'Submitted' | 'Returned' | 'Generated';

const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All submissions' }, { id: 'Submitted', label: 'Awaiting generation' },
  { id: 'Returned', label: 'Returned' }, { id: 'Generated', label: 'Generated' },
];
const requestKey = () => `template-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function AdminTemplateQueue({ onPaper, onOpenPaper }: {
  onPaper: (paper: GeneratedPaperRecord) => void;
  onOpenPaper: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [rows, setRows] = useState<PaperTemplate[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const latestRequest = useRef(0);
  const [active, setActive] = useState<PaperTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState('');
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, string>>({});
  const key = useRef(requestKey());
  const [manage, setManage] = useState(false);
  const [presets, setPresets] = useState<FormatPreset[]>([]);
  const [presetEditor, setPresetEditor] = useState<{ existing?: FormatPreset } | null>(null);
  const [archive, setArchive] = useState<FormatPreset | null>(null);

  const load = useCallback(async (offset = 0) => {
    const request = ++latestRequest.current;
    setLoading(true);
    setError('');
    try {
      const page = await paperTemplateService.list(offset, filter === 'all' ? undefined : filter);
      if (request !== latestRequest.current) return;
      setMore(page.length === TEMPLATE_PAGE);
      setRows(old => offset ? [...new Map([...old, ...page].map(row => [row.id, row])).values()] : page);
    } catch (failure) { if (request === latestRequest.current) setError(templateError(failure)); }
    finally { if (request === latestRequest.current) setLoading(false); }
  }, [filter]);
  useEffect(() => { void load(); }, [load]);

  const act = async (job: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await job(); }
    catch (failure) { setError(templateError(failure)); }
    finally { lock.current = false; setBusy(false); }
  };

  function open(id: string) {
    void act(async () => {
      const row = await paperTemplateService.detail(id);
      key.current = requestKey();
      setReturning(false);
      setReason('');
      setConflicts([]);
      setResolutions({});
      setActive(row);
    });
  }
  function generate(template: PaperTemplate) {
    void act(async () => {
      const decisions = Object.entries(resolutions).filter(([, reason]) => reason.trim().length >= 10)
        .map(([groupId, reason]) => ({ groupId, reason: reason.trim() }));
      try { onPaper(await paperTemplateService.generate(template, key.current, decisions)); }
      catch (failure) {
        const validation = failure as GenerationError;
        if (validation?.code === 'SELECTION_REVIEW_REQUIRED') {
          const encoded = validation.errors?.selection_conflicts?.[0];
          if (encoded) {
            setConflicts(JSON.parse(encoded));
          }
        }
        throw failure;
      }
    });
  }

  if (presetEditor) return <PresetEditor existing={presetEditor.existing} onClose={() => setPresetEditor(null)} onSave={saved => {
    setPresets(items => [...items.filter(item => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
    setPresetEditor(null);
  }} />;

  if (manage) return <FlatList data={presets} keyExtractor={item => item.id} contentContainerStyle={templateStyles.content}
    ListHeaderComponent={<TemplatePanel>
      <Action label="Back to submissions" icon="arrow-back" disabled={busy} onPress={() => { setManage(false); setError(''); }} />
      <TemplateText title>Shared format presets</TemplateText>
      <Action label="New preset" icon="add" disabled={busy} onPress={() => setPresetEditor({})} />
      {!!error && <TemplateText error>{error}</TemplateText>}
    </TemplatePanel>}
    ListEmptyComponent={<TemplateText>No shared format presets yet.</TemplateText>}
    renderItem={({ item }) => <TemplatePanel>
      <TemplateText title>{item.name}</TemplateText>
      <TemplateText>{formatCategoryLabel(item.format.category)} · {paperMarks(item.format)} marks · {item.format.duration_minutes} min</TemplateText>
      <View style={templateStyles.row}>
        <Action label={`Edit ${item.name}`} disabled={busy} onPress={() => setPresetEditor({ existing: item })} />
        <Action label={`Archive ${item.name}`} disabled={busy} onPress={() => setArchive(item)} />
      </View>
      {archive?.id === item.id && <View style={templateStyles.row}>
        <TemplateText>Archive {item.name} for this school?</TemplateText>
        <Action label="Confirm archive" disabled={busy} onPress={() => void act(async () => {
          await paperTemplateService.archivePreset(item);
          setPresets(items => items.filter(preset => preset.id !== item.id));
          setArchive(null);
        })} />
        <Action label="Cancel archive" disabled={busy} onPress={() => setArchive(null)} />
      </View>}
    </TemplatePanel>} />;

  if (active) return <ScrollView contentContainerStyle={templateStyles.content} keyboardShouldPersistTaps="handled">
    <TemplatePanel>
      <View style={templateStyles.row}>
        <Action label="Back to submissions" icon="arrow-back" disabled={busy} onPress={() => { setActive(null); void load(); }} />
        <Action label="Refresh submission" icon="refresh" disabled={busy} onPress={() => open(active.id)} />
      </View>
      <TemplateSummary template={active} />
      <TemplateDetails template={active} />
    </TemplatePanel>
    {!!active.versions?.length && <TemplatePanel>
      <TemplateText title>Saved versions</TemplateText>
      <View style={templateStyles.row}>{active.versions.map(version =>
        <Action key={version.id} label={`Open version ${version.template_version}`} disabled={busy} onPress={() => onOpenPaper(version.id)} />
      )}</View>
    </TemplatePanel>}
    <TemplatePanel>
      {!!error && <TemplateText error>{error}</TemplateText>}
      {conflicts.map(conflict => <View key={conflict.groupId}>
        <TemplateText>{conflict.reason} · {conflict.codes.join(', ')}</TemplateText>
        <Field label={`Reason for ${conflict.codes.join(', ')}`} value={resolutions[conflict.groupId] || ''} editable={!busy}
          multiline maxLength={2000} onChangeText={value => setResolutions(items => ({ ...items, [conflict.groupId]: value }))} />
      </View>)}
      {returning ? <>
        <Field label="Reason for returning" value={reason} onChangeText={setReason} multiline maxLength={1000} editable={!busy} />
        <TemplateButton label="Return to staff" loading={busy} disabled={!reason.trim()} onPress={() => void act(async () => {
          const returned = await paperTemplateService.returnTemplate(active, reason.trim());
          setActive({ ...returned, author_name: active.author_name });
          setReturning(false);
          setConflicts([]);
        })} />
        <Action label="Cancel return" disabled={busy} onPress={() => setReturning(false)} />
      </> : active.status !== 'Returned' && <>
        <TemplateButton label={active.status === 'Generated' ? 'Generate another version' : 'Generate paper'} loading={busy}
          disabled={conflicts.some(conflict => (resolutions[conflict.groupId] || '').trim().length < 10)} onPress={() => generate(active)} />
        {active.status === 'Submitted' && <Action label="Return for changes" disabled={busy} onPress={() => setReturning(true)} />}
      </>}
    </TemplatePanel>
  </ScrollView>;

  return <FlatList data={rows} keyExtractor={row => row.id} contentContainerStyle={templateStyles.content}
    refreshing={loading} onRefresh={() => void load()}
    ListHeaderComponent={<TemplatePanel>
      <View style={templateStyles.row}>
        <TemplateText title>Submitted templates</TemplateText>
        <Action label="Refresh submissions" icon="refresh" disabled={loading || busy} onPress={() => void load()} />
      </View>
      <PickerField label="Status" value={[filter]} placeholder="Filter submissions" options={filters}
        disabled={busy} onChange={([value]) => {
          if (value !== filter) { setRows([]); setMore(false); setLoading(true); setFilter(value as Filter); }
        }} />
      <Action label="Manage shared presets" disabled={busy} onPress={() => void act(async () => {
        setPresets(await paperTemplateService.presets());
        setManage(true);
      })} />
      {!!error && <TemplateText error>{error}</TemplateText>}
    </TemplatePanel>}
    ListEmptyComponent={!loading && !error ? <TemplateText>No submissions match this status.</TemplateText> : null}
    renderItem={({ item }) => <TemplatePanel>
      <TemplateSummary template={item} />
      {item.author_name && <TemplateText>{item.author_name}</TemplateText>}
      <Action label={`Review ${item.exam_title}`} disabled={busy} onPress={() => open(item.id)} />
    </TemplatePanel>}
    ListFooterComponent={more ? <Action label="Load more" disabled={loading || busy} onPress={() => void load(rows.length)} /> : null}
  />;
}
