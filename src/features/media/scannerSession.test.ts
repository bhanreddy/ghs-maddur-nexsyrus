import { createHash, randomUUID } from 'node:crypto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { integrity } from '../../../modules/smartqr-integrity';
import { api } from '../../services/apiClient';
import { prepareCamera } from './scannerSession';

jest.mock('../../../modules/smartqr-integrity', () => ({
  integrity: { prepare: jest.fn(), evidence: jest.fn() },
}));
jest.mock('../../services/apiClient', () => ({ api: { post: jest.fn(), delete: jest.fn() } }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, value: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(value).digest('hex'),
}));
const identity = { authUserId: 'account', contextId: 'child' };
const payload = 'SIMS1T-' + 'B'.repeat(32);
const installation = 'a'.repeat(64);
const context = 'c'.repeat(64);
const response = {
  state: 'ready',
  sessionId: randomUUID(),
  title: 'Test',
  source: randomUUID(),
  placement: randomUUID(),
  version: 1,
  watched: 0,
  position: 0,
  review: false,
  expires_at: new Date(Date.now() + 900000).toISOString(),
};
const original = process.env.EXPO_PUBLIC_SMARTQR_PROJECT;
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_SMARTQR_PROJECT = '123';
  (integrity!.prepare as jest.Mock).mockResolvedValue(installation);
  (integrity!.evidence as jest.Mock).mockResolvedValue({ assertion: 'test-only' });
  (api.delete as jest.Mock).mockResolvedValue({ closed: true });
  (api.post as jest.Mock).mockImplementation(async (path: string) => {
    if (path.endsWith('/challenges'))
      return { id: randomUUID(), context, expires_at: new Date(Date.now() + 90000).toISOString() };
    if (path.endsWith('/scans')) return response;
    if (path.endsWith('/licence') || path.endsWith('/renew'))
      return { licence: 'AQID', deadline: Date.now() + 30000 };
    return {};
  });
});
afterEach(() => {
  if (original === undefined) delete process.env.EXPO_PUBLIC_SMARTQR_PROJECT;
  else process.env.EXPO_PUBLIC_SMARTQR_PROJECT = original;
  jest.useRealTimers();
});
test('scanner signs each canonical request under the original account, consumes the callback and closes once', async () => {
  const scan = await prepareCamera(identity);
  const s = (await scan(payload))!;
  await expect(scan(payload)).rejects.toThrow('Rescan');
  const drm = { context: 'b'.repeat(64), challenge: 'YWJj' };
  await s.licence(drm, false);
  await s.licence(drm, true);
  await s.progress('playback_started', 0, 0);
  s.close();
  s.close();
  await expect(s.progress('progress', 1, 1)).rejects.toThrow('Closed');
  expect(api.delete).toHaveBeenCalledTimes(1);
  const calls = (api.post as jest.Mock).mock.calls;
  const seen = new Set();
  ['enrol', 'scan', 'licence', 'renew', 'progress'].forEach((op, i) => {
    const [path, body, opts] = calls[2 * i + 1];
    expect(calls[2 * i][1].action).toBe(op);
    expect(opts).toMatchObject({ transportIdentity: identity, cache: 'no-store' });
    expect(path).not.toContain('?');
    const input = body.payload
      ? JSON.stringify([body.payload, 0, '', 1])
      : body.drm
        ? JSON.stringify([drm.context, drm.challenge])
        : body.event
          ? JSON.stringify(body.event)
          : '';
    const hash = createHash('sha256').update(input).digest('hex');
    const record = JSON.stringify([
      'SIMS1',
      op,
      body.challenge_id,
      context,
      Platform.OS,
      installation,
      body.request_id,
      i < 2 ? '' : response.sessionId,
      hash,
    ]);
    expect(integrity!.evidence).toHaveBeenNthCalledWith(i + 1, installation, record, i === 0);
    seen.add(body.challenge_id);
  });
  expect(seen.size).toBe(5);
  expect(await AsyncStorage.getAllKeys()).toEqual(['smartqr-enrolled:' + installation]);
});
test('a hung integrity service times out without issuing a scan', async () => {
  jest.useFakeTimers();
  (integrity!.prepare as jest.Mock).mockReturnValue(new Promise(() => {}));
  const rejection = expect(prepareCamera(identity)).rejects.toThrow('timed out');
  await jest.advanceTimersByTimeAsync(12001);
  await rejection;
  expect(api.post).not.toHaveBeenCalled();
});
test('offline start or an untyped URL injected into a private grant is refused', async () => {
  (api.post as jest.Mock).mockRejectedValueOnce(Error('offline'));
  await expect(prepareCamera(identity)).rejects.toThrow('offline');
  const scan = await prepareCamera(identity);
  (api.post as jest.Mock).mockResolvedValueOnce({ ...response, url: 'https://invalid.test/example.mp4' });
  await expect(scan(payload)).rejects.toThrow();
});

