import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { AcademicPlannerService } from './academicPlannerService';
import { getOrCreateDeviceId } from './deviceId';

import { SCHOOL_ID } from '../constants/school';
import { getActiveContextId } from './activeContextStore';
import { supabase } from './supabaseConfig';

// Legacy entries have no owner. Keep them intact and never replay them under another login.
async function owner() {
  const authUserId = (await supabase.auth.getSession()).data.session?.user.id;
  if (!authUserId) return null;
  const contextId = await getActiveContextId();
  return { key: `SCHOOLIMS_ACADEMIC_PROGRESS_QUEUE:${SCHOOL_ID}:${authUserId}:${contextId ?? 'self'}`,
    identity: { authUserId, contextId } };
}

let pending = Promise.resolve();
function serialize<T>(operation: () => Promise<T>) {
  const result = pending.then(operation);
  pending = result.then(() => {}, () => {});
  return result;
}

async function read(key: string): Promise<AcademicProgressQueueItem[]> {
  const raw = await AsyncStorage.getItem(key);
  const items = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(items)) throw new Error('Could not read pending progress.');
  return items;
}

export interface AcademicProgressQueueItem {
  action: 'MARK_COMPLETED' | 'PARTIALLY_COMPLETED' | 'CONTINUE_NEXT_PERIOD' | 'SKIPPED';
  planId: string;
  planItemId: string;
  clientTimestamp: string;
  deviceId: string;
  notes?: string;
  syncStatus: 'PENDING' | 'SYNCING';
}

export const academicProgressQueue = {
  async enqueue(item: Omit<AcademicProgressQueueItem, 'clientTimestamp' | 'deviceId' | 'syncStatus'>) {
    const scope = await owner();
    if (!scope) throw new Error('Sign in to save progress.');
    const queued: AcademicProgressQueueItem = {
      ...item,
      clientTimestamp: new Date().toISOString(),
      deviceId: await getOrCreateDeviceId(),
      syncStatus: 'PENDING',
    };
    return serialize(async () => {
      const existing = await read(scope.key);
      existing.push(queued);
      await AsyncStorage.setItem(scope.key, JSON.stringify(existing));
      return queued;
    });
  },

  async list() {
    const scope = await owner();
    return scope ? read(scope.key) : [];
  },

  async flush() {
    const scope = await owner();
    if (!scope || !(await NetInfo.fetch()).isConnected) return;
    return serialize(async () => {
      const items = await read(scope.key);
      while (items.length) {
        const item = items[0];
        try {
          await AcademicPlannerService.recordProgress(item.planId, {
            plan_item_id: item.planItemId,
            status: item.action === 'MARK_COMPLETED' ? 'COMPLETED' : item.action,
            notes: item.notes,
            source: 'OFFLINE_SYNC',
            client_timestamp: item.clientTimestamp,
          }, scope.identity);
        } catch {
          return;
        }
        items.shift();
        await AsyncStorage.setItem(scope.key, JSON.stringify(items));
      }
    });
  },
};
