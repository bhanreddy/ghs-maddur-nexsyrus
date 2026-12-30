import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';
import { syncReading } from '../../media/scannerSession';
import { summarySchema, type ReadingIdentity, type ReadingSummary } from './reading';

const envelope = z.strictObject({ sessionId: z.uuid(), summary: summarySchema });
const queue = z.array(envelope).max(6);
const lifetime = 7 * 86400000;
let pending: Promise<unknown> = Promise.resolve();

function serial<T>(work: () => Promise<T>) {
  const job = pending.then(work, work);
  pending = job;
  return job;
}

// Only receipts are durable. Never put a grant, phrase, recording or transcript here.
export function readingQueue(identity: ReadingIdentity) {
  const { authUserId, contextId, schoolId, child } = identity;
  const key = ['nexy1', schoolId, authUserId, child].join('.');
  const read = async () => {
    const raw = await SecureStore.getItemAsync(key);
    return queue
      .parse(JSON.parse(raw || '[]'))
      .filter((e) => Date.now() - Date.parse(e.summary.endedAt) < lifetime);
  };
  const write = async (items: z.infer<typeof queue>) => {
    if (!items.length) return SecureStore.deleteItemAsync(key);
    await SecureStore.setItemAsync(key, JSON.stringify(items), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  };
  return {
    clear: () => serial(() => SecureStore.deleteItemAsync(key)),
    enqueue: (sessionId: string, summaries: ReadingSummary[]) =>
      serial(async () => {
        const next = await read();
        for (const summary of summaries) {
          const item = envelope.parse({ sessionId, summary });
          if (!next.some((e) => e.summary.attempt === summary.attempt)) next.push(item);
        }
        if (next.length > 6) throw Error('Sync pending practice before saving more.');
        await write(next);
      }),
    flush: () =>
      serial(async () => {
        const items = await read();
        while (items.length) {
          const { sessionId, summary } = items[0];
          try {
            await syncReading({ authUserId, contextId }, sessionId, summary);
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            if (!status || ![403, 409, 410, 422].includes(status)) return 'pending';
            items.shift();
            await write(items);
            return 'denied';
          }
          items.shift();
          await write(items);
        }
        await SecureStore.deleteItemAsync(key);
        return 'saved';
      }),
  };
}
