/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import StaffAttendanceQuickCard from './StaffAttendanceQuickCard';
import { staffAttendanceV2Client } from '../services/staffAttendanceV2Client';
const { create, act } = require('react-test-renderer');
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockNavigate }), useFocusEffect: (callback: () => void) => { require('react').useEffect(callback, [callback]); } }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../theme/types').defaultLightTheme, isDark: false }) }));
jest.mock('../services/staffAttendanceV2Client', () => ({ staffAttendanceV2Client: { getTodayStatus: jest.fn() } }));
let tree: any;
beforeEach(() => { jest.clearAllMocks(); });
afterEach(() => { act(() => tree?.unmount()); });
it.each([
  [undefined, '8:30 AM', '4:45 PM'],
  ['Asia/Kolkata', '8:30 AM', '4:45 PM'],
  ['Asia/Dubai', '7:00 AM', '3:15 PM'],
])('uses school time for dashboard punches, defaulting to IST (zone %s)', async (school_timezone, start, end) => {
  jest.mocked(staffAttendanceV2Client.getTodayStatus).mockResolvedValue({
    school_timezone, check_in_at: '2026-11-17T03:00:00Z', check_out_at: '2026-11-17T16:45:00+05:30',
  } as any);
  await act(async () => { tree = create(<StaffAttendanceQuickCard isDark={false} />); });
  const labels = tree.root.findAllByType(Text).map((node: any) => node.props.children);
  expect(labels).toEqual(expect.arrayContaining([start, end]));
});
it('offers attendance records instead of registration on another staff member’s phone', async () => {
  jest.mocked(staffAttendanceV2Client.getTodayStatus).mockResolvedValue({
    device_registration_status: 'none', blocking_reasons: ['DEVICE_OWNED_BY_ANOTHER_STAFF'],
  } as any);
  await act(async () => { tree = create(<StaffAttendanceQuickCard isDark={false} />); });
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Open attendance · My Attendance' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Register · My Attendance' })).toHaveLength(0);
});
it.each([
  { status: { device_registration_status: 'approved', can_check_in: true }, action: 'check_in' },
  { status: { device_registration_status: 'approved', can_check_out: true }, action: 'check_out' },
  { status: { device_registration_status: 'pending', can_check_in: true }, action: undefined },
])('opens the shared personal screen without automatic submission: %j', async ({ status }) => {
  jest.mocked(staffAttendanceV2Client.getTodayStatus).mockResolvedValue(status as any);
  await act(async () => { tree = create(<StaffAttendanceQuickCard isDark={false} />); });
  const buttons = tree.root.findAll((node: any) => node.props.accessibilityLabel?.endsWith('· My Attendance'));
  act(() => buttons[0].props.onPress({ stopPropagation: jest.fn() }));
  expect(mockNavigate).toHaveBeenCalledWith('/my-attendance');
});
