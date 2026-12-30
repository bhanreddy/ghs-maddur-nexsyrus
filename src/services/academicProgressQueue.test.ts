import AsyncStorage from '@react-native-async-storage/async-storage';
import { academicProgressQueue as queue } from './academicProgressQueue';
import { AcademicPlannerService } from './academicPlannerService';

let mockUser = 'teacher-a';
let mockContext = 'staff-a';
jest.mock('./supabaseConfig', () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session: mockUser ? { user: { id: mockUser } } : null } }),
} } }));
jest.mock('./activeContextStore', () => ({ getActiveContextId: async () => mockContext }));
jest.mock('./deviceId', () => ({ getOrCreateDeviceId: async () => 'test-device' }));
jest.mock('./academicPlannerService', () => ({ AcademicPlannerService: { recordProgress: jest.fn() } }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: async () => ({ isConnected: true }) }));
jest.mock('../constants/school', () => ({ SCHOOL_ID: 1 }));

const payload = { planId: 'one', planItemId: 'two', action: 'MARK_COMPLETED' as const };
const record = AcademicPlannerService.recordProgress as jest.Mock;
beforeEach(async () => {
  mockUser = 'teacher-a';
  mockContext = 'staff-a';
  await AsyncStorage.clear();
  record.mockReset();
});

test('school, user and active context own pending progress and unowned legacy data is never replayed', async () => {
  const key = 'SCHOOLIMS_ACADEMIC_PROGRESS_QUEUE';
  await AsyncStorage.setItem(key, JSON.stringify([payload]));
  const item = await queue.enqueue(payload);
  mockUser = 'teacher-b';
  await queue.flush();
  expect(await queue.list()).toEqual([]);
  mockUser = 'teacher-a';
  mockContext = 'staff-b';
  await queue.flush();
  expect(record).not.toHaveBeenCalled();
  mockContext = 'staff-a';
  await Promise.all([queue.flush(), queue.flush()]);
  expect(record).toHaveBeenCalledTimes(1);
  expect(record).toHaveBeenCalledWith('one', expect.objectContaining({
    plan_item_id: 'two', status: 'COMPLETED', client_timestamp: item.clientTimestamp,
  }), { authUserId: 'teacher-a', contextId: 'staff-a' });
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify([payload]));
  expect(await queue.list()).toEqual([]);
});

test('a failed write remains pending and an unauthenticated device cannot claim it', async () => {
  record.mockRejectedValueOnce(new Error('connection lost'));
  const item = await queue.enqueue(payload);
  await queue.flush();
  expect(await queue.list()).toEqual([item]);
  mockUser = '';
  await expect(queue.enqueue(payload)).rejects.toThrow('Sign in');
  await queue.flush();
  expect(record).toHaveBeenCalledTimes(1);
});
