/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text, TouchableOpacity, Pressable, TextInput, RefreshControl, Dimensions } from 'react-native';
import AdminAttendanceScreen from '../../app/admin/attendance';
import PremiumButton from '../components/PremiumButton';
import AppDatePicker from '../components/AppDatePicker';
import { api } from '../services/apiClient';
import { alertCompat } from '../utils/crossPlatformAlert';
const { create, act } = require('react-test-renderer');

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'manual-operation-key') }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }) }));
jest.mock('../features/app-tour', () => ({ TourTarget: ({ children }: any) => children }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { userId: 'admin', personId: 'admin-person', roles: ['admin'] } }) }));
jest.mock('../services/apiClient', () => ({ api: { get: jest.fn(), post: jest.fn() }, APIError: class APIError extends Error {} }));
jest.mock('../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../components/AdminHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/LogoLoader', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/AppDatePicker', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/admin/StaffAttendanceCorrectionModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/admin/StaffDeviceManagementModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/admin/CampusGeofenceModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/admin/StaffAttendanceExceptionsModal', () => ({ __esModule: true, default: () => null }));

let tree: any;
const staff = { staff_id: 'staff-1', staff_name: 'Test Teacher', status: 'absent', person_id: 'staff-person' };
const largeRoster = Array.from({ length: 125 }, (_, i) => ({
  ...staff,
  staff_id: `staff-${i + 1}`,
  staff_name: `Teacher ${String(i + 1).padStart(2, '0')}`,
  designation: i < 24 ? 'Primary' : 'Secondary',
}));
const content = (value: any): string => typeof value === 'string' ? value : Array.isArray(value)
  ? value.map(content).join('') : value?.props ? content(value.props.children) : '';
function button(label: string) {
  if (label === 'Save Attendance') return tree.root.findByType(PremiumButton);
  return [...tree.root.findAllByType(TouchableOpacity), ...tree.root.findAllByType(Pressable)]
    .find((node: any) => node.props.accessibilityLabel === label || content(node.props.children) === label
      || node.findAllByType(Text).some((text: any) => content(text.props.children) === label));
}
const screenText = () => tree.root.findAllByType(Text).map((node: any) => content(node.props.children)).join(' ');
async function render() { await act(async () => { tree = create(<AdminAttendanceScreen />); }); }
async function press(label: string) { await act(async () => { await button(label).props.onPress(); }); }

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-16T18:30:00Z')); // Midnight in India
  Dimensions.set({ window: { width: 390, height: 844, scale: 1, fontScale: 1 } });
  jest.mocked(api.get).mockResolvedValue([{ ...staff }]);
  jest.mocked(api.post).mockResolvedValue({ count: 1 });
});
afterEach(() => { act(() => tree?.unmount()); jest.restoreAllMocks(); });

it('opens the IST day and shows both geofenced punches in IST', async () => {
  jest.mocked(api.get).mockResolvedValueOnce([{ ...staff, status: 'present', verification_source: 'mobile_v2',
    check_in_time: '2026-11-17T03:00:00.000Z', check_out_time: '2026-11-17T11:15:00.000Z' }]);
  await render();
  expect(api.get).toHaveBeenCalledWith('/attendance/staff', { date: '2026-11-17' });
  expect(tree.root.findByType(AppDatePicker).props.maximumDate).toBe('2026-11-17');
  expect(screenText()).toContain('IN: 08:30  ·  OUT: 16:45 IST');
});

it.each([['Mark Present', 'present'], ['Mark Half-Day', 'half_day']])('keeps the legacy %s save independent of the geofenced punch protocol', async (label, status) => {
  await render(); await press(label); await press('Save Attendance');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/attendance/staff', {
    date: '2026-11-17', attendance: [{ staff_id: 'staff-1', status }],
    reason: 'Attendance sheet saved from the administrator portal', idempotency_key: expect.any(String),
  }, { silent: true });
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(api.get).toHaveBeenLastCalledWith('/attendance/staff', { date: '2026-11-17' });
  expect(alertCompat).toHaveBeenLastCalledWith('✓ Saved', 'Attendance marked successfully.');
});

it('reloads the authoritative correction source and retained punch times after a manual save', async () => {
  jest.mocked(api.get).mockResolvedValueOnce([{ ...staff, status: 'present', verification_source: 'mobile_v2' }])
    .mockResolvedValueOnce([{ ...staff, status: 'half_day', verification_source: 'admin_correction', check_in_time: '2026-11-17T08:30:00.000Z' }]);
  await render(); await press('Mark Half-Day'); await press('Save Attendance');
  const text = tree.root.findAllByType(Text).map((node: any) => content(node.props.children)).join(' ');
  expect(text).toContain('Admin correction'); expect(text).toContain('IN: 14:00 IST');
  expect(text).not.toContain('Verified on mobile');
});

it('retains the existing manual idempotency key after a failed response and does not report success', async () => {
  jest.mocked(api.post).mockRejectedValueOnce(new Error('Response lost'));
  await render(); await press('Mark Present'); await press('Save Attendance');
  expect(alertCompat).toHaveBeenLastCalledWith('Error', 'Failed to save attendance.');
  const first = jest.mocked(api.post).mock.calls[0][1];
  await press('Save Attendance');
  expect(jest.mocked(api.post).mock.calls[1][1]).toEqual(first);
});

it('keeps save disabled until there are changes and clears the count when the original status is restored', async () => {
  await render();
  expect(button('Save Attendance').props.disabled).toBe(true);
  await press('Mark Present');
  expect(screenText()).toContain('1 unsaved change');
  expect(button('Save Attendance').props.disabled).toBe(false);
  await press('Mark Absent');
  expect(screenText()).toContain('No unsaved changes');
  expect(button('Save Attendance').props.disabled).toBe(true);
});

