import { localLanguage, isNamma } from '../../config/language';
/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import AttendanceCalendarScreen from './AttendanceCalendarScreen';
import { calendarFixture, examFixture } from './fixtures.test-data';
import { api } from '../../services/apiClient';
import { exportAttendanceReport } from './exportReport';
const { create, act } = require('react-test-renderer');
let mockLanguage = 'en'; let mockError = false;
const mockRefresh = jest.fn();
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: mockLanguage } }) }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: { dark: false } }) }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { userId: 'parent-1', schoolId: 1 }, role: 'parent' }) }));
jest.mock('../../hooks/useStudentQuery', () => ({ useStudentQuery: (endpoint: string, _key: string, _ttl: number, _user: string, options: any) => {
  const fixture = require('./fixtures.test-data').calendarFixture;
  return { data: endpoint === '/students/profile/me' ? { id: 'student-1' } : endpoint === '/calendar' ? { events: [require('./fixtures.test-data').examFixture], meta: { page: 1, total_pages: 1 } } : options?.query?.month && options.query.month !== '2026-11' ? null : fixture,
    loading: false, error: mockError ? new Error('Offline') : null, refetch: mockRefresh };
} }));
jest.mock('../../services/apiClient', () => ({ api: { get: jest.fn() } }));
jest.mock('./exportReport', () => ({ exportAttendanceReport: jest.fn() }));
jest.mock('../../components/ScreenLayout', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../../components/StudentHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/AppDatePicker', () => ({ __esModule: true, default: ({ label, value, onChange }: any) => {
  const React = require('react'); const { TextInput } = require('react-native'); return React.createElement(TextInput, { accessibilityLabel: label, value, onChangeText: onChange });
} }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
let tree: any;
const contents = () => tree.root.findAllByType(Text).map((node: any) => Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children).join(' ');
const button = (label: string) => tree.root.findAll((node: any) => typeof node.props.onPress === 'function' && node.props.accessibilityRole === 'button')
  .find((node: any) => node.props.accessibilityLabel === label || node.findAllByType(Text).some((text: any) => text.props.children === label));
const render = async () => { await act(async () => { tree = create(<AttendanceCalendarScreen capabilities={{ enabled: true, timezone: 'Asia/Kolkata', school_today: '2026-11-15' }} />); }); };
beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date('2026-11-15T06:30:00Z')); mockLanguage = 'en'; mockError = false; jest.clearAllMocks(); });
afterEach(() => { act(() => tree?.unmount()); jest.useRealTimers(); });

it('distinguishes holidays, pending attendance, and future exams', async () => {
  await render(); expect(contents()).toContain('Weekly holiday'); expect(contents()).toContain('85.0%');
  expect(button('18 November 2026, Upcoming, 1 Academic activities').props.disabled).toBe(true);
  await act(async () => button('13 November 2026, Not Marked').props.onPress());
  expect(contents()).toContain('This day is not counted as absent');
  expect(contents()).toContain(examFixture.title);
});
it('refreshes source-backed activities while the screen remains open', async () => {
  await render(); mockRefresh.mockClear();
  await act(async () => jest.advanceTimersByTime(30000));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
it('keeps attendance and exam details together on a recorded day', async () => {
  await render(); await act(async () => button('12 November 2026, Present, 1 Academic activities').props.onPress());
  expect(contents()).toContain('School'); expect(contents()).toContain('Class 5'); expect(contents()).toContain(examFixture.title);
});
it('filters the activity list while preserving the selected calendar context', async () => {
  await render(); await act(async () => button('View activities').props.onPress());
  await act(async () => button('Absent Days').props.onPress());
  expect(contents()).toContain('No activities match these filters.');
  expect(contents()).toContain('November 2026'); expect(contents()).toContain('Weekly holiday');
});
it('uses one server snapshot for report display and export and blocks duplicate export clicks', async () => {
  (api.get as jest.Mock).mockResolvedValue({ ...calendarFixture, to_date: '2026-11-15' });
  let finish: () => void = () => {}; (exportAttendanceReport as jest.Mock).mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  await render(); await act(async () => button('Generate report').props.onPress());
  const download = button('Download PDF'); await act(async () => { download.props.onPress(); download.props.onPress(); });
  expect(exportAttendanceReport).toHaveBeenCalledTimes(1); expect(exportAttendanceReport).toHaveBeenCalledWith(expect.objectContaining({ snapshot_hash: 'snapshot-1' }), 'en', false);
  await act(async () => finish());
});
it('shows recoverable report errors and validation without inventing a report', async () => {
  (api.get as jest.Mock).mockRejectedValue(new Error('Network unavailable'));
  await render(); await act(async () => button('Generate report').props.onPress());
  expect(contents()).toContain('Network unavailable'); expect(button('Download PDF')).toBeUndefined();
  const input = tree.root.findAll((node: any) => node.props.accessibilityLabel === 'From Date' && typeof node.props.onChangeText === 'function')[0];
  await act(async () => input.props.onChangeText('2027-01-01'));
  expect(button('Generate report').props.disabled).toBe(true);
});
it('retains saved data with an explicit refresh warning when offline', async () => {
  mockError = true; await render(); expect(contents()).toContain('Showing saved data'); expect(contents()).toContain('85.0%');
});
it('renders regional labels and ignores mismatched legacy exam translations', async () => {
  mockLanguage = localLanguage;
  await render();
  expect(contents()).toContain(isNamma ? 'ಮಾಸಿಕ ಸಾರಾಂಶ' : 'నెలవారీ సారాంశం');
  expect(contents()).toContain(isNamma ? 'Mathematics Examination' : 'గణిత పరీక్ష');
  if (isNamma) expect(contents()).not.toContain('గణిత పరీక్ష');
});
