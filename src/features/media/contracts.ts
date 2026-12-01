import { z } from 'zod';
export const tokenSchema = z.string().regex(/^qr_[A-Za-z0-9_-]{43}$/);
export const playbackSchema = z.object({ resourceId: z.uuid(), sourceVersionId: z.uuid(), qrId: z.uuid(), sessionId: z.uuid(), title: z.string(), subtitle: z.string().nullable(), duration: z.number().nullable(), provider: z.enum(['youtube', 'nexsyrus_cdn', 'external_secure', 'hls']), playbackMode: z.enum(['youtube', 'mp4', 'hls']), playbackAuthorization: z.object({ provider: z.string(), playbackMode: z.string(), videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/).optional(), url: z.url().optional(), expiresAt: z.string().nullable() }), progress: z.object({ positionSeconds: z.number(), watchedSeconds: z.number(), completionPercentage: z.number() }), metadata: z.object({ origin: z.string(), language: z.string(), curriculum: z.array(z.object({ lesson: z.string(), chapter: z.string(), grade: z.string(), subject: z.string() })).optional() }) });
export type MediaPlaybackDescriptor = z.infer<typeof playbackSchema>;
export type MediaEvent = 'media_opened' | 'playback_started' | 'playback_paused' | 'playback_resumed' | 'playback_seeked' | 'playback_completed' | 'playback_failed' | 'progress';
export function extractMediaToken(raw: string, host = process.env.EXPO_PUBLIC_MEDIA_LINK_HOST || 'learn.nexsyrus.com'): string {
    const url = new URL(raw);
    if (url.username || url.password || url.search || url.hash)
        throw Error("This isn't a NEX MAXX learning code.");
    const valid = (url.protocol === 'https:' && url.hostname === host && !url.port) || (url.protocol === 'schoolims:' && (url.hostname === 'q' || !url.hostname));
    if (!valid)
        throw Error("This isn't a NEX MAXX learning code.");
    const match = (url.protocol === 'schoolims:' && url.hostname === 'q' ? '/q' + url.pathname : url.pathname).match(/^\/q\/(qr_[A-Za-z0-9_-]{43})$/);
    if (!match)
        throw Error("This isn't a NEX MAXX learning code.");
    return tokenSchema.parse(match[1]);
}
export const mediaError = (code?: string) => ({ INVALID_QR: "This isn't a NEX MAXX learning code.", RESOURCE_REVOKED: 'This learning resource is no longer available.', RESOURCE_UNAVAILABLE: 'This learning resource is temporarily unavailable.', NO_ACCESS: "This resource isn't available for your account.", RESOURCE_REPLACED: 'This video has been updated. Reopen the learning code.', SESSION_EXPIRED: 'Reopen this learning code to continue.' }[code || ''] || 'Connection interrupted. Retry when you are online.');
