/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Alert, Text, TextInput } from 'react-native';
import { readFileSync } from 'node:fs';
import { APIError, apiClient } from '../../services/apiClient';
import CopilotRoute from '../../../app/admin/copilot';
import { recognition, synthesis } from './voice';
import { detailedSpokenText } from './spokenAnswers';
import { compilerClient, replySchema } from './client';
import { intent } from './wireSchema';
import { startTeluguVoice } from './androidTeluguVoice';
import { translate } from './copy';

const { create, act } = require('react-test-renderer');
const date = '2025-10-01T08:00:00.000Z';
const id = '00000000-0000-4000-8000-000000000001';
const ask = jest.fn();
const mockCreate = jest.fn();
let mockRole = 'principal';
let mockTeluguCapable = false;
let mockInternetConnected = true;

// This suite exercises the Telugu-only transcription contract.
jest.mock('../../constants/brand.json', () => ({ mode: 'dedicated' }));
jest.mock('expo-router', () => ({ Link: 'ReportLink', useFocusEffect: jest.fn(), useRouter: () => ({ canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: 'View' }));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../components/ClayIconButton', () => 'ClayIconButton');
jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ role: mockRole, session: { supabaseSession: { user: { id: 'principal-id' } } } }),
}));
jest.mock('../../hooks/useTheme', () => ({
  useTheme: () => ({ isDark: false, theme: {
    colors: { primary: '#111', textStrong: '#111', textPrimary: '#111', textSecondary: '#333', surface: '#fff', background: '#fff' },
    typography: { fontSizeSM: 12, fontSizeMD: 14, fontSizeLG: 18, fontSizeXL: 20, fontSizeXXL: 24 },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16 },
    shape: { borderRadiusLG: 16, borderRadiusXL: 20, borderRadiusFull: 99 },
  } }),
}));
jest.mock('../../services/apiClient', () => ({ APIError: class APIError extends Error {}, apiClient: { post: jest.fn() } }));
jest.mock('../../services/activeContextStore', () => ({ getActiveContextId: async () => null }));
jest.mock('./client', () => ({ ...jest.requireActual('./client'), compilerClient: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: async () => ({ isConnected: mockInternetConnected }) }));
jest.mock('./androidTeluguVoice', () => ({ get androidTeluguVoiceAvailable() { return mockTeluguCapable; }, startTeluguVoice: jest.fn() }));
jest.mock('./voice', () => ({
  audioSession: () => ({ acquire: async () => () => true, owns: () => true, release: jest.fn() }),
  recognition: { available: jest.fn(), start: jest.fn() },
  synthesis: { available: jest.fn(), speak: jest.fn(), stop: jest.fn() },
}));

let tree: ReturnType<typeof create>;
beforeEach(() => {
  mockRole = 'principal';
  mockTeluguCapable = false;
  mockInternetConnected = true;
  jest.clearAllMocks();
  jest.mocked(recognition.available).mockResolvedValue(false);
  jest.mocked(synthesis.available).mockResolvedValue(false);
  jest.mocked(synthesis.stop).mockResolvedValue(undefined);
  mockCreate.mockResolvedValue({ id, last_intent: null, updated_at: date, expires_at: date });
  jest.mocked(compilerClient).mockResolvedValue({
    capabilities: async () => ({
      version: '1.0', intents: ['attendance.count_absent'], telugu_voice: mockTeluguCapable,
      languages: [{ locale: 'en-IN', examples: ['Count absent yesterday'] }],
    }),
    list: async () => [], create: mockCreate, ask, remove: jest.fn(), feedback: jest.fn(), transcribeTelugu: jest.fn(),
  });
});
afterEach(() => { act(() => tree?.unmount()); });

