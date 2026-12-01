/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { useSelfAttendance } from './useSelfAttendance';
import { staffAttendanceV2Client as client } from '../services/staffAttendanceV2Client';
import { acquireAttendanceLocation } from '../services/attendanceLocation';
const { create, act } = require('react-test-renderer');
let mockUser: any;
let mockBackground: (state: string) => void;
jest.mock('../services/activeContextStore', () => ({ getActiveContextId: jest.fn(async () => null) }));
jest.mock('./useAuth', () => ({ useAuth: () => ({ user: mockUser }), getAuthSessionSnapshot: () => ({ validatedUser: mockUser }) }));
jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => void) => { require('react').useEffect(callback, [callback]); } }));
jest.mock('../services/staffAttendanceV2Client', () => ({ staffAttendanceV2Client: { getTodayStatus: jest.fn(), getPendingRequest: jest.fn(), performAttendanceAction: jest.fn(), registerThisDevice: jest.fn() }, locationPolicyForStatus: () => null }));
jest.mock('../services/attendanceLocation', () => ({ inspectAttendanceLocation: jest.fn(async () => 'idle'), acquireAttendanceLocation: jest.fn(), assessAttendanceLocation: jest.fn() }));
jest.mock('../utils/haptics', () => ({ impactAsync: jest.fn(async () => {}), notificationAsync: jest.fn(async () => {}), ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Success: 'success' } }));
let output: ReturnType<typeof useSelfAttendance>, tree: any;
const succeeded = jest.fn();
function Harness() { output = useSelfAttendance(true, succeeded); return null; }
beforeEach(async () => {
  jest.resetAllMocks();
  mockUser = { userId: 'u1', schoolId: 12, personId: 'p1', accountStatus: 'active', role: { code: 'staff' }, roles: ['staff'] };
  jest.mocked(client.getTodayStatus).mockResolvedValue({ attendance_date: '2026-11-17', can_check_in: true, last_updated_at: '2026-11-17T00:00:00Z' } as any);
  jest.mocked(client.getPendingRequest).mockResolvedValue(null);
  const { AppState, Platform } = require('react-native');
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event: any, listener: any) => { mockBackground = listener; return { remove: jest.fn() }; });
  const haptics = require('../utils/haptics'); haptics.impactAsync.mockResolvedValue(undefined); haptics.notificationAsync.mockResolvedValue(undefined);
  await act(async () => { tree = create(<Harness />); });
});
afterEach(() => { act(() => tree?.unmount()); jest.restoreAllMocks(); });
it('serializes taps and never announces success before server confirmation', async () => {
  let finish!: (value: any) => void;
  jest.mocked(client.performAttendanceAction).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  let first!: Promise<void>;
  await act(async () => { first = output.act('check_in'); void output.act('check_in'); });
  expect(client.performAttendanceAction).toHaveBeenCalledTimes(1);
  expect(output.success).toBe(''); expect(succeeded).not.toHaveBeenCalled();
  await act(async () => { finish({ success: true, action: 'check_in', summary: { checkInTime: '2026-11-17T03:00:00Z' } }); await first; });
  expect(output.success).toContain('school has confirmed'); expect(succeeded).toHaveBeenCalledTimes(1);
});
it('retains confirmation pending after a timeout instead of reporting an offline success', async () => {
  jest.mocked(client.performAttendanceAction).mockRejectedValue(new Error('Network timeout'));
  jest.mocked(client.getPendingRequest).mockResolvedValue({ payload: { action: 'check_in' } } as any);
  await act(async () => { await output.act('check_in'); });
  expect(output.pendingAction).toBe('check_in'); expect(output.error).toContain('Confirmation pending'); expect(output.success).toBe('');
});
it('does not publish a receipt into a different account after an account switch', async () => {
  let finish!: (value: any) => void;
  jest.mocked(client.performAttendanceAction).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  let first!: Promise<void>;
  await act(async () => { first = output.act('check_in'); });
  mockUser = { ...mockUser, userId: 'u2', personId: 'p2' };
  await act(async () => { tree.update(<Harness />); });
  await act(async () => { finish({ success: true, action: 'check_in', summary: {} }); await first; });
  expect(output.success).toBe(''); expect(succeeded).not.toHaveBeenCalled(); expect(output.pendingAction).toBeNull();
});
it('aborts the native location watch when the application goes into the background', async () => {
  let captured: AbortSignal | undefined;
  jest.mocked(acquireAttendanceLocation).mockImplementation(async options => {
    captured = options?.signal;
    return new Promise((_resolve, reject) => captured?.addEventListener('abort', () => reject(new Error('cancelled'))));
  });
  let locating!: Promise<void>;
  act(() => { locating = output.locate(); });
  expect(captured?.aborted).toBe(false);
  await act(async () => { mockBackground('background'); await locating; });
  expect(captured?.aborted).toBe(true);
});
