import { isLocal, regionalText, isNamma } from '../../src/config/language';
import { useTranslation } from 'react-i18next';
import { translate } from '../../src/features/intelligence-compiler/copy';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../src/hooks/useAuth';
import { useTheme } from '../../src/hooks/useTheme';
import ClayIconButton from '../../src/components/ClayIconButton';
import { APIError } from '../../src/services/apiClient';
import { AnswerCard } from '../../src/features/intelligence-compiler/AnswerCard';
import { compilerClient, type Conversation, type Locale, type Reply } from '../../src/features/intelligence-compiler/client';
import { detailedSpokenText, spokenSummary } from '../../src/features/intelligence-compiler/spokenAnswers';
import { catalogSpeechHints, reviewChoices } from '../../src/features/intelligence-compiler/recognition';
import NetInfo from '@react-native-community/netinfo';
import { startWhisperRecognition, useAndroidWhisper } from '../../src/features/intelligence-compiler/androidWhisper';
import { androidTeluguVoiceAvailable, startTeluguVoice } from '../../src/features/intelligence-compiler/androidTeluguVoice';
import { audioSession, recognition, synthesis } from '../../src/features/intelligence-compiler/voice';
import { copilotAccent, VoiceBubble, type VoicePhase } from '../../src/features/intelligence-compiler/VoiceBubble';

const locales: { value: Locale; label: string }[] = [
  { value: 'en-IN', label: 'English' }, { value: 'te-IN', label: 'తెలుగు' }, { value: 'hi-IN', label: 'हिन्दी' },
];
const turnLimit = 8;
type Client = Awaited<ReturnType<typeof compilerClient>>;
type Turn = { question: string; reply: Reply };
const keyOf = (turn: Turn) => turn.reply.message_id;
const operationLabel = {
  'notices.status': 'Notice status',
  'certificates.issued': 'Issued certificates',
  'diary.coverage': 'Diary coverage',
  'calendar.upcoming': 'Upcoming events',
  'exams.missing_marks': 'Missing marks',
  'academics.syllabus_coverage': 'Syllabus coverage',
  'academics.assignment_completion': 'Assignment completion',
  'students.intervention_status': 'Student intervention status',
  'admissions.document_review': 'Applications awaiting document review',
  'fees.class_defaulters': 'Outstanding school fees by class',
  'admissions.enquiries_summary': 'Admission enquiries',
  'staff.pending_leave': 'Pending staff leave',
  'complaints.pending_summary': 'Pending complaints and tickets',
  'administration.attention_items': 'Items needing attention',
  'admissions.enrollment_comparison': 'Confirmed enrollment comparison',
  'library.overdue_loans': 'Overdue library loans',
  'attendance.repeated_absences': 'Repeated student absences',
  'attendance.daily_trend': 'Daily attendance',
  'fees.payment_methods': 'Fee payment methods',
  'attendance.class_breakdown': 'Class attendance breakdown',
  'attendance.period_trend': 'Attendance trend',
  'fees.period_trend': 'Fee collection trend',
  'attendance.student_summary': 'Student attendance',
  'academics.teacher_workload': 'Scheduled teacher workload',
  'admissions.application_growth': 'Admission application growth',
  'exams.compare_sections': 'Published exam section comparison',
  'exams.section_performance': 'Published exam performance',
  'attendance.warning_summary': 'Attendance warnings',
  'academics.uncovered_periods': 'Periods needing cover',
  'academics.plans_behind': 'Teaching plans behind schedule',
  'academics.progress': 'Academic progress',
  'notifications.unread': 'Unread notifications',
  'students.profile': 'Student record',
  'academics.timetable': 'Class timetable',
  'school.overview': 'School overview',
  'transport.summary': 'Transport summary',
  'admissions.submitted_summary': 'Submitted admission applications',
  'staff.attendance_summary': 'Staff attendance summary',
  'exams.publication_summary': 'Published exam results',
  'administration.pending_approvals': 'Pending approvals',
  'documents.search_events': 'Event document search',
  'fees.overdue_school_fees': 'Overdue school fees',
  'attendance.absent_with_overdue_school_fees': 'Absences with overdue school fees',
  'fees.collection_summary': 'Fee collection summary',
  'attendance.count_absent': 'Absence count', 'attendance.summary': 'Attendance summary',
  'attendance.list_absent': 'Absence list', 'attendance.compare_classes': 'Attendance comparison',
  'attendance.unmarked_classes': 'Unmarked class registers',
  'staff.on_leave': 'Staff on approved leave',
  'admissions.stage_summary': 'Admission applications by stage',
  'transport.route_capacity': 'Transport route capacity',
  'administration.approvals_breakdown': 'Pending approvals breakdown',
  'students.parent_meeting_brief': 'Parent meeting brief',
  'accounts.approved_expenses': 'Approved expenses by category',
  'school.management_report': 'Monthly management report',
  'school.morning_briefing': 'School morning briefing',
  'exams.schedule': 'Published exam schedule',
  'transport.morning_trip_exceptions': 'Morning bus departure exceptions',
};