const telugu = (label: string) => translate(label, 'te-IN');
function action(label: string) {
  return tree.root.findAllByProps({ accessibilityLabel: label })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function').props;
}
async function mountTeluguVoice() {
  mockTeluguCapable = true;
  jest.mocked(recognition.available).mockResolvedValue(true);
  jest.mocked(recognition.start).mockReturnValue(jest.fn());
  jest.mocked(startTeluguVoice).mockReturnValue({ finish: jest.fn(), cancel: jest.fn() });
  const consent = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => action('Voice settings').onPress());
  await act(async () => { action('తెలుగు').onPress(); });
  act(() => action(telugu('Enable online Telugu')).onPress());
  expect(startTeluguVoice).not.toHaveBeenCalled();
  expect(consent).toHaveBeenCalledWith(telugu('Online Telugu microphone'), expect.stringContaining('Sarvam'), expect.any(Array));
  act(() => consent.mock.calls[0][2]?.[1].onPress?.());
  act(() => action(telugu('Voice settings')).onPress());
  consent.mockRestore();
}

test.each(['admin', 'principal'])('Telugu voice requires transcript review for %s', async role => {
  mockRole = role;
  await mountTeluguVoice();
  await act(async () => { await action(telugu('Start microphone')).onPress(); });
  expect(recognition.start).not.toHaveBeenCalled();
  const [, uploading, completed] = jest.mocked(startTeluguVoice).mock.calls[0];
  act(() => uploading());
  expect(action(telugu('Cancel transcription'))).toBeDefined();
  act(() => completed({ transcript: 'ఈరోజు 7B లో ఎంతమంది రాలేదు?' }));
  expect(action(telugu('Send question')).disabled).toBe(true);
  const edited = 'ఈరోజు 7D లో ఎంతమంది రాలేదు?';
  act(() => tree.root.findByType(TextInput).props.onChangeText(edited));
  ask.mockResolvedValue({ message_id: id, status: 'clarification', code: 'unknown_scope', locale: 'te-IN', text: 'తరగతి కనిపించలేదు.' });
  await act(async () => { await action(telugu('Send question')).onPress(); });
  expect(ask).toHaveBeenCalledWith(edited, id, 'te-IN');
});

test.each(['offline', 'budget', 'provider'])('Telugu voice leaves the device option available on %s failure', async failure => {
  await mountTeluguVoice();
  mockInternetConnected = failure !== 'offline';
  await act(async () => { await action(telugu('Start microphone')).onPress(); });
  if (failure === 'offline') expect(startTeluguVoice).not.toHaveBeenCalled();
  else act(() => jest.mocked(startTeluguVoice).mock.calls[0][2]({ error: failure === 'budget'
    ? Object.assign(new APIError('limit'), { code: 'VOICE_BUDGET_EXHAUSTED' }) : new Error('timeout') }));
  expect(ask).not.toHaveBeenCalled();
  act(() => action(telugu('Voice settings')).onPress());
  act(() => action(telugu('Use device microphone')).onPress());
  act(() => action(telugu('Voice settings')).onPress());
  await act(async () => { await action(telugu('Start microphone')).onPress(); });
  expect(recognition.start).toHaveBeenCalledWith('te-IN', expect.any(Function), expect.any(Function), expect.any(Array), expect.any(Function));
});

test('the voice bubble follows capture, transcribing and review, and cancellation keeps the typed draft', async () => {
  const finish = jest.fn();
  const cancel = jest.fn();
  jest.mocked(recognition.available).mockResolvedValue(true);
  jest.mocked(recognition.start).mockReturnValue(Object.assign(cancel, { finish }));
  await act(async () => { tree = create(<CopilotRoute />); });
  const visible = (value: string) => tree.root.findAllByProps({ children: value }).length > 0;
  const input = () => tree.root.findByType(TextInput).props;
  act(() => input().onChangeText('Keep this question'));
  await act(async () => { await action('Start microphone').onPress(); });
  expect(visible('Starting microphone…')).toBe(true);
  const [, update, end, , listening] = jest.mocked(recognition.start).mock.calls[0];
  act(() => listening?.());
  act(() => update('Who missed school'));
  expect(visible('Listening…')).toBe(true);
  expect(visible('Who missed school')).toBe(true);
  act(() => action('Stop microphone').onPress());
  expect(finish).toHaveBeenCalledTimes(1);
  expect(visible('Transcribing…')).toBe(true);
  act(() => action('Cancel transcription').onPress());
  act(() => end(false));
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(input().value).toBe('Keep this question');
  expect(input().editable).toBe(true);
  expect(ask).not.toHaveBeenCalled();
  await act(async () => { await action('Start microphone').onPress(); });
  const [, final, complete] = jest.mocked(recognition.start).mock.calls[1];
  act(() => { final('Who missed school in grade 7 yesterday?'); complete(false); });
  expect(visible('Review your transcript')).toBe(true);
  expect(input().value).toBe('Who missed school in grade 7 yesterday?');
  expect(action('Send question').disabled).toBe(false);
  expect(ask).not.toHaveBeenCalled();
});

