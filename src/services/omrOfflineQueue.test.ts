import AsyncStorage from '@react-native-async-storage/async-storage';
import { omrService } from './omrService';
import { omrOfflineQueue } from './omrOfflineQueue';

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: () => () => {},
  fetch: async () => ({ isConnected: false, isInternetReachable: false }),
}));

jest.mock('./omrService', () => ({
  omrService: {
    queueIdentity: jest.fn(async () => ({ schoolId: 1, authUserId: 'teacher', contextId: 'class' })),
    batchSyncScans: jest.fn().mockResolvedValue({ success: true, data: [] }),
  },
}));

jest.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));

describe('omrOfflineQueue', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it('persists a captured sheet with a client scan id', async () => {
    const item = await omrOfflineQueue.enqueueScan({
      omrExamId: 'exam-1',
      sheetId: 'SHT-1',
      imageBase64: 'abc123',
    });
    expect(item.clientScanId).toBeTruthy();
    expect(await omrOfflineQueue.getQueueCount()).toBe(1);
    const queue = await omrOfflineQueue.getQueue();
    expect(queue[0].imageBase64).toBe('abc123');
  });

  const add = (n: number) =>
    omrOfflineQueue.enqueueScan({
      omrExamId: 'exam',
      clientScanId: 'id-' + n,
      batchId: 'batch-' + n,
      imageBase64: 'image-' + n,
    });
  const upload = omrService.batchSyncScans as jest.Mock;
  it('retains 26 captures and isolates a different staff context', async () => {
    await Promise.all(Array.from({ length: 26 }, (_, i) => add(i)));
    expect(await omrOfflineQueue.getQueueCount()).toBe(26);
    (omrService.queueIdentity as jest.Mock).mockResolvedValueOnce({
      authUserId: 'other',
      schoolId: 1,
      contextId: 'class',
    });
    expect(await omrOfflineQueue.getQueueCount()).toBe(0);
    expect((await omrOfflineQueue.getQueue()).some((r) => r.imageBase64 === 'image-0')).toBe(true);
  });
  it('retains missing, unrelated and negative receipts and reuses the original ID', async () => {
    await add(1);
    for (const data of [
      [],
      [{ clientScanId: 'id-2', scanId: 'other' }],
      [{ clientScanId: 'id-1', error: 'Key changed' }],
    ]) {
      upload.mockResolvedValueOnce({ success: true, data });
      expect(await omrOfflineQueue.syncQueue()).toEqual({ synced: 0, failed: 1 });
    }
    expect((await omrOfflineQueue.getQueue())[0]).toMatchObject({
      clientScanId: 'id-1',
      retryCount: 3,
      error: 'Key changed',
    });
    upload.mockResolvedValueOnce({ success: true, data: [{ clientScanId: 'id-1', scanId: 'ok' }] });
    expect(await omrOfflineQueue.syncQueue()).toEqual({ synced: 1, failed: 0 });
    expect(await omrOfflineQueue.getQueueCount()).toBe(0);
  });
  it('preserves concurrent capture and batch identity while sharing a single sync', async () => {
    await add(1);
    upload
      .mockImplementationOnce(async () => {
        await add(2);
        return { success: true, data: [{ clientScanId: 'id-1', scanId: 'one' }] };
      })
      .mockRejectedValueOnce(new Error('offline'));
    await Promise.all([omrOfflineQueue.syncQueue(), omrOfflineQueue.syncQueue()]);
    expect(upload.mock.calls.map(([item]) => item.batch_id)).toEqual(['batch-1', 'batch-2']);
    expect((await omrOfflineQueue.getQueue()).map((i) => i.clientScanId)).toEqual(['id-2']);
  });
});