export default function CopilotRoute() {
  const { session, role, portalContexts } = useAuth();
  const user = session?.supabaseSession.user.id;
  if (!user || (role !== 'admin' && role !== 'principal')) return null;
  return <CopilotScreen key={`${user}/${portalContexts?.activeContextId ?? ''}`} userId={user} />;
}

function CopilotScreen({ userId }: { userId: string }) {
  const { theme, isDark } = useTheme();
  const { colors, spacing, shape, typography } = theme;
  const router = useRouter();
  const instance = useId();
  const audio = useMemo(() => audioSession(`sic-${instance}`), [instance]);
  const cancelRecognition = useRef<(() => void | Promise<void>) | null>(null);
  const speakingRef = useRef(false);
  const audioStop = useRef<Promise<void> | null>(null);
  const audioRevision = useRef(0);
  const run = useRef(0);
  const running = useRef(false);
  const listRef = useRef<FlatList<Turn>>(null);
  const [client, setClient] = useState<Client>();
  const [caps, setCaps] = useState<Awaited<ReturnType<Client['capabilities']>>>();
  const [loaded, setLoaded] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [history, setHistory] = useState<Conversation[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [reportStatus, setReportStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reportSearch, setReportSearch] = useState('');
  const [id, setId] = useState<string>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [choices, setChoices] = useState<string[]>([]);
  const [voicePhase, setVoicePhase] = useState<VoicePhase | null>(null);
  const [partial, setPartial] = useState('');
  const replaceDraft = useCallback((value: string) => {
    setChoices([]);
    setDraft(value);
    setVoicePhase(null);
  }, []);
  const [preferred, setPreferred] = useState<Locale>();
  const [busy, setBusy] = useState(false);
  const recording = voicePhase !== null && voicePhase !== 'review';
  const transcribing = voicePhase === 'transcribing';
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [preferDeviceMic, setPreferDeviceMic] = useState(false);
  const [teluguVoice, setTeluguVoice] = useState<'default' | 'online' | 'device'>('default');
  const finishRecording = useRef<null | (() => void)>(null);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [checkedLocale, setCheckedLocale] = useState<Locale>();
  const [canRecord, setCanRecord] = useState(false);
  const [preparingVoice, setPreparingVoice] = useState(false);
  const [error, setError] = useState('');
  const [ratedMessage, setRatedMessage] = useState<string>();
  const [ratingBusy, setRatingBusy] = useState(false);
  const last = turns.at(-1)?.reply;
  const { i18n } = useTranslation();
  // The query API and online recording endpoint do not accept Kannada.
  // Keep the controls local and send only supported question locales.
  const inputLocale = preferred ?? (isNamma ? 'en-IN' : last?.locale ?? 'en-IN');
  const t = (text: string) => isNamma && isLocal(i18n.language) ? regionalText(text) : translate(text, inputLocale);

  const stopHardware = useCallback(async () => {
    audioRevision.current++;
    const cancelled = cancelRecognition.current?.();
    cancelRecognition.current = null;
    finishRecording.current = null;
    setVoicePhase(phase => phase === 'review' ? phase : null);
    setPartial('');
    if (cancelled || speakingRef.current) {
      const pending = Promise.all([audioStop.current, cancelled, speakingRef.current ? synthesis.stop() : undefined])
        .then(() => undefined).catch(() => undefined);
      speakingRef.current = false;
      audioStop.current = pending;
      void pending.then(() => { if (audioStop.current === pending) audioStop.current = null; });
    }
    setSpeaking(false);
    setPreparingVoice(false);
    await audioStop.current;
  }, []);

  const stopAudio = useCallback(async () => {
    const stopping = stopHardware();
    const token = audioRevision.current;
    await stopping;
    if (token === audioRevision.current && audio.owns()) audio.release();
    return token;
  }, [audio, stopHardware]);

  async function claimAudio() {
    const token = await stopAudio();
    if (token !== audioRevision.current) return;
    const owns = await audio.acquire(stopHardware);
    if (!owns?.()) return;
    if (token === audioRevision.current) return token;
    audio.release();
  }

  useFocusEffect(useCallback(() => {
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') stopAudio(); });
    return () => { subscription.remove(); stopAudio(); };
  }, [stopAudio]));

  const invalidateRequests = useCallback(() => { run.current++; running.current = false; }, []);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setCaps(undefined);
    void compilerClient(userId).then(async api => {
      const supported = await api.capabilities();
      if (!active) return;
      setClient(api);
      setCaps(supported);
      if (supported.intents.length) {
        const items = await api.list();
        if (active) setHistory(items);
      }
    }).catch(e => {
      if (active) setError(e instanceof APIError && [403, 404].includes(e.statusCode ?? 0)
        ? 'Copilot is unavailable for this account.' : 'Could not connect to Copilot. Try again.');
    }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; invalidateRequests(); };
  }, [invalidateRequests, loadAttempt, userId]);

  useEffect(() => {
    let active = true;
    setCanRecord(false);
    void recognition.available(inputLocale).then(result => { if (active) { setCanRecord(result); setCheckedLocale(inputLocale); } });
    return () => { active = false; };
  }, [inputLocale]);

  useEffect(() => {
    if (!showReports || !client) return;
    let active = true;
    void client.capabilities().then(supported => {
      if (active) {
        setCaps(supported);
        setReportStatus('ready');
      }
    }).catch(() => {
      if (active) setReportStatus('error');
    });
    return () => { active = false; };
  }, [showReports, client]);

  const languageExamples = caps?.languages.find(item => item.locale === inputLocale);
  const examples = languageExamples?.examples ?? [];
  const followups = languageExamples?.attendance_followups ?? [];
  const search = reportSearch.trim().toLowerCase();
  const reports = examples.flatMap((question, index) => {
    const intent = caps?.intents[index];
    const detail = caps?.reports?.find(report => report.intent === intent);
    return [question, ...(detail?.examples?.[inputLocale] ?? [])].map(question => ({ question, title: intent ? t(operationLabel[intent]) : question, detail }));
  }).filter(report => [report.title, report.question, report.detail?.includes, ...(report.detail?.tables ?? [])]
    .some(value => value?.toLowerCase().includes(search)));
  const [showAllExamples, setShowAllExamples] = useState(false);
  const enabled = loaded && !!client && !!caps?.intents.length;
  const voiceModel = useAndroidWhisper(caps?.android_whisper === true);
  const modelStatus = voiceModel.status;
  const whisperReady = modelStatus.state === 'ready';
  const canUseOnlineTelugu = !isNamma && !!caps?.telugu_voice && androidTeluguVoiceAvailable && inputLocale === 'te-IN';
  const onlineTeluguSelected = canUseOnlineTelugu && teluguVoice === 'online';
  const deviceTeluguSelected = canUseOnlineTelugu && teluguVoice === 'device';
  const whisperSelected = whisperReady && !preferDeviceMic && !onlineTeluguSelected && !deviceTeluguSelected;
  const microphoneAvailable = (checkedLocale === inputLocale && canRecord) || whisperSelected || onlineTeluguSelected;

  function enableOnlineTelugu() {
    const revision = audioRevision.current;
    Alert.alert(t('Online Telugu microphone'), t('Sarvam processes your recording online. You can switch to the device microphone anytime.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Enable online Telugu'), onPress: () => {
        if (audioRevision.current !== revision) return;
        setTeluguVoice('online');
        setError('');
      } },
    ]);
  }

  async function downloadVoiceModel() {
    const startDownload = () => { void voiceModel.download()?.catch(() => setError('Offline dictation download failed.')); };
    const network = await NetInfo.fetch().catch(() => null);
    if (network?.type === 'wifi' || network?.type === 'ethernet') startDownload();
    else Alert.alert(t('Download offline dictation'), t('This download uses about 60 MB. Continue on this connection?'), [
      { text: t('Cancel'), style: 'cancel' }, { text: t('Download'), onPress: startDownload },
    ]);
  }

  function stopMicrophone() {
    if (voicePhase !== 'listening') return;
    if (!finishRecording.current) {
      void stopAudio();
      if (partial) {
        setDraft(partial);
        setChoices([partial]);
        setVoicePhase('review');
      }
      return;
    }
    setVoicePhase('transcribing');
    finishRecording.current();
  }

  const onSuggestion = replaceDraft;

  function chooseConversation(next?: string) {
    stopAudio();
    Keyboard.dismiss();
    setId(next);
    setTurns([]);
    replaceDraft('');
    setError('');
    setShowHistory(false);
    setShowReports(false);
    setShowVoiceSettings(false);
  }

  async function rateAnswer(rating: 'helpful' | 'unhelpful') {
    if (!client || !id || last?.status !== 'answer' || ratingBusy) return;
    setRatingBusy(true);
    setError('');
    try {
      await client.feedback(id, last.message_id, rating);
      setRatedMessage(last.message_id);
    } catch {
      setError('Feedback could not be saved. Try again.');
    } finally {
      setRatingBusy(false);
    }
  }

  async function submit() {
    const text = draft.trim();
    if (!text || !client || !enabled || running.current || recording || choices.length || text.length > 300) return;
    stopAudio();
    Keyboard.dismiss();
    setVoicePhase(null);
    const token = ++run.current;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      let conversationId = id;
      if (!conversationId) {
        const created = await client.create();
        if (token !== run.current) return;
        setHistory(items => [created, ...items]);
        setId(created.id);
        conversationId = created.id;
      }
      const reply = await client.ask(text, conversationId, isNamma ? inputLocale : preferred);
      if (token !== run.current) return;
      setTurns(items => [...items, { question: text, reply }].slice(-turnLimit));
      const needsEdit = reply.status === 'clarification' && !['date_required', 'amount_required', 'section_required'].includes(reply.code);
      replaceDraft(needsEdit ? text : '');
      if (reply.status === 'answer') {
        setHistory(items => items.map(item => item.id === conversationId
          ? { ...item, last_intent: reply.intent, updated_at: reply.source.retrieved_at } : item));
      }
    } catch (e) {
      if (token !== run.current) return;
      if (e instanceof APIError && e.code === 'CONVERSATION_NOT_FOUND') {
        setHistory(items => items.filter(item => item.id !== id));
        setId(undefined);
        setTurns([]);
        setError('This conversation expired. Ask the full question to start a new one.');
      } else {
        setError(e instanceof APIError ? e.message : 'Could not read the answer. Try again.');
      }
    } finally {
      if (token === run.current) {
        running.current = false;
        setBusy(false);
      }
    }
  }

  async function closeConversation() {
    if (!client || !id || running.current) return;
    const token = ++run.current;
    running.current = true;
    setBusy(true);
    try {
      await client.remove(id);
      if (token !== run.current) return;
      setHistory(items => items.filter(item => item.id !== id));
      chooseConversation();
    } catch (e) {
      if (token === run.current) setError(e instanceof APIError ? e.message : 'Could not close the conversation.');
    } finally {
      if (token === run.current) { running.current = false; setBusy(false); }
    }
  }

  async function startRecognition() {
    if (!microphoneAvailable || running.current || recording) return;
    Keyboard.dismiss();
    const token = await claimAudio();
    if (token === undefined) return;
    try {
      let completed = false;
      let transcript = '';
      let alternatives: string[] = [];
      setVoicePhase('starting');
      setError('');
      const listening = () => {
        if (token === audioRevision.current && !completed) setVoicePhase(phase => phase === 'starting' ? 'listening' : phase);
      };
      const update: Parameters<typeof recognition.start>[1] = (text, evidence) => {
        if (token !== audioRevision.current || completed) return;
        listening();
        transcript = text.trim();
        setPartial(transcript);
        alternatives = reviewChoices(transcript, evidence);
      };
      const complete = (failed: boolean, voiceError?: string) => {
        if (token !== audioRevision.current || completed) return;
        completed = true;
        cancelRecognition.current = null;
        finishRecording.current = null;
        setPartial('');
        setVoicePhase(transcript ? 'review' : null);
        audio.release();
        if (transcript) {
          setDraft(transcript);
          setChoices((failed || onlineTeluguSelected) && !alternatives.length ? [transcript] : alternatives);
        }
        if (failed || !transcript) {
          setError(voiceError ?? (whisperSelected ? 'Offline dictation could not transcribe this recording.' : 'Microphone unavailable. You can type your question.'));
        }
      };
      if (onlineTeluguSelected && client) {
        const network = await NetInfo.fetch().catch(() => null);
        if (token !== audioRevision.current) return;
        if (network?.isConnected === false || network?.isInternetReachable === false) {
          complete(true, 'Online Telugu needs an internet connection.');
          return;
        }
        const session = startTeluguVoice(client.transcribeTelugu, () => {
          if (token === audioRevision.current) setVoicePhase('transcribing');
        }, result => {
          if (token !== audioRevision.current) return;
          if ('transcript' in result) {
            update(result.transcript);
            complete(false);
          } else {
            complete(true, result.error instanceof APIError && result.error.code === 'VOICE_BUDGET_EXHAUSTED'
              ? 'The monthly online voice limit has been reached.' : 'Online Telugu could not transcribe this recording.');
          }
        }, listening);
        cancelRecognition.current = session.cancel;
        finishRecording.current = session.finish;
      } else if (whisperSelected) {
        const session = startWhisperRecognition(inputLocale, update, complete, listening);
        if (!completed) {
          cancelRecognition.current = session.cancel;
          finishRecording.current = session.finish;
        }
      } else {
        const cancel = recognition.start(inputLocale, update, complete, catalogSpeechHints(examples), listening);
        if (!completed) {
          cancelRecognition.current = cancel;
          finishRecording.current = cancel.finish ?? null;
        }
      }
    } catch {
      if (token !== audioRevision.current) return;
      setVoicePhase(null);
      setPartial('');
      audio.release();
      setError(onlineTeluguSelected ? 'Online Telugu could not transcribe this recording.' : 'Microphone unavailable. You can type your question.');
    }
  }

  async function speakText(text: string) {
    if (!last || muted || speaking || running.current) return;
    const token = await claimAudio();
    if (token === undefined) return;
    speakingRef.current = true;
    setSpeaking(true);
    setPreparingVoice(true);
    setError('');
    const finish = (failed: boolean) => {
      if (token !== audioRevision.current) return;
      speakingRef.current = false;
      setSpeaking(false);
      setPreparingVoice(false);
      audio.release();
      if (failed) setError('This answer’s voice is unavailable. The text is still shown.');
    };
    try {
      const available = await synthesis.available(last.locale);
      if (token !== audioRevision.current || !audio.owns()) return;
      setPreparingVoice(false);
      if (!available) return finish(true);
      synthesis.speak(text, last.locale, finish);
    } catch {
      finish(true);
    }
  }

  function speakLast() {
    if (last) speakText(spokenSummary(last));
  }

  const details = useMemo(() => detailedSpokenText(last), [last]);

  const renderTurn = useCallback(({ item }: { item: Turn }) => (
    <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
      <Text style={{ color: colors.textStrong, fontWeight: '600', fontSize: typography.fontSizeMD }}>{item.question}</Text>
      <AnswerCard reply={item.reply} onSuggestion={onSuggestion} />
    </View>
  ), [colors.textStrong, spacing, typography.fontSizeMD, onSuggestion]);

  const sendDisabled = busy || recording || !!choices.length || !draft.trim() || draft.length > 300;
  const voiceLabel = voicePhase === 'starting' ? t('Starting microphone…') : voicePhase === 'listening' ? t('Listening…')
    : voicePhase === 'transcribing' ? t('Transcribing…') : t('Review your transcript');
  const cancelVoiceLabel = transcribing ? t('Cancel transcription') : t('Cancel recording');
  const note = { color: colors.textSecondary, fontSize: typography.fontSizeSM };
  const chip = (pressed: boolean, selected = false) => ({
    ...styles.chip, backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border,
    borderRadius: shape.borderRadiusFull, paddingHorizontal: spacing.md, opacity: pressed ? 0.7 : 1,
  });
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={[styles.frame, { paddingHorizontal: spacing.lg }]}>
          <View style={[styles.header, { gap: spacing.md }]}>
            <ClayIconButton size={44} accessibilityLabel={t("Back")} accent={colors.primary} isDark={isDark}
              onPress={() => router.canGoBack() ? router.back() : router.replace('/admin/dashboard')}>
              <Ionicons name="arrow-back" size={22} color={colors.textStrong} />
            </ClayIconButton>
            <View style={styles.flex}>
              <Text accessibilityRole="header" style={{ color: colors.textStrong, fontSize: typography.fontSizeXXL, fontWeight: '700' }}>SchoolIMS Copilot</Text>
            </View>
          </View>
          <View style={[styles.reportNavigation, { gap: spacing.sm }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Reports")} accessibilityState={{ expanded: showReports, disabled: busy || !enabled }}
              disabled={busy || !enabled} onPress={() => { stopAudio(); setShowHistory(false); setShowVoiceSettings(false); setReportStatus('loading'); setShowReports(value => !value); }}
              style={({ pressed }) => chip(pressed, showReports)}>
              <Text style={note}>{t("Reports")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHistory, disabled: busy }}
              disabled={busy} onPress={() => { stopAudio(); setShowVoiceSettings(false); setShowReports(false); setShowHistory(value => !value); }} style={({ pressed }) => chip(pressed)}>
              <Text style={note}>{t("History")}</Text>
            </Pressable>
            {enabled && <Pressable accessibilityRole="button" accessibilityLabel={t('Voice settings')}
              accessibilityState={{ expanded: showVoiceSettings }} style={({ pressed }) => chip(pressed, showVoiceSettings)}
              onPress={() => { Keyboard.dismiss(); stopAudio(); setShowReports(false); setShowHistory(false); setShowVoiceSettings(value => !value); }}>
              <Ionicons name="options-outline" size={20} color={colors.textStrong} />
            </Pressable>}
          </View>

          {showReports ? (
            <FlatList data={reportStatus === 'ready' ? reports : []} keyExtractor={item => item.question} style={styles.flex} keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <TextInput value={reportSearch} onChangeText={setReportSearch} maxLength={80}
                  accessibilityLabel={t("Find a report")} placeholder={t("Find a report")}
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, { borderColor: colors.border, borderRadius: shape.borderRadiusLG,
                    color: colors.textPrimary, padding: spacing.md, marginBottom: spacing.sm }]} />
              }
              ListEmptyComponent={<Text accessibilityLiveRegion="polite" style={note}>{reportStatus === 'loading' ? t("Checking report access…")
                : reportStatus === 'error' ? t("Could not refresh report access. Reopen Reports to retry.")
                  : t("No reports match your search.")}</Text>}
              renderItem={({ item }) => (
                <Pressable accessibilityRole="button" accessibilityLabel={item.title}
                  onPress={() => { replaceDraft(item.question); setShowReports(false); }}
                  style={({ pressed }) => [chip(pressed), { alignItems: 'flex-start', marginBottom: spacing.sm, paddingVertical: spacing.sm }]}>
                  <Text style={{ color: colors.textStrong, fontWeight: '600' }}>{item.title}</Text>
                  <Text style={note}>{item.question}</Text>
                  {item.detail && <Text style={note}>{item.detail.includes}</Text>}
                  {item.detail?.periods && <Text style={note}>{item.detail.periods} · ≤{item.detail.max_results}</Text>}
                  {item.detail?.tables && <Text style={note}>{item.detail.tables.join(', ')}</Text>}
                </Pressable>
              )} />
          ) : showHistory ? (
            <FlatList data={history} keyExtractor={item => item.id} style={styles.flex}
              ListHeaderComponent={<Pressable accessibilityRole="button" style={({ pressed }) => chip(pressed)} onPress={() => chooseConversation()}>
                <Text style={note}>{t("New conversation")}</Text></Pressable>}
              ListEmptyComponent={<Text style={[note, { marginTop: spacing.lg }]}>{t("No active conversations.")}</Text>}
              renderItem={({ item }) => (
                <Pressable accessibilityRole="button" onPress={() => chooseConversation(item.id)}
                  style={({ pressed }) => [chip(pressed, id === item.id), { marginTop: spacing.sm }]}>
                  <Text style={note}>{item.last_intent ? t(operationLabel[item.last_intent]) : t("New conversation")} · {item.updated_at.slice(0, 10)}</Text>
                </Pressable>
              )} />
          ) : showVoiceSettings ? (
            <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.md }}>
              <View style={[styles.controls, { gap: spacing.xs }]}>
                {locales.filter(locale => !isNamma || locale.value !== 'te-IN').map(locale => (
                  <Pressable key={locale.value} accessibilityRole="button" accessibilityLabel={locale.label} accessibilityState={{ selected: inputLocale === locale.value }}
                    style={({ pressed }) => chip(pressed, inputLocale === locale.value)}
                    onPress={() => { stopAudio(); setPreferred(locale.value); }}>
                    <Text style={note}>{locale.label}</Text>
                  </Pressable>
                ))}
                {id && <Pressable accessibilityRole="button" disabled={busy} onPress={closeConversation}
                  style={({ pressed }) => chip(pressed)}><Text style={note}>{t("Close")}</Text></Pressable>}
              </View>
              {canUseOnlineTelugu && (
                <View style={[styles.controls, { gap: spacing.xs }]}>
                  {onlineTeluguSelected && <Text style={note}>{t('Online Telugu microphone')}</Text>}
                  <Pressable accessibilityRole="button" accessibilityLabel={t(onlineTeluguSelected ? 'Use device microphone' : 'Enable online Telugu')}
                    disabled={recording || busy} style={({ pressed }) => chip(pressed)}
                    onPress={onlineTeluguSelected ? () => { setTeluguVoice('device'); setError(''); } : enableOnlineTelugu}>
                    <Text style={note}>{t(onlineTeluguSelected ? 'Use device microphone' : 'Enable online Telugu')}</Text>
                  </Pressable>
                </View>
              )}
              {modelStatus.state !== 'unavailable' && !onlineTeluguSelected && (
                <View style={[styles.controls, { gap: spacing.xs }]}>
                  {modelStatus.state === 'downloading' ? <>
                    <Text accessibilityLiveRegion="polite" style={note}>{t('Downloading offline dictation…')} {Math.floor(100 * (modelStatus.downloaded ?? 0) / (modelStatus.bytes || 1))}%</Text>
                    <Pressable accessibilityRole="button" onPress={() => void voiceModel.cancelDownload()}
                      style={({ pressed }) => chip(pressed)}><Text style={note}>{t('Cancel')}</Text></Pressable>
                  </> : whisperReady ? <>
                    <Text style={note}>{t(whisperSelected ? 'Offline dictation ready' : 'Using device microphone')}</Text>
                    {(canRecord || preferDeviceMic || deviceTeluguSelected) && <Pressable accessibilityRole="button" disabled={recording || busy} onPress={() => {
                      if (deviceTeluguSelected) setTeluguVoice('default');
                      setPreferDeviceMic(whisperSelected);
                      setError('');
                    }} style={({ pressed }) => chip(pressed)}>
                      <Text style={note}>{t(whisperSelected ? 'Use device microphone' : 'Use offline dictation')}</Text>
                    </Pressable>}
                    <Pressable accessibilityRole="button" disabled={recording || busy} onPress={() => void voiceModel.remove().catch(() => {
                      setError('Could not remove offline dictation.');
                    })} style={({ pressed }) => chip(pressed)}>
                      <Text style={note}>{t('Remove model')}</Text>
                    </Pressable>
                  </> : <>
                    {modelStatus.state === 'failed' && <Text accessibilityRole="alert" style={note}>
                      {t(modelStatus.error === 'space' ? 'Free some storage and try again.' : 'Offline dictation download failed.')}
                    </Text>}
                    <Pressable accessibilityRole="button" onPress={() => void downloadVoiceModel()} style={({ pressed }) => chip(pressed)}>
                      <Text style={note}>{t('Download offline dictation')} · 60 MB</Text>
                    </Pressable>
                  </>}
                </View>
              )}
            </ScrollView>
          ) : (
            <FlatList ref={listRef} data={turns} keyExtractor={keyOf} renderItem={renderTurn} style={styles.flex}
              keyboardShouldPersistTaps="handled" windowSize={5} initialNumToRender={3}
              contentContainerStyle={{ paddingVertical: spacing.md }}
              onContentSizeChange={() => { if (turns.length) listRef.current?.scrollToEnd({ animated: false }); }}
              ListFooterComponent={<>
                {last && !busy && (
                  <View style={[styles.controls, { gap: spacing.xs }]}>
                    {!muted && <Pressable accessibilityRole="button" onPress={speaking ? stopAudio : speakLast}
                      style={({ pressed }) => chip(pressed)}><Text style={note}>{speaking ? t("Stop speaking") : t("Speak answer")}</Text></Pressable>}
                    {!muted && details && !speaking && (
                      <Pressable accessibilityRole="button" onPress={() => speakText(details)}
                        style={({ pressed }) => chip(pressed)}><Text style={note}>{t("Hear more")}</Text></Pressable>
                    )}
                    <Pressable accessibilityRole="button" onPress={() => { stopAudio(); setMuted(value => !value); }}
                      style={({ pressed }) => chip(pressed)}><Text style={note}>{muted ? t("Unmute") : t("Mute")}</Text></Pressable>
                    {last.status === 'answer' && id && (ratedMessage === last.message_id ? (
                      <Text accessibilityLiveRegion="polite" style={note}>{t("Feedback saved")}</Text>
                    ) : (['helpful', 'unhelpful'] as const).map(rating => (
                      <Pressable key={rating} accessibilityRole="button" disabled={ratingBusy} onPress={() => void rateAnswer(rating)}
                        style={({ pressed }) => chip(pressed)}>
                        <Text style={note}>{rating === 'helpful' ? t("Helpful") : t("Needs work")}</Text>
                      </Pressable>
                    )))}
                    {last.status === 'answer' && last.intent === 'fees.collection_summary' && (
                      <Pressable accessibilityRole="button" onPress={() => replaceDraft(t('Compare with last month'))}
                        style={({ pressed }) => chip(pressed)}><Text style={note}>{t('Compare with last month')}</Text></Pressable>
                    )}
                    {last.status === 'answer' && last.source.module === 'attendance' && followups.slice(0, 1).map(example => (
                      <Pressable key={example} accessibilityRole="button" onPress={() => replaceDraft(example)}
                        style={({ pressed }) => chip(pressed)}><Text style={note}>{example}</Text></Pressable>
                    ))}
                  </View>
                )}
                {preparingVoice && <Text accessibilityLiveRegion="polite" style={note}>{t("Preparing voice…")}</Text>}
              </>}
              ListEmptyComponent={
                <View style={{ gap: spacing.sm }}>
                  {!loaded ? <ActivityIndicator color={colors.primary} accessibilityLabel={t("Loading Copilot")} /> : (
                    <>
                      {enabled ? (
                        <LinearGradient colors={[copilotAccent.violet, copilotAccent.teal]} end={{ x: 1, y: 0.9 }}
                          style={{ padding: spacing.lg, gap: spacing.sm, borderRadius: shape.borderRadiusXL }}>
                          <Ionicons name="sparkles-outline" size={26} color={copilotAccent.ink} />
                          <Text style={{ color: copilotAccent.ink, fontSize: typography.fontSizeXXL, fontWeight: '700' }}>
                            {id ? t("Continue your conversation") : t("Ask about school records")}
                          </Text>
                        </LinearGradient>
                      ) : <Text style={{ color: colors.textStrong, fontSize: typography.fontSizeXL, fontWeight: '700' }}>{t("Copilot unavailable")}</Text>}
                      {enabled && examples.slice(0, showAllExamples ? undefined : 3).map(example => (
                        <Pressable key={example} accessibilityRole="button" onPress={() => replaceDraft(example)}
                          style={({ pressed }) => [chip(pressed), styles.example, { borderRadius: shape.borderRadiusLG, gap: spacing.sm }]}>
                          <Text style={[note, styles.flex]}>{example}</Text>
                          <Ionicons name="arrow-forward" size={16} color={colors.textSecondary} />
                        </Pressable>
                      ))}
                      {enabled && examples.length > 3 && (
                        <Pressable accessibilityRole="button" onPress={() => setShowAllExamples(value => !value)}
                          style={({ pressed }) => chip(pressed)}>
                          <Text style={note}>{showAllExamples ? t("Fewer examples") : t("More examples")}</Text>
                        </Pressable>
                      )}
                      {!enabled && <Pressable accessibilityRole="button" onPress={() => { setError(''); setLoadAttempt(n => n + 1); }}
                        style={({ pressed }) => chip(pressed)}><Text style={note}>{t("Retry connection")}</Text></Pressable>}
                    </>
                  )}
                </View>
              } />
          )}

          {error ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xs, flexWrap: 'wrap' }}>
              <Text accessibilityRole="alert" style={{ color: colors.danger }}>{t(error)}</Text>
              {error === 'Offline dictation could not transcribe this recording.' && canRecord && (
                <Pressable accessibilityRole="button" onPress={() => { setPreferDeviceMic(true); setError(''); }}
                  style={({ pressed }) => chip(pressed)}><Text style={note}>{t('Use device microphone')}</Text></Pressable>
              )}
              {canRecord && error.includes('Microphone') && (
                <Pressable accessibilityRole="button" accessibilityLabel={t("Retry microphone")}
                  onPress={() => { setError(''); startRecognition(); }} style={({ pressed }) => chip(pressed)}>
                  <Text style={note}>{t("Retry microphone")}</Text>
                </Pressable>
              )}
            </View>
          ) : null}
          {enabled && !showHistory && !showReports && !showVoiceSettings && (
            <View style={{ gap: spacing.xs, paddingBottom: spacing.sm }}>
              {voicePhase !== null && <VoiceBubble phase={voicePhase} label={voiceLabel} transcript={partial}>
                {recording && <Pressable accessibilityRole="button" accessibilityLabel={cancelVoiceLabel}
                  onPress={() => void stopAudio()} style={({ pressed }) => [styles.cancelVoice, { opacity: pressed ? 0.7 : 1 }]}>
                  <Ionicons name="close" size={22} color={copilotAccent.ink} />
                </Pressable>}
              </VoiceBubble>}
              {!recording && choices.length > 0 && (
                <View style={{ gap: spacing.xs }}>
                  <Text accessibilityLiveRegion="polite" style={note}>{t("Choose what you said, or edit the question.")}</Text>
                  <ScrollView style={{ maxHeight: 90 }} keyboardShouldPersistTaps="handled">
                    {choices.map(choice => (
                      <Pressable key={choice} accessibilityRole="button" onPress={() => replaceDraft(choice)}
                        style={({ pressed }) => chip(pressed)}>
                        <Text style={note}>{choice}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}
              {checkedLocale === inputLocale && !microphoneAvailable && <Text style={note}>{t("Local dictation is unavailable for this language. Type your question.")}</Text>}
              {checkedLocale === inputLocale && !canRecord && onlineTeluguSelected && error && (
                <Text style={note}>{t('Local dictation is unavailable for this language. Type your question.')}</Text>
              )}
              {draft.length > 300 && <Text accessibilityRole="alert" style={note}>{t("Shorten the question to 300 characters.")}</Text>}
              <View style={[styles.composer, { gap: spacing.sm }]}>
                <TextInput multiline maxLength={300} value={draft} onChangeText={replaceDraft} editable={!busy && !recording}
                  accessibilityLabel={t("School question")}
                  placeholder={t("Ask a school question")}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {
                    color: colors.textPrimary, fontSize: typography.fontSizeMD, padding: spacing.md,
                    backgroundColor: colors.surface, borderColor: colors.border, borderRadius: shape.borderRadiusLG,
                  }]} />
                {microphoneAvailable && !busy && !transcribing && voicePhase !== 'starting' && (
                  <Pressable accessibilityRole="button" accessibilityLabel={recording ? t("Stop microphone") : t("Start microphone")}
                    onPress={recording ? stopMicrophone : startRecognition}
                    style={({ pressed }) => [styles.mic, { borderColor: colors.border, backgroundColor: colors.surface, opacity: pressed ? 0.72 : 1 }]}>
                    <Ionicons name={recording ? 'stop' : 'mic'} size={21} color={colors.textStrong} />
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={t("Send question")}
                  accessibilityState={{ disabled: sendDisabled, busy }} disabled={sendDisabled}
                  onPress={submit} style={({ pressed }) => [chip(pressed, true), styles.send, { backgroundColor: copilotAccent.violet,
                    borderColor: copilotAccent.violet, opacity: sendDisabled ? 0.55 : pressed ? 0.8 : 1 }]}>
                  {busy ? <ActivityIndicator color={copilotAccent.ink} /> : <Ionicons name="arrow-up" size={22} color={copilotAccent.ink} />}
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  reportNavigation: { flexDirection: 'row', flexWrap: 'wrap' },
  flex: { flex: 1 },
  frame: { flex: 1, width: '100%', maxWidth: 840, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 68 },
  controls: { flexDirection: 'row', flexWrap: 'wrap' },
  composer: { flexDirection: 'row', alignItems: 'flex-end' },
  example: { flexDirection: 'row', alignItems: 'center' },
  chip: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, maxHeight: 96, borderWidth: 1, textAlignVertical: 'top' },
  mic: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cancelVoice: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  send: { width: 48, minHeight: 48, paddingHorizontal: 0 },
});