test('principal submits a typed question and can inspect the answer source', async () => {
  ask.mockResolvedValue({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'attendance.count_absent',
    text: '1 student was marked absent.', answer: { format: 'kpi', absent: 1, label: '', records: 3 },
    source: {
      module: 'attendance', retrieved_at: date, date_range: { from: '2025-10-01', to: '2025-10-01' },
      record_count: 3, calculation: 'recorded_absences', calculation_version: '1.0',
    },
    visualization: null,
  });
  await act(async () => { tree = create(<CopilotRoute />); });
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Start microphone' })).toHaveLength(0);
  act(() => tree.root.findByType(TextInput).props.onChangeText('Count absent yesterday'));
  expect(tree.root.findByType(TextInput).props.value).toBe('Count absent yesterday');
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  expect(send).toBeDefined();
  expect(send.props.disabled).toBe(false);
  await act(async () => { await send.props.onPress(); });
  expect(ask).toHaveBeenCalledWith('Count absent yesterday', id, undefined);
  expect(synthesis.available).not.toHaveBeenCalled();
  expect(synthesis.speak).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ children: '1 student was marked absent.' }).length).toBeGreaterThan(0);
  const source = tree.root.findAll((node: { props: { accessibilityLabel?: string; accessibilityState?: { expanded?: boolean }; onPress?: () => void } }) =>
    node.props.accessibilityState?.expanded === false && !('disabled' in node.props.accessibilityState)
      && !node.props.accessibilityLabel && typeof node.props.onPress === 'function')[0];
  expect(source).toBeDefined();
  act(() => source.props.onPress());
  expect(tree.root.findAllByProps({ children: 'Daily marks with absent status' }).length).toBeGreaterThan(0);
});

test('dictation requires review, supports editing, and keeps recognition failures out of the query API', async () => {
  jest.mocked(recognition.available).mockResolvedValue(true);
  jest.mocked(recognition.start).mockReturnValue(jest.fn());
  ask.mockResolvedValue({ message_id: id, status: 'clarification', code: 'amount_required', locale: 'en-IN', text: 'Which amount?' });
  await act(async () => { tree = create(<CopilotRoute />); });
  const control = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function').props;
  await act(async () => { await control('Start microphone').onPress(); });
  const [, update, finish] = jest.mocked(recognition.start).mock.calls[0];
  const heard = 'overdue school fees above fifty thousand';
  const intended = 'overdue school fees above fifteen thousand';
  act(() => update(heard, { alternatives: [heard, intended] }));
  expect(control('Send question').disabled).toBe(true);
  act(() => finish(false));
  expect(control('Send question').disabled).toBe(true);
  expect(ask).not.toHaveBeenCalled();
  act(() => tree.root.findByType(TextInput).props.onChangeText(intended));
  expect(control('Send question').disabled).toBe(false);
  await act(async () => { await control('Send question').onPress(); });
  expect(ask).toHaveBeenCalledWith(intended, id, undefined);
  await act(async () => { await control('Start microphone').onPress(); });
  act(() => jest.mocked(recognition.start).mock.calls[1][2](true));
  expect(control('Retry microphone')).toBeDefined();
  expect(ask).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(TextInput).props.editable).toBe(true);
});

