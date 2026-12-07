import React from 'react';
import { FlatList, Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer';
import { api } from '@/src/services/apiClient';
import MarksAnalysisScreen from './MarksAnalysisScreen';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  useReducedMotion: () => true,
}));
jest.mock('@/src/hooks/useAuth', () => ({
  useAuth: () => ({ user: { schoolId: 1 }, session: { supabaseSession: { user: { id: 'teacher' } } } }),
}));
jest.mock('@/src/hooks/useEffectiveStaffId', () => ({ useEffectiveStaffId: () => ({ isViewingAsAdmin: false }) }));
jest.mock('@/src/hooks/useTheme', () => ({
  useTheme: () => ({ theme: jest.requireActual('@/src/theme/themes').lightTheme, isDark: false }),
}));
jest.mock('@/src/services/apiClient', () => ({ api: { get: jest.fn() } }));
jest.mock('@/src/services/activeContextStore', () => ({ getActiveContextId: async () => 'teacher-context' }));
jest.mock('@/src/components/StaffHeader', () => () => null);
jest.mock('@/src/components/StaffFooter', () => ({ staffTabBarReserve: () => 0 }));
jest.mock('@/src/components/ViewAsBanner', () => () => null);
jest.mock('@/src/components/accounts/AccountsMarksFilterSelect', () => ({
  __esModule: true,
  default: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => {
    const { TextInput: Input } = jest.requireActual('react-native');
    return <Input accessibilityLabel={label} value={value} onChangeText={onChange} />;
  },
}));

const assignment = {
  class_section_id: 'class-a', class_name: 'Class 8', section_name: 'A',
  subject_id: 'maths', subject_name: 'Maths', academic_year_id: 'year', academic_year: '2026–27',
};
const learners = [
  { student_id: 'asha', student_name: 'Asha', roll_number: 1 },
  { student_id: 'bina', student_name: 'Bina', roll_number: 2 },
];
const formative = { id: 'fa2', name: 'FA-2', type: 'fa_results', date: '2026-10-02', has_marks: true };
const summative = { id: 'sa1', name: 'SA-1', type: 'sa_results', date: '2026-08-01', has_marks: true };
const special = { id: 'sp1', name: 'Special-1', type: 'special', date: '2026-07-01', has_marks: false };
const scored = { state: 'assessed', score: 35, percentage: 70, meets_pass_mark: true };
const absent = { state: 'absent', score: null, percentage: null, meets_pass_mark: null, previous: null, change: null };
const exam = {
  exam: formative, max_marks: 50, passing_marks: 20,
  summary: { assessed: 1, average: 70, at_pass_mark: 1, absent: 1 },
  students: [
    { ...learners[0], ...scored, previous: { exam_name: 'FA-1', percentage: 60 }, change: 10 },
    { ...learners[1], ...absent },
  ],
};
const history = {
  student: learners[0],
  assessments: [
    { ...scored, score: 82, percentage: 82, exam: summative, max_marks: 100, passing_marks: 35, components: [] },
    { ...scored, exam: formative, max_marks: 50, passing_marks: 20, previous: { exam_name: 'FA-1', percentage: 60 },
      change: 10, components: [{ key: 'slip_test', score: 14, max_marks: 20 }] },
  ],
};

const get = jest.mocked(api.get);
let tree: ReactTestRenderer;
const render = async () => { await act(async () => { tree = create(<MarksAnalysisScreen />); }); };
const contents = () => tree.root.findAllByType(Text).map(({ props }) => [props.children].flat().join('')).join(' ');
const button = (label: string) => tree.root.findAll((node) => typeof node.props.onPress === 'function' && node.props.accessibilityRole === 'button')
  .find((node) => node.props.accessibilityLabel === label || node.findAllByType(Text).some((text) => text.props.children === label));
const press = async (node: ReactTestInstance | undefined) => {
  expect(node).toBeDefined();
  await act(async () => node?.props.onPress());
};
const select = async (label: string, value: string) => {
  const field = tree.root.findAllByType(TextInput).find((node) => node.props.accessibilityLabel === label);
  expect(field).toBeDefined();
  await act(async () => field?.props.onChangeText(value));
};

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (path) => {
    if (path.endsWith('/context')) return [assignment];
    if (path.endsWith('/scope')) return { exams: [formative, summative, special], students: learners };
    if (path.endsWith('/exam')) return exam;
    return history;
  });
});
afterEach(() => act(() => tree?.unmount()));