test('typed links stay in memory and sign the measured duration without requesting a DRM licence', async () => {
  const scan = await prepareCamera(identity);
  const link = {
    provider: 'direct_url',
    playbackMode: 'hls',
    url: 'https://video.example.org/a.m3u8?token=Ab%2B',
  };
  (api.post as jest.Mock).mockResolvedValueOnce({ ...response, link, start: 0 });
  const s = (await scan(payload))!;
  expect(s.grant).toMatchObject({ link });
  await s.progress('progress', 10, 10, 20);
  const calls = (api.post as jest.Mock).mock.calls;
  const [path, body] = calls[calls.length - 1];
  expect(path).toMatch(/progress$/);
  expect(body.event.durationSeconds).toEqual(20);
  expect(JSON.stringify(calls)).not.toContain('video.example.org');
  expect((integrity!.evidence as jest.Mock).mock.calls.at(-1)[1]).toContain(
    createHash('sha256').update(JSON.stringify(body.event)).digest('hex'),
  );
  await expect(s.licence({ context: 'b'.repeat(64), challenge: 'AQID' }, false)).rejects.toThrow(
    'No licence',
  );
  expect(await AsyncStorage.getAllKeys()).toEqual(['smartqr-enrolled:' + installation]);
  s.close();
});
test('link grants reject mixed providers and insecure targets', async () => {
  for (const link of [
    { provider: 'youtube', videoId: 'M7lc1UVf-VE', url: 'https://cdn.test/play' },
    { provider: 'direct_url', url: 'javascript:alert(1)', playbackMode: 'mp4' },
    { provider: 'direct_url', url: 'https://user:pass@host.test/play', playbackMode: 'hls' },
    { provider: 'youtube', videoId: 'https://youtu.be/M7lc1UVf-VE' },
  ]) {
    const scan = await prepareCamera(identity);
    (api.post as jest.Mock).mockResolvedValueOnce({ ...response, link, start: 0 });
    await expect(scan(payload)).rejects.toThrow();
  }
});

test('typed reader signs the selected child and rejects mixed, expired or mismatched grants', async () => {
  await AsyncStorage.setItem('smartqr-enrolled:' + installation, '1');
  const child = randomUUID();
  const reading = {
    state: 'reading',
    kind: 'ENGLISH_FLUENCY',
    child,
    sessionId: randomUUID(),
    version: 2,
    placement: randomUUID(),
    chapter: 'A chapter',
    goal: 'Read together.',
    mode: 'sentence',
    units: [{ text: 'A short line.', turn: 'child' }],
    narration: null,
    expires_at: new Date(Date.now() + 30000).toISOString(),
  };
  const scan = await prepareCamera(identity, child);
  (api.post as jest.Mock).mockResolvedValueOnce(reading);
  const session = await scan(payload);
  expect(session?.grant).toEqual(reading);
  const evidence = (integrity!.evidence as jest.Mock).mock.calls[0][1];
  expect(JSON.parse(evidence).at(-1)).toEqual(
    createHash('sha256')
      .update(JSON.stringify([payload, 1, child, 1]))
      .digest('hex'),
  );
  await expect(session!.progress('playback_started', 0, 0)).rejects.toThrow();
  session!.close();
  for (const bad of [
    { child: randomUUID() },
    { kind: 'OTHER' },
    { link: {} },
    { expires_at: new Date(0).toISOString() },
  ]) {
    const retry = await prepareCamera(identity, child);
    (api.post as jest.Mock).mockResolvedValueOnce({ ...reading, ...bad });
    await expect(retry(payload)).rejects.toThrow();
  }
});