test('stop, replay and hear more use real answer fields and release playback before recording', async () => {
  jest.mocked(synthesis.available).mockResolvedValue(true);
  jest.mocked(recognition.available).mockResolvedValue(true);
  jest.mocked(recognition.start).mockReturnValue(jest.fn());
  const reply = replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'fees.overdue_school_fees',
    text: 'One student has overdue school fees.', visualization: null,
    source: { module: 'fees', retrieved_at: date, date_range: { from: '2025-10-01', to: '2025-10-01' },
      record_count: 1, calculation: 'overdue_school_fees_balance', calculation_version: '1.0' },
    answer: { format: 'school_fee_dues', currency: 'INR', as_of: '2025-10-01', total_due: '22.05',
      student_count: 1, incomplete: false, students: [{ name: 'Fixture Student', due: '22.05' }] },
  });
  ask.mockResolvedValue(reply);
  await act(async () => { tree = create(<CopilotRoute />); });
  const button = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function').props;
  const pressText = (value: string) => {
    let node = tree.root.findAllByType(Text).find((node: { props: { children: unknown } }) => node.props.children === value);
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    return node.props.onPress();
  };
  act(() => tree.root.findByType(TextInput).props.onChangeText('overdue school fees'));
  await act(async () => { await button('Send question').onPress(); });
  await act(async () => { await pressText('Speak answer'); });
  expect(synthesis.speak).toHaveBeenLastCalledWith(reply.text, 'en-IN', expect.any(Function));
  await act(async () => { await pressText('Stop speaking'); });
  await act(async () => { await pressText('Speak answer'); });
  const onDone = jest.mocked(synthesis.speak).mock.calls.at(-1)![2];
  act(() => onDone(false));
  await act(async () => { await pressText('Hear more'); });
  expect(synthesis.speak).toHaveBeenLastCalledWith('Fixture Student, INR 22.05.', 'en-IN', expect.any(Function));
  let stopped!: () => void;
  jest.mocked(synthesis.stop).mockImplementationOnce(() => new Promise<void>(resolve => { stopped = resolve; }));
  let starting!: Promise<void>;
  await act(async () => { starting = button('Start microphone').onPress(); });
  expect(recognition.start).not.toHaveBeenCalled();
  await act(async () => { stopped(); await starting; });
  expect(recognition.start).toHaveBeenCalledTimes(1);
});

