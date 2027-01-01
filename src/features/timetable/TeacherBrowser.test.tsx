/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Dimensions, Text, TextInput, TouchableOpacity } from 'react-native';
import TimetableManagement from '../../../app/admin/timetable';
import { api } from '../../services/apiClient';
import { TimetableService } from '../../services/timetableService';
import { groupTeacherAssignments } from './teacherAssignments';

const { create, act } = require('react-test-renderer');
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), useFocusEffect: () => {} }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: 'View' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../app-tour', () => ({ TourTarget: ({ children }: any) => children, TourScrollView: 'ScrollView' }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock('../../components/AdminHeader', () => () => null);
jest.mock('../../components/LogoLoader', () => () => null);
jest.mock('../../services/apiClient', () => ({ api: { get: jest.fn() } }));
jest.mock('../../services/commonServices', () => ({ ResultService: { getSubjects: async () => [] } }));
jest.mock('../../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));

const staff = [
  { id: 't1', display_name: 'Dev Rao', staff_code: 'T001' },
  { id: 't2', first_name: 'Dev', last_name: 'Rao', staff_code: 'T002' },
];
const mappings = ['8A', '8B', '9A'].map((id) => ({
  id,
  class_id: id[0],
  section_id: id[1],
  class_name: id[0],
  section_name: id[1],
  academic_year: '2026',
  academic_year_id: 'year',
  class_teacher_id: id === '8A' ? 't1' : undefined,
}));
const lesson = {
  id: 's',
  subject_id: 'm',
  subject_name: 'Maths',
  class_section_id: '8B',
  period_number: 1,
  start_time: '09:00',
  end_time: '09:45',
  day_of_week: 'thursday' as const,
};
const assignments = {
  slots: [lesson, { ...lesson, id: 's2', day_of_week: 'friday' as const }],
  subjects: [
    { class_section_id: '9A', subject_id: 's', subject_name: 'Science' },
    { class_section_id: '8B', subject_id: 'm', subject_name: 'Maths' },
  ],
};

let tree: any;
const text = () =>
  tree.root
    .findAllByType(Text)
    .map((n: any) => n.props.children)
    .flat()
    .join(' ');
const button = (label: string) =>
  tree.root.findAllByProps({ accessibilityLabel: label }).find((node: any) => !!node.props.onPress) ||
  tree.root
    .findAllByType(TouchableOpacity)
    .find((node: any) => node.findAllByType(Text).some((t: any) => t.props.children === label));
const press = async (label: string) =>
  act(async () => {
    button(label).props.onPress();
  });
const render = async (width: number) => {
  Dimensions.set({ window: { width, height: 850, scale: 1, fontScale: 1 } });
  await act(async () => {
    tree = create(<TimetableManagement />);
  });
};

beforeEach(() => {
  const fixtures: Record<string, unknown> = {
    '/academics/classes': [
      { id: '8', name: '8' },
      { id: '9', name: '9' },
    ],
    '/academics/sections': [
      { id: 'A', name: 'A' },
      { id: 'B', name: 'B' },
    ],
    '/academics/academic-years': [
      { id: 'year', code: '2026', is_current: true },
      { id: 'prior', code: '2025' },
    ],
    '/academics/class-sections': mappings,
    '/timetable/config': { timetable_mode: 'per_day' },
    '/timetable/periods/list': [
      { id: 'p', name: 'Period 1', sort_order: 1, start_time: '09:00', end_time: '09:45' },
    ],
    '/timetable/teacher-options': staff,
  };
  (api.get as jest.Mock).mockImplementation(async (path, params) => {
    if (params?.academic_year_id === 'prior') return [];
    if (path === '/timetable/teacher-timetable') return params.staff_id === 't1' ? assignments : [];
    return fixtures[path] || [];
  });
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('shows every teacher, combines all assignment sources, and opens the chosen section and day', async () => {
  await render(1200);
  expect(button('View classes for Dev Rao, T001')).toBeTruthy();
  expect(button('View classes for Dev Rao, T002')).toBeTruthy();
  await press('View classes for Dev Rao, T001');
  expect(api.get).toHaveBeenCalledWith(
    '/timetable/teacher-timetable',
    { academic_year_id: 'year', staff_id: 't1', include_assignments: '1' },
    { silent: true },
  );
  expect(text()).toContain('3 classes · 2 periods per week');
  expect(text()).toContain('Class teacher');
  expect(text()).toContain('Science');
  expect(text().match(/Maths/g)).toHaveLength(1);
  await press('Open Class 8 · Section B, Thu, Maths, period 1, 09:00');
  expect(api.get).toHaveBeenLastCalledWith('/timetable/8B/slots', {
    academic_year_id: 'year',
    day_of_week: 'thursday',
    fresh: '1',
  });
  expect(text()).toContain('Class 8 · Section B');
  expect(text()).toContain('Thursday');
  await press('Back to Dev Rao’s classes');
  expect(text()).toContain('3 classes · 2 periods per week');
});

test('changing the year keeps the teacher but clears both prior lessons and class-teacher links', async () => {
  await render(1200);
  await press('View classes for Dev Rao, T001');
  await press('Year: 2026');
  await press('2025');
  expect(api.get).toHaveBeenCalledWith(
    '/timetable/teacher-timetable',
    { academic_year_id: 'prior', staff_id: 't1', include_assignments: '1' },
    { silent: true },
  );
  expect(text()).toContain('No assigned classes');
  expect(text()).not.toContain('Class teacher');
  expect(text()).not.toContain('Science');
});

test('the mobile drawer searches by staff code and distinguishes identical names and zero assignments', async () => {
  await render(390);
  await press('Browse teachers');
  act(() => tree.root.findByType(TextInput).props.onChangeText('rao t002'));
  expect(button('View classes for Dev Rao, T001')).toBeUndefined();
  await press('View classes for Dev Rao, T002');
  expect(text()).toContain('No assigned classes');
  expect(button('Close teachers')).toBeUndefined();
  await press('Browse teachers');
  await press('View classes for Dev Rao, T001');
  expect(text()).toContain('Assigned classes');
  await press('Back to class timetable');
  expect(text()).toContain('Class 8 · Section A');
});

test('a slow teacher request cannot overwrite a later selection, and a failed read can be retried', async () => {
  let resolve!: (data: typeof assignments) => void;
  const delayed = new Promise<typeof assignments>((done) => {
    resolve = done;
  });
  jest
    .spyOn(TimetableService, 'getTeacherAssignments')
    .mockReturnValueOnce(delayed)
    .mockRejectedValueOnce(new Error('Offline'));
  await render(1200);
  await press('View classes for Dev Rao, T001');
  await press('View classes for Dev Rao, T002');
  expect(text()).toContain('Could not load classes');
  await press('Retry');
  await act(async () => {
    resolve(assignments);
  });
  expect(text()).toContain('No assigned classes');
  expect(text()).not.toContain('Science');
});

test('a uniform template counts six days once and preserves explicit historical weekdays', () => {
  const template = { slots: [{ ...lesson, day_of_week: 'monday' as const }], subjects: [] };
  const result = groupTeacherAssignments('t1', mappings, template, 'uniform');
  expect(result.weeklyCount).toBe(6);
  expect(result.classes.map((c) => c.section.id)).toEqual(['8A', '8B']);
  expect(groupTeacherAssignments('t1', mappings, assignments, 'uniform').weeklyCount).toBe(2);
});
