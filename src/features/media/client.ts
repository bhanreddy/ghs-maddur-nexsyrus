import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from '../../services/apiClient';
import { getActiveContextId } from '../../services/activeContextStore';
import { playbackSchema, type MediaPlaybackDescriptor, type MediaEvent, tokenSchema } from './contracts';
export const PENDING_MEDIA_KEY = 'nexmaxx_pending_media_qr';
export const setPendingMedia = (token: string) => AsyncStorage.setItem(PENDING_MEDIA_KEY, tokenSchema.parse(token));
export async function consumePendingMedia() { const token = await AsyncStorage.getItem(PENDING_MEDIA_KEY); if (token) {
    await AsyncStorage.removeItem(PENDING_MEDIA_KEY);
    return tokenSchema.safeParse(token).success ? token : null;
} return null; }
export async function resolveMedia(token: string, scanContext: 'camera' | 'deep-link' = 'deep-link') { const response = await api.post<unknown>('/media/qr/resolve', { token: tokenSchema.parse(token), platform: Platform.OS, appVersion: Constants.expoConfig?.version || 'unknown', scanContext }, { silent: true }); return playbackSchema.parse(response); }
export async function refreshMedia(id: string) { const response = await api.get<unknown>(`/media/playback/session/${id}`, undefined, { silent: true }); return playbackSchema.parse(response); }
interface Queued {
    sessionId: string;
    eventId: string;
    event: MediaEvent;
    positionSeconds: number;
    watchedSeconds: number;
}
const key = (account: string) => `nexmaxx_media_events:${account}`;
const locks = new Map<string, Promise<void>>();
export function enqueueMediaEvent(account: string, d: MediaPlaybackDescriptor, event: MediaEvent, position: number, watched: number): Promise<void> {
    const next = (locks.get(account) || Promise.resolve()).catch(() => { }).then(async () => {
        const existing = JSON.parse(await AsyncStorage.getItem(key(account)) || '[]') as Queued[];
        const item = { sessionId: d.sessionId, eventId: Crypto.randomUUID(), event, positionSeconds: Math.max(0, position), watchedSeconds: Math.max(0, watched) };
        const compact = event === 'progress' ? existing.filter(e => e.event !== 'progress' || e.sessionId !== d.sessionId) : existing;
        compact.push(item);
        await AsyncStorage.setItem(key(account), JSON.stringify(compact.slice(-100)));
    });
    locks.set(account, next);
    return next;
}
export async function flushMediaEvents(account: string) {
    const next = (locks.get(account) || Promise.resolve()).catch(() => { }).then(async () => { const queue = JSON.parse(await AsyncStorage.getItem(key(account)) || '[]') as Queued[]; while (queue.length) {
        const { sessionId, ...body } = queue[0];
        try {
            await api.patch(`/media/playback/session/${sessionId}`, body, { silent: true, transportIdentity: { authUserId: account, contextId: await getActiveContextId() } });
            queue.shift();
            await AsyncStorage.setItem(key(account), JSON.stringify(queue));
        }
        catch (e) {
            const status = (e as {
                status?: number;
            }).status;
            if (status && [403, 404, 409, 410].includes(status)) {
                queue.shift();
                await AsyncStorage.setItem(key(account), JSON.stringify(queue));
                continue;
            }
            break;
        }
    } });
    locks.set(account, next);
    await next;
}
