import AsyncStorage from '@react-native-async-storage/async-storage';
import { enqueueMediaEvent, flushMediaEvents, setPendingMedia, consumePendingMedia } from './client';
import { getVideoProgress, upsertVideoProgress } from '../../utils/lmsVideoProgress';
import type { MediaPlaybackDescriptor } from './contracts';
import { api } from '../../services/apiClient';
jest.mock('../../services/activeContextStore', () => ({ getActiveContextId: jest.fn(async () => null) }));
jest.mock('../../services/apiClient', () => ({ api: { post: jest.fn(), get: jest.fn(), patch: jest.fn() } }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(Math.random()).slice(2, 14).padEnd(12, '0')}`,
}));
const descriptor = { sessionId: '11111111-1111-4111-8111-111111111111' } as MediaPlaybackDescriptor;
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
test('pending book identity survives login and is consumed once', async () => {
  const token = 'qr_' + 'a'.repeat(43);
  await setPendingMedia(token);
  expect(await consumePendingMedia()).toBe(token);
  expect(await consumePendingMedia()).toBeNull();
});
test('offline queue preserves event id and retries once without crossing accounts', async () => {
  (api.patch as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ accepted: true });
  await enqueueMediaEvent('learner-a', descriptor, 'playback_started', 42, 42);
  await flushMediaEvents('learner-a');
  expect(JSON.parse((await AsyncStorage.getItem('nexmaxx_media_events:learner-a'))!).length).toBe(1);
  const first = (api.patch as jest.Mock).mock.calls[0][1];
  await flushMediaEvents('learner-b');
  expect(api.patch).toHaveBeenCalledTimes(1);
  await flushMediaEvents('learner-a');
  expect((api.patch as jest.Mock).mock.calls[1][1].eventId).toBe(first.eventId);
  expect(await AsyncStorage.getItem('nexmaxx_media_events:learner-a')).toBe('[]');
});
test('progress coalesces while playback and pause remain separate events', async () => {
  await enqueueMediaEvent('learner-a', descriptor, 'playback_started', 0, 0);
  await Promise.all([
    enqueueMediaEvent('learner-a', descriptor, 'progress', 20, 20),
    enqueueMediaEvent('learner-a', descriptor, 'progress', 42, 42),
    enqueueMediaEvent('learner-a', descriptor, 'playback_paused', 42, 42),
  ]);
  const queue = JSON.parse((await AsyncStorage.getItem('nexmaxx_media_events:learner-a'))!);
  expect(queue.map((e: { event: string }) => e.event)).toEqual([
    'playback_started',
    'progress',
    'playback_paused',
  ]);
  expect(queue[1].positionSeconds).toBe(42);
});
test('local resume survives restart and isolates user and source revision', async () => {
  const materialId = 'media:account-a:source-v1';
  await upsertVideoProgress({
    materialId,
    maxWatchedTime: 42,
    lastPositionSeconds: 41,
    watchedSeconds: 42,
    duration: 100,
    completed: false,
    viewCounted: false,
  });
  expect((await getVideoProgress(materialId))?.lastPositionSeconds).toBe(41);
  expect(await getVideoProgress('media:account-b:source-v1')).toBeNull();
  expect(await getVideoProgress('media:account-a:source-v2')).toBeNull();
});
test('queue transport freezes the original account and retains events across identity change', async () => {
  (api.patch as jest.Mock).mockRejectedValue(new Error('Tracking identity changed'));
  await enqueueMediaEvent('learner-a', descriptor, 'progress', 42, 42);
  await flushMediaEvents('learner-a');
  expect((api.patch as jest.Mock).mock.calls[0][2].transportIdentity).toEqual({
    authUserId: 'learner-a',
    contextId: null,
  });
  expect(JSON.parse((await AsyncStorage.getItem('nexmaxx_media_events:learner-a'))!).length).toBe(1);
});

test('obsolete SmartQR events are discarded across account switches', async () => {
  const { getActiveContextId } = jest.requireMock('../../services/activeContextStore');
  const patch = api.patch as jest.Mock;
  patch.mockResolvedValue({ accepted: true });
  await AsyncStorage.setItem(
    'nexmaxx_media_events:parent',
    JSON.stringify([{ smart: true, sessionId: 'old', contextId: 'first' }]),
  );
  getActiveContextId.mockResolvedValue('second');
  await flushMediaEvents('parent');
  expect(patch).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('nexmaxx_media_events:parent')).toBe('[]');
});
