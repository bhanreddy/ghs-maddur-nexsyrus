import { readingGrant, summarySchema, type ReadingSummary } from '../fluency/application/reading';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { integrity } from '../../../modules/smartqr-integrity';
import { api } from '../../services/apiClient';
import type { MediaEvent } from './contracts';

const root = '/media/smartqr';
const grant = z.strictObject({
  state: z.literal('ready'),
  sessionId: z.uuid(),
  expires_at: z.iso.datetime(),
  placement: z.uuid(),
  source: z.uuid(),
  title: z.string(),
  version: z.number().int(),
  position: z.number(),
  watched: z.number(),
  review: z.boolean(),
});
const link = z.discriminatedUnion('provider', [
  z.strictObject({
    provider: z.literal('youtube'),
    videoId: z
      .string()
      .length(11)
      .regex(/^[\w-]+$/),
  }),
  z.strictObject({
    provider: z.literal('direct_url'),
    url: z
      .string()
      .max(8192)
      .regex(/^https:\/\/[a-z0-9.-]+\.[a-z0-9-]+(?::\d+)?[/?][^\s<>\\]*$/i),
    playbackMode: z.enum(['mp4', 'hls', 'dash']),
  }),
]);
const linkedGrant = grant.extend({ link, start: z.number().int().nonnegative() });
const challenge = z.strictObject({
  id: z.uuid(),
  context: z.string().length(64),
  expires_at: z.iso.datetime(),
});
const lessonGrant = z
  .strictObject({
    state: z.literal('lesson'),
    kind: z.literal('LEARNING_ACTIVITY'),
    subject: z.string().default('eng'),
    subjectLabel: z.string().default('English'),
    sessionId: z.uuid(),
    expires_at: z.iso.datetime(),
    review: z.boolean(),
    child: z.uuid().nullable(),
    placement: z.uuid(),
    version: z.int().positive(),
    title: z.string(),
    instruction: z.string(),
    first: z.string().nullable(),
    layout: z.enum(['cards', 'grid', 'page', 'steps']),
    accent: z.enum(['ink', 'wine', 'pine', 'violet']),
    typography: z.enum(['rounded', 'serif', 'large']),
    background: z.enum(['paper', 'sky', 'mint', 'white']),
    elements: z
      .array(
        z.strictObject({
          id: z.string(),
          type: z.enum([
            'video',
            'reading',
            'audio',
            'image',
            'text',
            'story',
            'vocabulary',
            'practice',
            'quiz',
            'model3d',
            'match',
            'sequence',
          ]),
          title: z.string(),
          icon: z.string(),
          done: z.boolean(),
        }),
      )
      .min(1)
      .max(24),
  })
  .refine((g) => g.review === (g.child === null) && Date.parse(g.expires_at) > Date.now());