test('voice initialization can be cancelled and a missing voice leaves answers usable', async () => {
  ask.mockResolvedValue({ message_id: id, status: 'clarification', code: 'date_required', locale: 'te-IN', text: 'ఏ తేదీ కావాలి?' });
  await act(async () => { tree = create(<CopilotRoute />); });
  const press = (value: string) => {
    let node = tree.root.findAllByType(Text).find((node: { props: { children: unknown } }) => node.props.children === value);
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    return node.props.onPress();
  };
  act(() => tree.root.findByType(TextInput).props.onChangeText('class eight attendance'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  expect(synthesis.available).not.toHaveBeenCalled();
  let loaded!: (available: boolean) => void;
  jest.mocked(synthesis.available).mockImplementationOnce(() => new Promise(resolve => { loaded = resolve; }));
  let pending!: Promise<void>;
  await act(async () => { pending = press('సమాధానం చదవండి'); });
  expect(tree.root.findAllByProps({ children: 'చదవడానికి సిద్ధమవుతోంది…' }).length).toBeGreaterThan(0);
  await act(async () => { await press('చదవడం ఆపండి'); });
  await act(async () => { loaded(true); await pending; });
  expect(synthesis.speak).not.toHaveBeenCalled();
  await act(async () => { await press('సమాధానం చదవండి'); });
  expect(tree.root.findAllByProps({ children: 'ఈ సమాధానానికి శబ్దం అందుబాటులో లేదు. వచనం కనిపిస్తుంది.' }).length).toBeGreaterThan(0);
  expect(tree.root.findByType(TextInput).props.editable).toBe(true);
  jest.mocked(synthesis.available).mockResolvedValueOnce(true);
  await act(async () => { await press('సమాధానం చదవండి'); });
  expect(synthesis.speak).toHaveBeenLastCalledWith('ఏ తేదీ కావాలి?', 'te-IN', expect.any(Function));
});

test('teacher portal does not load Copilot', async () => {
  mockRole = 'teacher';
  await act(async () => { tree = create(<CopilotRoute />); });
  expect(tree.toJSON()).toBeNull();
  expect(compilerClient).not.toHaveBeenCalled();
});

test('fee totals render exact decimal strings and fee provenance', async () => {
  ask.mockResolvedValue({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'fees.collection_summary',
    text: 'Posted fee collections total INR 160.70.',
    answer: { format: 'financial_summary', currency: 'INR', total_collected: '160.70', transaction_count: 4,
      ledgers: [
        { ledger: 'tuition', total_collected: '80.05', transaction_count: 2 },
        { ledger: 'transport', total_collected: '50.25', transaction_count: 1 },
        { ledger: 'arrears', total_collected: '30.40', transaction_count: 1 },
      ] },
    source: { module: 'fees', retrieved_at: date, date_range: { from: '2025-10-01', to: '2025-10-01' },
      record_count: 4, calculation: 'posted_fee_collections', calculation_version: '1.0' },
    visualization: null,
  });
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Fee collection yesterday'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  expect(tree.root.findAllByProps({ children: 'Posted fee collections total INR 160.70.' }).length).toBeGreaterThan(0);
  const source = tree.root.findAll((node: { props: { accessibilityLabel?: string; accessibilityState?: { expanded?: boolean }; onPress?: () => void } }) =>
    node.props.accessibilityState?.expanded === false && !('disabled' in node.props.accessibilityState)
      && !node.props.accessibilityLabel && typeof node.props.onPress === 'function')[0];
  act(() => source.props.onPress());
  expect(tree.root.findAllByProps({ children: 'Posted tuition, transport and arrears entries under the existing collection rules' }).length).toBeGreaterThan(0);
});

test('report catalog filters permitted examples and inserts the selected question', async () => {
  jest.mocked(compilerClient).mockResolvedValue({
    capabilities: async () => ({
      version: '1.0', intents: ['attendance.count_absent', 'fees.period_trend'],
      languages: [{ locale: 'en-IN', examples: ['Count absent yesterday', 'Monthly fee collection trend'] }],
    }),
    list: async () => [], create: mockCreate, ask, remove: jest.fn(), feedback: jest.fn(), transcribeTelugu: jest.fn(),
  });
  await act(async () => { tree = create(<CopilotRoute />); });
  const button = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { button('Reports').props.onPress(); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('fee'));
  expect(button('Absence count')).toBeUndefined();
  expect(button('Fee collection trend')).toBeDefined();
  act(() => button('Fee collection trend').props.onPress());
  expect(tree.root.findByType(TextInput).props.value).toBe('Monthly fee collection trend');
  expect(ask).not.toHaveBeenCalled();
});

test('operational queries render cards and morning briefing details', async () => {
  const source = { module: 'dashboard', retrieved_at: date, date_range: { from: '2025-10-01', to: '2025-10-01' },
    record_count: 4, calculation: 'school_morning_briefing', calculation_version: '1.0' };
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'school.morning_briefing',
    text: 'School morning briefing.',
    answer: {
      format: 'morning_briefing',
      student_attendance: { records: 10, present: 9, absent: 1, late: 0, half_day: 0, attendance_percentage: 90,
        source: { ...source, module: 'attendance', record_count: 10 } },
      staff_attendance: null,
      registers: { registers_expected: true, class_count: 2, classes: [], incomplete: true, source: { ...source, module: 'attendance', record_count: 2 } },
      exams: null, transport: null, approvals: null, historical_approvals_unavailable: true,
    },
    source, visualization: null,
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Morning briefing'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  expect(tree.root.findAllByProps({ children: 'Unmarked class registers' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ children: 'Historical queue unavailable' }).length).toBeGreaterThan(0);
});

test('renders validated repeated absence dates and exposes calendar coverage', async () => {
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'attendance.repeated_absences',
    text: 'Students who met the recorded absence threshold · 1', visualization: null,
    source: { module: 'attendance', retrieved_at: date, date_range: { from: '2025-09-01', to: '2025-09-30' },
      record_count: 10, calculation: 'recorded_absent_working_days', calculation_version: '1.0' },
    answer: { format: 'repeated_absences', scope_label: 'VIII / A', minimum: 2, student_count: 1, incomplete: false,
      working_days: 25, days_with_marks: 10, record_count: 10,
      students: [{ name: 'Fixture Student', absent_days: 2, dates: ['2025-09-01', '2025-09-04'] }] },
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Students absent at least 2 working days last month'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  expect(tree.root.findAllByProps({ children: '2025-09-01, 2025-09-04' }).length).toBeGreaterThan(0);
});

test('renders unknown exam roster coverage separately from recorded absence and missing marks', async () => {
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'exams.compare_sections',
    text: 'Published exam performance for Term One', visualization: null,
    source: { module: 'exams', retrieved_at: date, date_range: { from: '2024-10-01', to: '2025-10-01' },
      record_count: 3, calculation: 'common_published_subject_paper', calculation_version: '1.0' },
    answer: { format: 'exam_cohort_comparison', subject: 'Mathematics', exam: 'Term One', publication_date: '2025-10-01',
      cohorts: [
        { label: 'VIII / A', paper_date: null, maximum_marks: 80, expected: null, graded: 1, absent: 1, missing: null,
          average_marks: 60, average_percentage: 75, pass_percentage: 100 },
        { label: 'VIII / B', paper_date: '2025-09-30', maximum_marks: 100, expected: 3, graded: 1, absent: 0, missing: 2,
          average_marks: 81, average_percentage: 81, pass_percentage: 100 },
      ],
    },
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Compare Class 8 A and 8 B in the latest published maths exam'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  expect(tree.root.findAllByType(Text).some((node: { props: { children: unknown } }) => [node.props.children].flat().includes('Missing count unavailable'))).toBe(true);
  expect(tree.root.findAllByProps({ children: '75% average' }).length).toBeGreaterThan(0);
});

test('renders the management window and distinguishes the academic snapshot date', async () => {
  const source = { retrieved_at: date, date_range: { from: '2025-09-01', to: '2025-09-30' },
    record_count: 1, calculation: 'fixture', calculation_version: '1.0' };
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'school.management_report',
    text: 'School management report.', visualization: null, source: { ...source, module: 'dashboard' },
    answer: { format: 'management_report', previous: null,
      current: {
        attendance: { records: 0, present: 0, absent: 0, late: 0, half_day: 0, attendance_percentage: null, source: { ...source, module: 'attendance' } },
        fees: { total_collected: '25.11', transaction_count: 1, source: { ...source, module: 'fees' },
          ledgers: ['tuition', 'transport', 'arrears'].map((ledger, index) => ({
            ledger, total_collected: index === 0 ? '25.11' : '0.00', transaction_count: index === 0 ? 1 : 0,
          })) },
        admissions: { submitted: 1, source: { ...source, module: 'admissions' } },
      },
      academics: { metrics: [], source: { ...source, module: 'academics', date_range: { from: '2025-10-01', to: '2025-10-01' } } },
    },
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Monthly management report'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  const renderedText = tree.root.findAllByType(Text)
    .flatMap((node: { props: { children: unknown } }) => [node.props.children].flat()).filter((value: unknown) => typeof value === 'string').join(' ');
  expect(renderedText).toContain('25.11');
  expect(renderedText).toContain('Academic progress snapshot');
});

test('renders the parent meeting term and limits published results to callers with access', async () => {
  const source = { retrieved_at: date, date_range: { from: '2025-09-01', to: '2025-09-30' },
    record_count: 2, calculation: 'fixture', calculation_version: '1.0' };
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'students.parent_meeting_brief',
    text: 'Parent meeting brief for Fixture Student.', visualization: null, source: { ...source, module: 'students' },
    answer: { format: 'parent_meeting_brief', period_name: 'Current term', exams: null,
      student: { name: 'Fixture Student', admission_no: 'ADM-123', admission_date: null, class_name: 'VIII', section_name: 'A' },
      attendance: { records: 2, present: 1, absent: 1, late: 0, half_day: 0, attendance_percentage: 50, source: { ...source, module: 'attendance' } },
      interventions: { record_count: 1, source: { ...source, module: 'students' },
        interventions: [{ action_type: 'PARENT_COMMUNICATION', status: 'IN_PROGRESS', start_date: '2025-09-10' }] },
    },
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Parent meeting brief for admission number ADM-123 this term'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  const renderedText = tree.root.findAllByType(Text)
    .flatMap((node: { props: { children: unknown } }) => [node.props.children].flat()).filter((value: unknown) => typeof value === 'string').join(' ');
  expect(renderedText).toContain('Requires results access');
  expect(renderedText).toContain('PARENT COMMUNICATION');
});

test('renders an expense breakdown using exact decimal strings and tenant-authorized source metadata', async () => {
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'accounts.approved_expenses',
    text: 'Total approved and paid expenses · INR 30.30', visualization: null,
    source: { module: 'accounts', retrieved_at: date, date_range: { from: '2025-09-01', to: '2025-09-30' },
      record_count: 2, calculation: 'approved_and_paid_expenses_by_category', calculation_version: '1.0', tables: ['expenses'] },
    answer: { format: 'approved_expenses', currency: 'INR', record_count: 2, total: '30.30', category_count: 1, incomplete: false,
      categories: [{ category: 'Supplies', amount: '30.30', approved_count: 1, paid_count: 1 }] },
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Approved expenses by category last month'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  const renderedText = tree.root.findAllByType(Text)
    .flatMap((node: { props: { children: unknown } }) => [node.props.children].flat()).filter((value: unknown) => typeof value === 'string').join(' ');
  expect(renderedText).toContain('30.30');
  expect(renderedText).toContain('Supplies');
});

test('shows approved-plan coverage and the exact percentage-point gap', async () => {
  ask.mockResolvedValue(replySchema.parse({
    version: '1.0', status: 'answer', message_id: id, locale: 'en-IN', intent: 'academics.plans_behind',
    text: 'Approved subject plans behind expected progress · 1', visualization: null,
    source: { module: 'academics', retrieved_at: date, date_range: { from: '2025-10-01', to: '2025-10-01' },
      record_count: 1, calculation: 'stored_approved_plan_progress_gap', calculation_version: '1.0' },
    answer: { format: 'plans_behind', scope_label: 'VIII', plan_count: 2, tracked_count: 1, behind_count: 1, incomplete: false,
      plans: [{ class_name: 'VIII', section_name: 'A', subject: 'Mathematics', actual_progress: 40.5, expected_progress: 55.5,
        gap_pp: 15, projected_delay_days: 4, calculated_at: date }] },
  }));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => tree.root.findByType(TextInput).props.onChangeText('Subjects behind the approved teaching plan in Class 8'));
  const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  const renderedText = tree.root.findAllByType(Text)
    .flatMap((node: { props: { children: unknown } }) => [node.props.children].flat()).filter((value: unknown) => typeof value === 'string').join(' ');
  expect(renderedText).toContain('percentage points behind');
  expect(renderedText).toContain('approved or active plans have progress records');
});

test('rechecks catalog permissions when reports open', async () => {
  const capabilities = jest.fn()
    .mockResolvedValueOnce({ version: '1.0', intents: ['attendance.count_absent', 'accounts.approved_expenses'],
      languages: [{ locale: 'en-IN', examples: ['Count absent yesterday', 'Approved expenses yesterday'] }] })
    .mockResolvedValueOnce({ version: '1.0', intents: ['attendance.count_absent'],
      languages: [{ locale: 'en-IN', examples: ['Count absent yesterday'] }] });
  jest.mocked(compilerClient).mockResolvedValue({
    capabilities, list: async () => [], create: mockCreate, ask, remove: jest.fn(), feedback: jest.fn(), transcribeTelugu: jest.fn(),
  });
  await act(async () => { tree = create(<CopilotRoute />); });
  const reports = tree.root.findAllByProps({ accessibilityLabel: 'Reports' })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { reports.props.onPress(); });
  expect(capabilities).toHaveBeenCalledTimes(2);
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Approved expenses by category' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Absence count' }).length).toBeGreaterThan(0);
});


