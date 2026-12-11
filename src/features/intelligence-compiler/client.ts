import * as Crypto from 'expo-crypto';
import { z } from 'zod';
import { apiClient, type APIOptions } from '../../services/apiClient';
import { getActiveContextId } from '../../services/activeContextStore';

import { capabilities, conversation, replySchema, reportsV2, type Locale } from './wireSchema';
export { replySchema, localeSchema } from './wireSchema';
export type { Reply, Conversation, Locale } from './wireSchema';

const prefix = '/intelligence';
const teluguVoiceReply = z.object({ transcript: z.string().trim().min(1).max(300), locale: z.literal('te-IN') });

export async function compilerClient(authUserId: string) {
  const options: APIOptions = {
    silent: true, timeoutMs: 12_000, headers: { Accept: reportsV2 },
    transportIdentity: { authUserId, contextId: await getActiveContextId() },
  };
  return {
    capabilities: async () => capabilities.parse(await apiClient.get(`${prefix}/capabilities`, undefined, options)),
    list: async () => z.object({ items: z.array(conversation).max(10) }).parse(await apiClient.get(`${prefix}/conversations`, undefined, options)).items,
    create: async () => conversation.parse(await apiClient.post(`${prefix}/conversations`, {}, options)),
    remove: async (id: string) => apiClient.delete(`${prefix}/conversations/${z.uuid().parse(id)}`, options),
    feedback: async (conversation_id: string, message_id: string, rating: 'helpful' | 'unhelpful') =>
      apiClient.post(`${prefix}/feedback`, { conversation_id, message_id, rating }, options),
    ask: async (text: string, conversation_id: string, locale?: Locale) =>
      replySchema.parse(await apiClient.post(`${prefix}/query`, { text, conversation_id, locale }, {
        ...options, headers: { ...options.headers, 'Idempotency-Key': Crypto.randomUUID() },
      })),
    transcribeTelugu: async (uri: string, requestId: string, signal: AbortSignal) => {
      const audio = new FormData();
      audio.append('audio', { uri, type: 'audio/wav', name: 'copilot.wav' } as unknown as Blob);
      return teluguVoiceReply.parse(await apiClient.uploadFormData(`${prefix}/voice/transcribe`, audio, {
        ...options, timeoutMs: 20_000, signal, retryRateLimit: false,
        headers: { ...options.headers, 'Idempotency-Key': requestId },
      })).transcript;
    },
  };
}
