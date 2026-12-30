import { z } from 'zod';
export const tokenSchema = z
  .string()
  .length(46)
  .regex(/^qr_[A-Za-z0-9_-]{43}$/);
// This parser is only used by the live camera. The server verifies exact legacy aliases against the registry.
export function cameraPayload(raw: string, mode = process.env.EXPO_PUBLIC_SMARTQR_ENV || 'production') {
  const prefix = mode === 'production' ? 'P' : mode === 'staging' ? 'S' : mode === 'proof' ? 'T' : '';
  if (!prefix) throw Error('Invalid environment');
  if (raw.length === 39 && /^SIMS1[PSTR]-[0-9A-F]{32}$/.test(raw) && (raw[5] === prefix || raw[5] === 'R'))
    return raw;
  const legacy = 'https://' + (process.env.EXPO_PUBLIC_MEDIA_LINK_HOST || 'learn.nexsyrus.com') + '/q/';
  const code = raw.slice(legacy.length);
  if (
    raw.startsWith(legacy) &&
    code.length === 15 &&
    /^NX-[PT]-[A-HJ-NP-Z2-9]{10}$/.test(code) &&
    code[3] === (prefix === 'P' ? 'P' : 'T')
  )
    return raw;
  if (raw.startsWith('SIMS') || raw.includes('/q/NX-')) throw Error('Invalid protected identity');
  return null;
}
export const playbackSchema = z.object({
  smart: z.literal(false).optional(),
  learnerId: z.uuid().optional(),
  version: z.number().optional(),
  resourceId: z.uuid(),
  sourceVersionId: z.uuid(),
  qrId: z.uuid(),
  sessionId: z.uuid(),
  title: z.string(),
  subtitle: z.string().nullable(),
  duration: z.number().nullable(),
  provider: z.enum(['youtube', 'nexsyrus_cdn', 'external_secure', 'hls']),
  playbackMode: z.enum(['youtube', 'mp4', 'hls']),
  playbackAuthorization: z.object({
    provider: z.string(),
    playbackMode: z.string(),
    videoId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{11}$/)
      .optional(),
    url: z.url().optional(),
    expiresAt: z.string().nullable(),
  }),
  progress: z.object({
    positionSeconds: z.number(),
    watchedSeconds: z.number(),
    completionPercentage: z.number(),
  }),
  metadata: z.object({
    origin: z.string(),
    language: z.string(),
    curriculum: z
      .array(z.object({ lesson: z.string(), chapter: z.string(), grade: z.string(), subject: z.string() }))
      .optional(),
  }),
});
export type MediaPlaybackDescriptor = z.infer<typeof playbackSchema>;
export type MediaEvent =
  | 'media_opened'
  | 'playback_started'
  | 'playback_paused'
  | 'playback_resumed'
  | 'playback_seeked'
  | 'playback_completed'
  | 'playback_failed'
  | 'progress';
export function extractMediaToken(
  raw: string,
  host = process.env.EXPO_PUBLIC_MEDIA_LINK_HOST || 'learn.nexsyrus.com',
): string {
  // Compare the exact serialized path before URL normalization can hide traversal or query delimiters.
  const prefix = 'https://' + host + '/q/';
  if (raw.startsWith(prefix)) return tokenSchema.parse(raw.slice(prefix.length));
  if (!/^schoolims:\/\/\/?q\/qr_[A-Za-z0-9_-]{43}$/.test(raw)) throw Error('Invalid learning code');
  return tokenSchema.parse(raw.split('/').pop());
}
export const mediaError = (code?: string) =>
  ({
    FEATURE_DISABLED: 'Video lessons are disabled for your school.',
    FORBIDDEN: 'You do not have access to video lessons.',
    SOURCE_UNAVAILABLE: 'This video is unavailable. Ask your school to check the page.',
    INVALID_QR: "This isn't a NEX MAXX learning code.",
    RESOURCE_REVOKED: 'This learning resource is no longer available.',
    RESOURCE_UNAVAILABLE: 'This learning resource is temporarily unavailable.',
    NO_ACCESS: "This resource isn't available for your account.",
    RESOURCE_REPLACED: 'This video has been updated. Reopen the learning code.',
    SESSION_EXPIRED: 'Reopen this learning code to continue.',
  })[code || ''] || 'Connection interrupted. Retry when you are online.';