const wireFixturePath = process.env.SIC_COPILOT_WIRE_FIXTURES;
(wireFixturePath ? test : test.skip)('renders fixture HTTP replies through the real Expo query client', async () => {
  const samples: { question: string; data: { text: string; intent: string } }[] = JSON.parse(readFileSync(wireFixturePath!, 'utf8'));
  expect(samples.length).toBeGreaterThanOrEqual(144);
  expect(new Set(samples.map(sample => sample.data.intent).filter(Boolean))).toEqual(new Set(intent.options));
  const transport = await jest.requireActual<typeof import('./client')>('./client').compilerClient('principal-id');
  const mockedClient = await compilerClient('principal-id');
  jest.mocked(compilerClient).mockResolvedValue({ ...mockedClient, ask: transport.ask });
  for (const [index, { question, data }] of samples.entries()) {
    if (index) act(() => tree.unmount());
    await act(async () => { tree = create(<CopilotRoute />); });
    const parsed = replySchema.safeParse(data);
    if (!parsed.success) throw new Error(`${data.intent} wire reply failed validation: ${JSON.stringify(parsed.error.issues.map(issue => issue.path))}`);
    jest.mocked(apiClient.post).mockResolvedValueOnce(data);
    act(() => tree.root.findByType(TextInput).props.onChangeText(question));
    const send = tree.root.findAllByProps({ accessibilityLabel: 'Send question' })
      .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
    await act(async () => { await send.props.onPress(); });
    const rendered = tree.root.findAllByType(Text).map((node: { props: { children: unknown } }) => node.props.children);
    expect({ intent: data.intent, answer: rendered.includes(data.text), error: rendered.includes('Could not read the answer. Try again.') })
      .toEqual({ intent: data.intent, answer: true, error: false });
    if (parsed.data.status === 'answer') {
      const answer = parsed.data.answer;
      const details = detailedSpokenText(parsed.data);
      if (answer.format === 'school_fee_dues' && answer.students.length) expect(details).toContain('INR ' + answer.students[0].due);
      if (answer.format === 'fee_payment_methods' && answer.methods.length) expect(details).toContain(answer.methods[0].total_collected);
      const card = rendered.flat(Infinity).filter((value: unknown) => typeof value === 'string' || typeof value === 'number').join(' ');
      if (answer.format === 'operations_report' && answer.entries.length) expect(card).toContain(answer.entries[0].label);
      if (answer.format === 'overdue_library_loans' && answer.loans.length) {
        expect(card).toContain(answer.loans[0].title);
        expect(card).toContain(answer.loans[0].accession_no);
        expect(card).toContain(answer.loans[0].borrower);
      }
      if (answer.format === 'school_fee_dues' && answer.minimum_due !== '0.00') expect(card).toContain(answer.minimum_due);
      if (answer.format === 'fee_payment_methods') for (const method of answer.methods) {
        if (method.ledger) expect(card).toContain(method.ledger);
        expect(card).toContain(method.total_collected);
      }
      if (answer.format === 'unmarked_classes' && answer.classes.some(row => row.marked_count)) {
        expect(card).toMatch(/Partially marked|పాక్షికంగా నమోదైంది|आंशिक रूप से दर्ज/);
      }
    }

  }
});

