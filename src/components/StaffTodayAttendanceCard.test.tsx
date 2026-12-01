/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Platform } from 'react-native';
import StaffTodayAttendanceCard from './StaffTodayAttendanceCard';
import AttendanceActionButton from './attendance/AttendanceActionButton';
const { create, act } = require('react-test-renderer');
const mockAction = jest.fn();
let mockState: any;
jest.mock('../services/apiClient', () => ({ api: { get: jest.fn() } }));
jest.mock('../hooks/useSelfAttendance', () => ({ useSelfAttendance: () => mockState }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { role: { code: 'staff' } } }) }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../theme/types').defaultLightTheme }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
let tree: any;
beforeEach(() => {
  jest.clearAllMocks(); Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  mockState = { eligible: true, loading: false, working: false, error: '', success: '', locationState: 'inside',
    status: { attendance_date: '2026-11-17', device_registration_status: 'approved', can_check_in: true,
      campus: { name: 'School', configured: true }, enforcement_mode: 'pilot' }, act: mockAction, refresh: jest.fn() };
});
afterEach(() => act(() => tree?.unmount()));
it.each(['admin', 'web'])('never starts a biometric punch automatically for %s', async view => {
  if (view === 'web') Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  await act(async () => { tree = create(<StaffTodayAttendanceCard isDark={false} isViewingAsAdmin={view === 'admin'} autoAction="check_in" />); });
  expect(mockAction).not.toHaveBeenCalled();
});
it('shows an accessible primary action and passes an explicit punch intent', async () => {
  await act(async () => { tree = create(<StaffTodayAttendanceCard isDark={false} />); });
  const button = tree.root.findByType(AttendanceActionButton);
  expect(button.props.interaction).toBe('swipe');
  expect(button.props.label).toBe('Check in');
  expect(button.props.disabled).toBe(false);
  act(() => button.props.onPress()); expect(mockAction).toHaveBeenCalledWith('check_in');
});
it.each(['outside', 'poor_accuracy', 'boundary_uncertain', 'permission_blocked', 'services_disabled'])('disables punching for %s', async locationState => {
  mockState.locationState = locationState;
  await act(async () => { tree = create(<StaffTodayAttendanceCard isDark={false} />); });
  const button = tree.root.findByType(AttendanceActionButton);
  expect(button.props.disabled).toBe(true);
});
it('offers confirmation of the saved operation even if a location preview is outside', async () => {
  mockState.locationState = 'outside'; mockState.pendingAction = 'check_in';
  await act(async () => { tree = create(<StaffTodayAttendanceCard isDark={false} />); });
  const button = tree.root.findByType(AttendanceActionButton);
  expect(button.props.label).toBe('Retry confirmation');
  expect(button.props.disabled).toBe(false);
});
