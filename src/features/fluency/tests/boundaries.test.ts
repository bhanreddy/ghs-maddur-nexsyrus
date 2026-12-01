import { createSpeechBoundary, createUnavailablePronunciation, type NativeSpeechPort } from '../platform/speechBoundary';
import { SHERPA_CANDIDATE, validateManifest, type ModelManifest } from '../platform/modelPolicy';
import type { Preparation, RecognitionEvent } from '../core/contracts';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const preparation: Preparation = { ready: true, blockers: [], capabilities: { engineVersion: 'test-only', modelVersion: 'test-only', onDeviceVerified: true,
  locales: ['en'], streaming: true, timestamps: 'subword', confidence: 'none', audioAccess: true, pronunciation: 'unavailable' } };
const identity = { sessionId: 's', accountId: 'account', schoolId: 1, childId: 'child' };
const event: RecognitionEvent = { sessionId: 's', segmentId: 'a', segmentOrder: 0, revision: 1, final: true, arrivalMs: 1, words: [{ text: 'bird' }] };
function port(): NativeSpeechPort {
  return { prepare: jest.fn().mockResolvedValue(preparation), start: jest.fn().mockResolvedValue(undefined), finalize: jest.fn().mockResolvedValue(undefined), cancel: jest.fn().mockResolvedValue(undefined), dispose: jest.fn().mockResolvedValue(undefined) };
}
test('missing native module cannot start assessment or fabricate capabilities', async () => {
  const adapter = createSpeechBoundary(null); const result = await adapter.prepare('en');
  expect(result.ready).toBe(false); expect(result.capabilities.onDeviceVerified).toBe(false);
  await expect(adapter.start(identity, 'consent-1', jest.fn())).rejects.toThrow('unavailable');
});
test.each(['network', 'locale', 'audio', 'blocker'])('native %s mismatch fails closed', async kind => {
  const native = port(); const candidate = structuredClone(preparation);
  if (kind === 'network') candidate.capabilities.onDeviceVerified = false;
  if (kind === 'locale') candidate.capabilities.locales = ['en-US'];
  if (kind === 'audio') candidate.capabilities.audioAccess = false;
  if (kind === 'blocker') candidate.blockers = ['MODEL_MISSING'];
  native.prepare = jest.fn().mockResolvedValue(candidate);
  const adapter = createSpeechBoundary(native); expect((await adapter.prepare('en')).ready).toBe(false);
  await expect(adapter.start(identity, 'consent', jest.fn())).rejects.toThrow(); expect(native.start).not.toHaveBeenCalled();
});
test('consent and child/account identity are required before calling native capture', async () => {
  const native = port(), adapter = createSpeechBoundary(native); await adapter.prepare('en');
  await expect(adapter.start(identity, '', jest.fn())).rejects.toThrow('Consent');
  await expect(adapter.start({ ...identity, accountId: '' }, 'consent', jest.fn())).rejects.toThrow('Consent');
  expect(native.start).not.toHaveBeenCalled();
});
test('cancellation suppresses late and cross-session native events', async () => {
  let emit: ((e: RecognitionEvent) => void) | null = null;
  const native = port(); native.start = jest.fn(async (_id, _consent, callback) => { emit = callback; });
  const adapter = createSpeechBoundary(native), listener = jest.fn(); await adapter.prepare('en'); await adapter.start(identity, 'consent', listener);
  emit!({ ...event, sessionId: 'other' }); emit!(event); expect(listener).toHaveBeenCalledTimes(1);
  await adapter.cancel(); emit!(event); expect(listener).toHaveBeenCalledTimes(1); expect(native.cancel).toHaveBeenCalled();
});
test('finalization failure and disposal still invoke native cleanup', async () => {
  const native = port(); native.finalize = jest.fn().mockRejectedValue(new Error('interrupted'));
  const adapter = createSpeechBoundary(native); await adapter.prepare('en'); await adapter.start(identity, 'consent', jest.fn());
  await expect(adapter.finalize()).rejects.toThrow('interrupted'); expect(native.cancel).toHaveBeenCalled();
  await adapter.dispose(); expect(native.dispose).toHaveBeenCalled(); await expect(adapter.prepare('en')).rejects.toThrow('busy');
});
test('cancelling in-flight preparation cannot reactivate the adapter', async () => {
  let resolve!: (value: Preparation) => void; const native = port(); native.prepare = () => new Promise(done => { resolve = done; });
  const adapter = createSpeechBoundary(native); const pending = adapter.prepare('en'); await adapter.cancel(); resolve(preparation);
  await expect(pending).rejects.toThrow('cancelled'); await expect(adapter.start(identity, 'consent', jest.fn())).rejects.toThrow('unavailable');
});
test('unvalidated pronunciation always returns null', async () => {
  const adapter = createUnavailablePronunciation(); expect((await adapter.prepare('en')).ready).toBe(false);
  expect(await adapter.assess()).toMatchObject({ value: null, reason: 'unvalidated' });
});
const manifest: ModelManifest = { id: 'test-only', version: '1', runtimeVersion: '1', locale: 'en', license: 'test-only', redistributionReviewed: true,
  files: [{ path: 'encoder.onnx', bytes: 10, sha256: 'a'.repeat(64), url: 'https://models.example.test/encoder' }] };
test('candidate cannot be activated with unknown licensing, hashes and native artifacts', () => expect(SHERPA_CANDIDATE.activatable).toBe(false));
test('manifest requires reviewed license, pinned bytes/checksums, trusted HTTPS and disk space', () => {
  expect(validateManifest(manifest, ['https://models.example.test'], 20)).toEqual([]);
  expect(validateManifest({ ...manifest, redistributionReviewed: false }, [], 1)).toEqual(expect.arrayContaining(['MODEL_LICENSE_NOT_REVIEWED', 'UNTRUSTED_MODEL_ORIGIN', 'INSUFFICIENT_MODEL_DISK']));
  expect(validateManifest({ ...manifest, files: [{ ...manifest.files[0], path: '../escape', sha256: '' }] }, [], 20)).toEqual(expect.arrayContaining(['UNSAFE_MODEL_PATH', 'UNPINNED_MODEL_FILE']));
});
test('pure core has no platform imports; production source has no mock assessment path', () => {
  const base = path.resolve(__dirname, '..');
  for (const file of readdirSync(path.join(base, 'core')).filter(f => f.endsWith('.ts'))) {
    const source = readFileSync(path.join(base, 'core', file), 'utf8');
    expect(source).not.toMatch(/from ['"](?:react|react-native|expo|node:|.*platform)/);
    expect(source).not.toMatch(/Date\.now|Math\.random|\bfetch\(/);
  }
  for (const dir of ['core', 'platform']) for (const file of readdirSync(path.join(base, dir)).filter(f => f.endsWith('.ts'))) {
    expect(readFileSync(path.join(base, dir, file), 'utf8')).not.toMatch(/jest\.|__mocks__|mockResolvedValue|Math\.random|generative-ai|openai/);
  }
});