export type LessonGrant = z.infer<typeof lessonGrant>;
const card = z.strictObject({ id: z.string(), title: z.string(), icon: z.string(), text: z.string() });
const assetUrl = z.string().regex(/^https:\/\/[\w.-]+\//);
const content = z.strictObject({
  state: z.literal('content'),
  data: z.discriminatedUnion('type', [
    card.extend({ type: z.enum(['text', 'story']) }),
    card.extend({
      type: z.literal('model3d'),
      mode: z.enum(['solid', 'addition', 'groups', 'fraction', 'volume']),
      shape: z.enum(['cube', 'cuboid', 'pyramid', 'cone', 'cylinder', 'sphere']),
      a: z.int().min(1).max(8),
      b: z.int().min(1).max(8),
      c: z.int().min(1).max(5),
      color: z.enum(['blue', 'gold', 'jade', 'coral']),
    }),
    card.extend({
      type: z.literal('match'),
      prompts: z.array(z.string()).min(2).max(8),
      options: z.array(z.string()).min(2).max(8),
    }),
    card.extend({ type: z.literal('sequence'), options: z.array(z.string()).min(2).max(8) }),
    card.extend({ type: z.literal('image'), url: assetUrl.or(z.literal('builtin:ball')), alt: z.string() }),
    card.extend({ type: z.literal('audio'), url: assetUrl.or(z.literal('builtin:voice')) }),
    card.extend({ type: z.literal('practice'), explanation: z.string() }),
    card.extend({ type: z.literal('vocabulary'), example: z.string() }),
    card.extend({ type: z.literal('quiz'), options: z.array(z.string()).min(2).max(6) }),
  ]),
});
type Command = {
  op: 'list' | 'open' | 'select' | 'complete' | 'approve';
  child?: string;
  placement?: string;
  sessionId?: string;
  element?: string;
  answer?: number | number[];
};
type Action = 'lesson' | 'enrol' | 'scan' | 'licence' | 'renew' | 'progress' | 'review' | 'summary';
type Ticket = z.infer<typeof challenge>;
type Event = {
  eventId: string;
  event: MediaEvent;
  positionSeconds: number;
  watchedSeconds: number;
  durationSeconds?: number;
};
type Drm = { challenge: string; context: string };
type Transport = { authUserId: string; contextId: string | null };
const digest = (s: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s);
async function verifiedWithinDeadline<T>(pending: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('Verification timed out')), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function verifiedTransport(transportIdentity: Transport) {
  const native = integrity,
    project = process.env.EXPO_PUBLIC_SMARTQR_PROJECT || '';
  if (
    !native ||
    !transportIdentity.authUserId ||
    Platform.OS === 'web' ||
    (Platform.OS === 'android' && !/^[1-9]\d+$/.test(project))
  )
    throw Error('Unsupported');
  const opts = { transportIdentity, silent: true, timeoutMs: 12000, cache: 'no-store' as const };
  const installation = await verifiedWithinDeadline(native.prepare(project));
  async function ticket(action: Action) {
    return challenge.parse(
      await api.post(root + '/challenges', { installation, platform: Platform.OS, action }, opts),
    );
  }
  async function send(
    action: Action,
    c: Ticket,
    id = '',
    data: {
      payload?: string;
      lesson?: 1;
      command?: Command;
      reader?: { version: 1; child: string };
      summary?: ReadingSummary;
      event?: Event;
      drm?: Drm;
    } = {},
  ) {
    const request_id = Crypto.randomUUID();
    if (Date.parse(c.expires_at) <= Date.now()) throw Error('Expired');
    const q = data.command;
    const input = q
      ? JSON.stringify([
          q.op,
          q.child ?? null,
          q.placement ?? null,
          q.sessionId ?? null,
          q.element ?? null,
          q.answer ?? null,
        ])
      : data.lesson
        ? JSON.stringify([data.payload, data.reader?.version || 0, data.reader?.child || '', 1])
        : data.reader
          ? JSON.stringify([data.payload, data.reader.version, data.reader.child])
          : data.summary
            ? JSON.stringify(data.summary)
            : (data.payload ??
              (data.drm
                ? JSON.stringify([data.drm.context, data.drm.challenge])
                : data.event
                  ? JSON.stringify(data.event)
                  : ''));
    const body = JSON.stringify([
      'SIMS1',
      action,
      c.id,
      c.context,
      Platform.OS,
      installation,
      request_id,
      id,
      await digest(input),
    ]);
    const evidence = await verifiedWithinDeadline(native!.evidence(installation, body, action === 'enrol'));
    const path = id
      ? '/sessions/' + id + '/' + action
      : action === 'scan'
        ? '/scans'
        : action === 'lesson'
          ? '/lesson'
          : '/enrol';
    return api.post<unknown>(root + path, { challenge_id: c.id, request_id, evidence, ...data }, opts);
  }
  const flag = 'smartqr-enrolled:' + installation;
  if (!(await AsyncStorage.getItem(flag))) {
    await send('enrol', await ticket('enrol'));
    await AsyncStorage.setItem(flag, '1');
  }
  return { send, ticket, opts };
}

export async function syncReading(identity: Transport, sessionId: string, result: ReadingSummary) {
  const summary = summarySchema.parse(result);
  const { send, ticket } = await verifiedTransport(identity);
  await send('summary', await ticket('summary'), z.uuid().parse(sessionId), { summary });
}

export async function prepareCamera(transportIdentity: Transport, child?: string | null) {
  const { send, ticket, opts } = await verifiedTransport(transportIdentity);
  const scan = await ticket('scan');
  let used = false;
  return async (payload: string) => {
    if (used) throw Error('Rescan');
    used = true;
    const response = z
      .union([z.strictObject({ state: z.literal('pending') }), lessonGrant, readingGrant, linkedGrant, grant])
      .parse(
        await send('scan', scan, '', {
          payload,
          lesson: 1,
          ...(child ? { reader: { version: 1, child } } : {}),
        }),
      );
    if (
      response.state === 'reading' &&
      (response.child !== child || Date.parse(response.expires_at) <= Date.now())
    )
      throw Error('Rescan');
    if (response.state === 'pending') return null;
    if (response.state === 'lesson' && !response.review && response.child !== child)
      throw Error('Child changed');
    return activeSession(response, { send, ticket, opts });
  };
}
function activeSession(
  response: LessonGrant | z.infer<typeof grant> | z.infer<typeof linkedGrant> | z.infer<typeof readingGrant>,
  { send, ticket, opts }: Awaited<ReturnType<typeof verifiedTransport>>,
) {
  const id = response.sessionId;
  let closed = false;
  let tail: Promise<unknown> = Promise.resolve();
  const action = (op: Action, data?: { event?: Event; drm?: Drm }) => {
    tail = tail.then(async () => {
      if (response.state === 'reading' || response.state === 'lesson')
        throw Error('Reader sessions cannot play videos');
      if ('link' in response && (op === 'licence' || op === 'renew'))
        throw Error('No licence for linked videos');
      if (closed || Date.parse(response.expires_at) <= Date.now()) throw Error('Closed');
      return send(op, await ticket(op), id, data);
    });
    return tail;
  };
  return {
    grant: response,
    close: () => {
      if (closed) return;
      closed = true;
      void api.delete(root + '/sessions/' + id, opts).catch(() => {});
    },
    licence: (drm: Drm, renew: boolean) =>
      action(renew ? 'renew' : 'licence', { drm }).then((r) =>
        z.strictObject({ licence: z.base64(), deadline: z.number() }).parse(r),
      ),
    progress: (event: MediaEvent, positionSeconds: number, watchedSeconds: number, duration?: number) =>
      action('progress', {
        event: {
          eventId: Crypto.randomUUID(),
          event,
          positionSeconds,
          watchedSeconds,
          ...('link' in response && duration && Number.isFinite(duration) && duration > 0
            ? { durationSeconds: Math.max(1, Math.round(duration)) }
            : {}),
        },
      }),
    approveReview: () => action('review'),
  };
}
async function request(identity: Transport, command: Command) {
  const transport = await verifiedTransport(identity);
  const result = await transport.send('lesson', await transport.ticket('lesson'), '', { command });
  return { transport, result };
}
export async function listLessons(identity: Transport, child: string) {
  return z
    .object({
      items: z.array(
        z.object({
          placement: z.uuid(),
          title: z.string(),
          chapter: z.string(),
          subject: z.string().default('eng'),
          subjectLabel: z.string().default('English'),
          slot: z.int().optional(),
          book: z.string(),
          page: z.number().nullable(),
          total: z.int(),
          done: z.int(),
        }),
      ),
    })
    .parse((await request(identity, { op: 'list', child })).result).items;
}
export async function openLesson(identity: Transport, child: string, placement: string) {
  const { result, transport } = await request(identity, { op: 'open', child, placement });
  const lesson = lessonGrant.parse(result);
  if (lesson.child !== child || lesson.placement !== placement) throw Error('Lesson changed');
  return activeSession(lesson, transport);
}
export async function selectElement(identity: Transport, lesson: LessonGrant, element: string) {
  const { result, transport } = await request(identity, {
    op: 'select',
    sessionId: lesson.sessionId,
    element,
  });
  const g = z.union([content, linkedGrant, readingGrant]).parse(result);
  if (g.state === 'content') {
    if (g.data.id !== element) throw Error('Activity changed');
    return g;
  }
  if (
    g.placement !== lesson.placement ||
    g.version !== lesson.version ||
    Date.parse(g.expires_at) <= Date.now()
  )
    throw Error('Lesson changed');
  if (g.state === 'reading') {
    if (!lesson.review && g.child !== lesson.child) throw Error('Child changed');
    return g;
  }
  return { state: 'video' as const, session: activeSession(g, transport) };
}
export async function finishElement(
  identity: Transport,
  sessionId: string,
  element: string,
  answer?: number | number[],
) {
  return z
    .object({ correct: z.boolean(), explanation: z.string().optional() })
    .parse((await request(identity, { op: 'complete', sessionId, element, answer })).result);
}
export async function approveLesson(identity: Transport, sessionId: string) {
  return z
    .object({ reviewed: z.literal(true) })
    .parse((await request(identity, { op: 'approve', sessionId })).result);
}
export type CameraSession = NonNullable<Awaited<ReturnType<Awaited<ReturnType<typeof prepareCamera>>>>>;