test.each([
  ['తెలుగు', 'ప్రశ్న పంపండి', 'సమాధానం చదవలేకపోయాం. మళ్లీ ప్రయత్నించండి.', 'నివేదికలు'],
  ['हिन्दी', 'प्रश्न भेजें', 'जवाब पढ़ा नहीं जा सका। फिर प्रयास करें।', 'रिपोर्ट'],
])('localizes controls and response errors after switching to %s', async (language, sendLabel, errorText, reportsLabel) => {
  ask.mockRejectedValue(new Error('Invalid wire reply'));
  await act(async () => { tree = create(<CopilotRoute />); });
  act(() => action('Voice settings').onPress());
  const languageText = tree.root.findAllByType(Text).find((node: { props: { children: string } }) => node.props.children === language);
  let button = languageText.parent;
  while (button && typeof button.props.onPress !== 'function') button = button.parent;
  await act(async () => { button.props.onPress(); });
  act(() => action(translate('Voice settings', language === 'తెలుగు' ? 'te-IN' : 'hi-IN')).onPress());
  expect(tree.root.findAllByProps({ accessibilityLabel: reportsLabel }).length).toBeGreaterThan(0);
  act(() => tree.root.findByType(TextInput).props.onChangeText('Count absent yesterday'));
  const send = tree.root.findAllByProps({ accessibilityLabel: sendLabel })
    .find((node: { props: { onPress?: () => void } }) => typeof node.props.onPress === 'function');
  await act(async () => { await send.props.onPress(); });
  expect(tree.root.findAllByProps({ children: errorText }).length).toBeGreaterThan(0);
});
