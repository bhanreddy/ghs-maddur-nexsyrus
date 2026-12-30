import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Files from 'expo-file-system/legacy';
import { omrService, type QueueIdentity } from './omrService';

const LEGACY = '@schoolims_omr_offline_queue_v1';
export const ownerKey = (who: QueueIdentity) =>
  encodeURIComponent(JSON.stringify([who.schoolId, who.authUserId, who.contextId]));
const prefix = (who: QueueIdentity) => '@omr:v2:' + ownerKey(who) + ':';
const photoFile = (key: string) =>
  Files.documentDirectory ? Files.documentDirectory + 'omr-' + encodeURIComponent(key) + '.jpg' : null;

export interface PendingSheet {
  clientScanId: string;
  omrExamId: string;
  sheetId?: string;
  batchId?: string;
  keyId?: string;
  keyVersion?: number;
  roll?: number;
  section?: string;
  score?: number;
  maximum?: number;
  flags?: number[];
  readings?: {
    questionNumber: number;
    detectedOption: string;
    allOptions: Record<string, { fillRatio: number }>;
  }[];
  note?: string;
  timestamp: string;
  retryCount: number;
  error?: string;
}
export type QueuedOmrScan = PendingSheet & { imageBase64: string };
type Capture = Omit<QueuedOmrScan, 'clientScanId' | 'timestamp' | 'retryCount'> & { clientScanId?: string };

export function newClientScanId() {
  return `omr_${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
}

// Each photo is durable before its index becomes visible. Sync removes only acknowledged IDs.
// Use separate files on native platforms so photos do not consume the Android preferences database.
class OmrOfflineQueueManager {
  private listeners = new Set<(count: number) => void>();
  private flights = new Map<string, Promise<{ synced: number; failed: number }>>();
  constructor() {
    NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false)
        void this.syncQueue().catch(() => {
          /* Retry from the authenticated scanner. */
        });
    });
  }

  addListener(cb: (count: number) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private async notify() {
    const count = await this.getQueueCount();
    this.listeners.forEach((cb) => cb(count));
  }

  async legacyCount() {
    const raw = await AsyncStorage.getItem(LEGACY);
    return raw ? JSON.parse(raw).length : 0;
  }

  async pending(who?: QueueIdentity): Promise<PendingSheet[]> {
    const start = prefix(who || (await omrService.queueIdentity()));
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(start));
    if (!keys.length) return [];
    return (await AsyncStorage.multiGet(keys))
      .flatMap(([, value]) => (value ? [JSON.parse(value) as PendingSheet] : []))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  async photo(id: string, who?: QueueIdentity) {
    const key = prefix(who || (await omrService.queueIdentity())) + id;
    const path = photoFile(key);
    const data = path
      ? await Files.readAsStringAsync(path, { encoding: Files.EncodingType.Base64 })
      : await AsyncStorage.getItem('photo:' + key);
    if (!data) throw new Error('Saved photo missing. Review this entry and recapture the original.');
    return data;
  }

  async getQueue() {
    const who = await omrService.queueIdentity();
    return Promise.all(
      (await this.pending(who)).map(async (row) => ({
        ...row,
        imageBase64: await this.photo(row.clientScanId, who),
      })),
    );
  }

  async getQueueCount() {
    return (await this.pending()).length;
  }

  async enqueueScan(capture: Capture, owner?: QueueIdentity): Promise<QueuedOmrScan> {
    const who = owner || (await omrService.queueIdentity());
    const { imageBase64, ...fields } = capture;
    if (!imageBase64) throw new Error('Missing capture. Retake this sheet.');
    const row: PendingSheet = {
      ...fields,
      clientScanId: fields.clientScanId || newClientScanId(),
      timestamp: new Date().toISOString(),
      retryCount: 0,
    };
    const key = prefix(who) + row.clientScanId;
    if (await AsyncStorage.getItem(key)) throw new Error('This capture is already saved.');
    const path = photoFile(key);
    if (path) await Files.writeAsStringAsync(path, imageBase64, { encoding: Files.EncodingType.Base64 });
    else await AsyncStorage.setItem('photo:' + key, imageBase64);
    await AsyncStorage.setItem(key, JSON.stringify(row));
    void this.notify().catch(() => {});
    if (!row.error)
      void NetInfo.fetch()
        .then((state) =>
          state.isConnected && state.isInternetReachable !== false ? this.syncQueue() : undefined,
        )
        .catch(() => {});
    return { ...row, imageBase64 };
  }

  private async remove(who: QueueIdentity, id: string) {
    const key = prefix(who) + id;
    const path = photoFile(key);
    await AsyncStorage.removeItem(key);
    if (path) await Files.deleteAsync(path, { idempotent: true });
    else await AsyncStorage.removeItem('photo:' + key);
  }

  async discard(id: string) {
    const who = await omrService.queueIdentity();
    if (this.flights.has(prefix(who))) throw new Error('Wait for synchronization to finish.');
    await this.remove(who, id);
    await this.notify();
  }

  async syncQueue() {
    const who = await omrService.queueIdentity();
    const scope = prefix(who);
    const active = this.flights.get(scope);
    if (active) return active;
    const task = this.upload(who).finally(() => this.flights.delete(scope));
    this.flights.set(scope, task);
    return task;
  }

  private async upload(who: QueueIdentity) {
    let synced = 0,
      failed = 0;
    const attempted = new Set<string>();
    for (;;) {
      const rows = (await this.pending(who)).filter((row) => !attempted.has(row.clientScanId));
      if (!rows.length) break;
      for (const row of rows) {
        const id = row.clientScanId;
        attempted.add(id);
        try {
          const response = await omrService.batchSyncScans(
            {
              omr_exam_id: row.omrExamId,
              batch_id: row.batchId,
              scans: [
                {
                  client_scan_id: id,
                  sheet_id: row.sheetId,
                  answer_key_id: row.keyId,
                  imageBase64: await this.photo(id, who),
                },
              ],
            },
            who,
          );
          const receipt = response.data?.find((item) => item.clientScanId === id);
          if (!response.success || !receipt?.scanId || receipt.error)
            throw new Error(receipt?.error || 'No matching server receipt. Retry sync.');
        } catch (error: any) {
          await AsyncStorage.setItem(
            prefix(who) + id,
            JSON.stringify({ ...row, retryCount: row.retryCount + 1, error: error.message }),
          );
          failed++;
          continue;
        }
        await this.remove(who, id);
        synced++;
      }
    }
    await this.notify();
    return { synced, failed };
  }
}
export const omrOfflineQueue = new OmrOfflineQueueManager();
