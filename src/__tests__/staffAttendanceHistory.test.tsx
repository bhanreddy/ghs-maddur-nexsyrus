/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import StaffMyAttendanceRoute from '../../app/staff/attendance';
import { api } from '../services/apiClient';

const { act, create } = require('react-test-renderer');
jest.mock('expo-router', () => ({ useRouter: () => ({}), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('../features/app-tour', () => ({ TourTarget: ({ children }: any) => children }));
jest.mock('../hooks/useEffectiveStaffId', () => ({ useEffectiveStaffId: () => ({ isViewingAsAdmin: true }) }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock('../services/apiClient', () => ({ api: { get: jest.fn() } }));
jest.mock('../components/StaffTodayAttendanceCard', () => () => null);
jest.mock('../components/StaffHeader', () => () => null);
jest.mock('../components/ViewAsBanner', () => () => null);

it('loads the full IST month in View As and keeps a midnight mark on its school date', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-30T18:35:00Z'));
  jest.mocked(api.get).mockResolvedValueOnce([{
    id: 1, attendance_date: '2026-12-01', status: 'present', marked_at: '2026-11-30T18:30:00Z',
  }]);
  let tree: any;
  try {
    await act(async () => { tree = create(<StaffMyAttendanceRoute />); });
    expect(api.get).toHaveBeenCalledWith('/attendance/staff/me', { from_date: '2026-12-01', to_date: '2026-12-31' });
    const labels = tree.root.findAllByType(Text).map((node: any) => [node.props.children].flat().join(''));
    expect(labels).toEqual(expect.arrayContaining(['Tuesday', 'Marked at 12:00 AM']));
  } finally {
    act(() => tree?.unmount());
    jest.restoreAllMocks();
  }
});