it('does not make a staff card or identity an attendance-changing button', async () => {
  await render();
  const name = tree.root.findAllByType(Text).find((node: any) => content(node.props.children) === 'Test Teacher');
  let ancestor = name.parent;
  while (ancestor) {
    expect(ancestor.type).not.toBe(TouchableOpacity);
    expect(ancestor.type).not.toBe(Pressable);
    ancestor = ancestor.parent;
  }
});

it('marks only search results present and submits only the changed staff', async () => {
  jest.mocked(api.get).mockResolvedValue([{ ...staff }, { ...staff, staff_id: 'staff-2', staff_name: 'Other Teacher' }]);
  await render();
  await act(async () => tree.root.findByType(TextInput).props.onChangeText('Test Teacher'));
  await press('Mark 1 present');
  expect(screenText()).toContain('1 unsaved change');
  await press('Save Attendance');
  expect(jest.mocked(api.post).mock.calls[0][1].attendance).toEqual([{ staff_id: 'staff-1', status: 'present' }]);
});

it('shows the complete roster in one list and saves edits to the first and last members together', async () => {
  jest.mocked(api.get).mockResolvedValue(largeRoster);
  await render();
  expect(screenText()).toContain('125 of 125 staff');
  expect(button('Previous page')).toBeUndefined();
  expect(button('Next page')).toBeUndefined();
  await press('Mark Present');
  const halfDayButtons = tree.root.findAllByType(TouchableOpacity)
    .filter((node: any) => node.props.accessibilityLabel === 'Mark Half-Day');
  expect(halfDayButtons).toHaveLength(125);
  await act(async () => halfDayButtons.at(-1).props.onPress());
  expect(screenText()).toContain('2 unsaved changes');
  await press('Save Attendance');
  expect(jest.mocked(api.post).mock.calls[0][1].attendance).toEqual([
    { staff_id: 'staff-1', status: 'present' },
    { staff_id: 'staff-125', status: 'half_day' },
  ]);
});

it('bulk marks every staff member that matches a role search', async () => {
  jest.mocked(api.get).mockResolvedValue(largeRoster);
  await render();
  await act(async () => tree.root.findByType(TextInput).props.onChangeText('Primary'));
  expect(screenText()).toContain('24 of 125 staff');
  expect(button('Correct attendance for Teacher 24')).toBeDefined();
  expect(button('Correct attendance for Teacher 25')).toBeUndefined();
  await press('Mark all 24 present');
  await press('Save Attendance');
  expect(jest.mocked(api.post).mock.calls[0][1].attendance).toEqual(
    largeRoster.slice(0, 24).map(({ staff_id }) => ({ staff_id, status: 'present' })),
  );
});

it('requires an explicit discard before changing dates with unsaved edits', async () => {
  await render(); await press('Mark Present');
  await act(async () => tree.root.findByType(AppDatePicker).props.onChange('2026-11-16'));
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(AppDatePicker).props.value).toBe('2026-11-17');
  const buttons = jest.mocked(alertCompat).mock.calls.at(-1)?.[2];
  expect(buttons?.[0].text).toBe('Keep editing');
  await act(async () => buttons?.[1].onPress?.());
  expect(api.get).toHaveBeenLastCalledWith('/attendance/staff', { date: '2026-11-16' });
});

it('keeps the selected date when the date input is cleared', async () => {
  await render();
  await act(async () => tree.root.findByType(AppDatePicker).props.onChange(''));
  expect(tree.root.findByType(AppDatePicker).props.value).toBe('2026-11-17');
  expect(api.get).toHaveBeenCalledTimes(1);
});

it('ignores a previous date response that arrives after the selected date has loaded', async () => {
  let finishFirst!: (value: unknown) => void;
  jest.mocked(api.get).mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockResolvedValueOnce([{ ...staff, staff_name: 'Historical Teacher' }]);
  await render();
  await act(async () => tree.root.findByType(AppDatePicker).props.onChange('2026-11-16'));
  expect(screenText()).toContain('Historical Teacher');
  await act(async () => finishFirst([{ ...staff, staff_name: 'Stale Teacher' }]));
  expect(screenText()).toContain('Historical Teacher');
  expect(screenText()).not.toContain('Stale Teacher');
});

it('does not replace edited values on refresh until discard is confirmed', async () => {
  await render(); await press('Mark Present');
  await act(async () => tree.root.findByType(RefreshControl).props.onRefresh());
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(screenText()).toContain('1 unsaved change');
  const buttons = jest.mocked(alertCompat).mock.calls.at(-1)?.[2];
  await act(async () => buttons?.[1].onPress?.());
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(screenText()).toContain('No unsaved changes');
});

it('offers retry when loading fails instead of claiming the staff list is empty', async () => {
  jest.mocked(api.get).mockRejectedValueOnce(new Error('Offline'));
  await render();
  expect(screenText()).toContain('Unable to load attendance');
  expect(screenText()).not.toContain('No staff to display');
  await press('Try again');
  expect(screenText()).toContain('Test Teacher');
  expect(screenText()).not.toContain('Unable to load attendance');
});

it('locks editing while a save is in flight', async () => {
  let finishSave!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }));
  await render(); await press('Mark Present');
  await act(async () => { button('Save Attendance').props.onPress(); });
  expect(button('Mark Half-Day').props.disabled).toBe(true);
  expect(tree.root.findByType(AppDatePicker).props.disabled).toBe(true);
  await act(async () => finishSave({ count: 1 }));
  expect(button('Mark Half-Day').props.disabled).toBe(false);
});