it('filters the class roster and opens a student’s subject history from an exam result', async () => {
  await render();
  expect(contents()).toContain('+10 pp vs FA-1 (60%)');
  expect(contents()).toContain('Result breakdown');
  expect(contents()).toContain('1 higher · 0 unchanged · 0 lower');
  await press(button('Absent'));
  expect(contents()).toContain('Bina');
  expect(contents()).not.toContain('Asha');
  await press(button('All students'));
  await select('Search by name or roll number', 'asha');
  expect(contents()).not.toContain('Bina');
  await press(button('Asha'));
  expect(get).toHaveBeenCalledWith('/results/teacher-marks-analysis/student',
    { class_section_id: 'class-a', subject_id: 'maths', student_id: 'asha', exam_type: 'fa_results' },
    expect.objectContaining({ transportIdentity: { authUserId: 'teacher', contextId: 'teacher-context' } }));
  expect(contents()).toContain('Score progression');
  expect(contents()).toContain('Slip test');
  expect(contents()).not.toContain('SA-1');
  expect(contents()).not.toContain('82%');
  await select('Exam type', 'sa_results');
  expect(contents()).toContain('SA-1');
  expect(contents()).toContain('82%');
  expect(contents()).not.toContain('FA-2');
  expect(contents()).not.toContain('Slip test');
  await select('Exam type', 'special');
  expect(contents()).toContain('No history for this exam type');
  expect(contents()).not.toContain('Score progression');
});

it('keeps an explicitly selected exam type when drilling into a student or returning to the class', async () => {
  const base = get.getMockImplementation()!;
  get.mockImplementation((path, params, options) => path.endsWith('/exam')
    ? Promise.resolve({ ...exam, exam: summative }) : base(path, params, options));
  await render();
  await select('Exam type', 'sa_results');
  await press(button('Asha'));
  expect(get).toHaveBeenLastCalledWith('/results/teacher-marks-analysis/student',
    { class_section_id: 'class-a', subject_id: 'maths', student_id: 'asha', exam_type: 'sa_results' },
    expect.anything());
  expect(contents()).toContain('SA-1');
  expect(contents()).not.toContain('FA-2');
  await press(button('By exam'));
  expect(get).toHaveBeenLastCalledWith('/results/teacher-marks-analysis/exam',
    { class_section_id: 'class-a', subject_id: 'maths', exam_id: 'sa1' }, expect.anything());
});

it('ignores a slow response for the previous exam after changing exam type', async () => {
  let resolvePrevious: (value: unknown) => void = () => {};
  const base = get.getMockImplementation()!;
  get.mockImplementation((path, params, options) => {
    if (path.endsWith('/exam')) {
      if (params?.exam_id === 'fa2') return new Promise((resolve) => { resolvePrevious = resolve; });
      return Promise.resolve({ ...exam, exam: summative, students: [{ ...learners[1], ...absent }] });
    }
    return base(path, params, options);
  });
  await render();
  await select('Exam type', 'sa_results');
  expect(contents()).toContain('SA-1');
  await act(async () => resolvePrevious(exam));
  expect(contents()).toContain('SA-1');
  expect(contents()).not.toContain('Asha');
});

it('opens the student picker directly and searches the roster by roll number', async () => {
  await render();
  await press(button('By student'));
  await press(button('Choose a student'));
  await select('Search by name or roll number', '1');
  const options = tree.root.findAll((node) => node.props.accessibilityRole === 'radio' && typeof node.props.onPress === 'function');
  expect(options[0].findAllByType(Text).some((text) => text.props.children === 'Asha')).toBe(true);
  expect(contents()).not.toContain('Bina');
  await press(options[0]);
  expect(contents()).toContain('Score progression');
});

it('keeps all scored exams in a horizontal chart and shows controls only when the bars overflow', async () => {
  const assessments = Array.from({ length: 24 }, (_, index) => {
    const name = `FA-${index + 1}`;
    return {
      ...history.assessments[1],
      exam: { ...formative, id: name, name },
    };
  });
  const base = get.getMockImplementation()!;
  get.mockImplementation((path, params, options) => path.endsWith('/student')
    ? Promise.resolve({ ...history, assessments }) : base(path, params, options));
  await render();
  await press(button('Asha'));

  const measure = async (width: number) => {
    const viewport = tree.root.findAllByProps({ testID: 'marks-progress-viewport' })[0];
    await act(async () => viewport.props.onLayout({ nativeEvent: { layout: { width } } }));
  };
  const chart = () => tree.root.findAllByType(FlatList).find((list) => list.props.horizontal);

  await measure(280);
  expect(chart()?.props.data).toHaveLength(24);
  expect(chart()?.props.data[0].exam.name).toBe('FA-1');
  expect(chart()?.props.data[23].exam.name).toBe('FA-24');
  expect(chart()?.props.getItemLayout(assessments, 0).length).toBeGreaterThanOrEqual(80);
  expect(chart()?.props.showsHorizontalScrollIndicator).toBe(true);
  expect(button('Earlier exams')?.props.accessibilityState.disabled).toBe(true);
  expect(button('Later exams')?.props.accessibilityState.disabled).toBe(false);

  await measure(5000);
  expect(chart()?.props.showsHorizontalScrollIndicator).toBe(false);
  expect(button('Later exams')).toBeUndefined();
});
