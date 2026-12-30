/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Platform, Text } from 'react-native';
import AttendancePanel from './AttendancePanel';
const { create, act } = require('react-test-renderer');
let mockState: any;
const mockAction = jest.fn().mockResolvedValue(undefined);
const mockGet = jest.fn().mockResolvedValue([]);
jest.mock('../../hooks/useSelfAttendance', () => ({ useSelfAttendance: () => mockState }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { schoolId: 12, userId: 'staff', role: { code: 'staff' } } }) }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../../theme/types').defaultLightTheme }) }));
jest.mock('../../services/apiClient', () => ({ api: { get: (...args: any[]) => mockGet(...args) } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ canGoBack: () => true, back: jest.fn() }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('./AttendanceActionButton', () => ({ __esModule: true, default: (props: any) => require('react').createElement('AttendanceAction', props) }));
let tree: any;
async function mount(props = {}) {
  await act(async () => { tree = create(<AttendancePanel embedded {...props} />); });
  return tree.root.findByType('AttendanceAction').props;
}
beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  mockState = { eligible: true, loading: false, working: false, error: '', success: '', locationState: 'inside',
    status: { attendance_date: '2026-11-18', device_registration_status: 'approved', can_check_in: true, can_check_out: false,
      campus: { name: 'School', configured: true }, enforcement_mode: 'pilot' }, act: mockAction, refresh: jest.fn().mockResolvedValue(undefined) };
});
afterEach(() => act(() => tree?.unmount()));
it('shows today and previous activity in IST without shifting offset timestamps twice', async () => {
  Object.assign(mockState.status, { check_in_at: '2026-11-18T03:00:00Z', check_out_at: '2026-11-18T11:15:00Z' });
  mockGet.mockResolvedValueOnce([{ id: '1', attendance_date: '2026-11-17', status: 'present',
    check_in_time: '2026-11-17T09:05:00+05:30', check_out_time: '2026-11-17T12:00:00Z' }]);
  await mount({ embedded: false });
  const labels = tree.root.findAllByType(Text).map((node: any) => [node.props.children].flat().join(''));
  expect(labels).toEqual(expect.arrayContaining(['8:30 AM', '4:45 PM', 'In 9:05 AM  ·  Out 5:30 PM']));
});
it('exposes swipe check-in without starting attendance on mount', async () => {
  const button = await mount();
  expect(button).toMatchObject({ label: 'Check in', interaction: 'swipe', disabled: false });
  expect(mockAction).not.toHaveBeenCalled();
  await act(async () => button.onPress());
  expect(mockAction).toHaveBeenCalledWith('check_in');
});
it('switches to swipe check-out only when the server allows it', async () => {
  Object.assign(mockState.status, { can_check_in: false, can_check_out: true, check_in_at: '2026-11-18T03:00:00Z' });
  const button = await mount();
  expect(button).toMatchObject({ label: 'Check out', interaction: 'swipe', disabled: false });
  await act(async () => button.onPress());
  expect(mockAction).toHaveBeenCalledWith('check_out');
});
it('keeps another staff member’s phone available for attendance records and exceptions only', async () => {
  Object.assign(mockState.status, { device_registration_status: 'none', can_check_in: false,
    blocking_reasons: ['DEVICE_NOT_APPROVED', 'DEVICE_OWNED_BY_ANOTHER_STAFF'] });
  expect(await mount()).toMatchObject({ disabled: true, label: 'Use your own phone' });
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Register this phone' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Refresh location' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Need an attendance exception?' }).length).toBeGreaterThan(0);
});
it('still offers registration on an unclaimed phone', async () => {
  Object.assign(mockState.status, { device_registration_status: 'none', can_check_in: false,
    blocking_reasons: ['DEVICE_NOT_APPROVED'] });
  await mount();
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Register this phone' }).length).toBeGreaterThan(0);
});
it.each([
  [{ enforcement_mode: 'disabled' }, 'Mobile attendance is off'],
  [{ campus: { configured: false } }, 'Campus setup required'],
  [{ device_registration_status: 'pending' }, 'Phone approval pending'],
  [{ device_registration_status: 'unregistered' }, 'Set up this phone first'],
  [{ check_out_at: '2026-11-18T10:00:00Z' }, 'Attendance complete'],
  [{ is_finalized: true }, 'Attendance finalized'],
  [{ can_check_in: false, blocking_reasons: ['OUTSIDE_ATTENDANCE_WINDOW'] }, 'Outside attendance hours'],
])('explains a blocked action: %s', async (status, label) => {
  Object.assign(mockState.status, status);
  expect(await mount()).toMatchObject({ disabled: true, label });
  expect(mockAction).not.toHaveBeenCalled();
});
it.each(['outside', 'poor_accuracy', 'boundary_uncertain', 'permission_blocked', 'services_disabled'])('keeps the location guard for %s', async locationState => {
  mockState.locationState = locationState;
  expect((await mount()).disabled).toBe(true);
});
it('retries the original pending action even when the current preview is outside campus', async () => {
  mockState.pendingAction = 'check_in'; mockState.locationState = 'outside';
  mockState.status.can_check_in = false;
  const button = await mount();
  expect(button).toMatchObject({ disabled: false, label: 'Retry confirmation', interaction: 'press' });
  await act(async () => button.onPress());
  expect(mockAction).toHaveBeenCalledWith('check_in');
});
it('keeps web attendance read-only', async () => {
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  expect(await mount()).toMatchObject({ disabled: true, label: 'Mobile app required' });
});
it('does not mount an attendance action in View As', async () => {
  await act(async () => { tree = create(<AttendancePanel isViewingAsAdmin />); });
  expect(tree.root.findAllByType('AttendanceAction')).toHaveLength(0);
  expect(mockGet).not.toHaveBeenCalled();
});
