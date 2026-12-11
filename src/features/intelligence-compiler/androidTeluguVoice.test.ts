import { PermissionsAndroid } from 'react-native';
import { startTeluguVoice } from './androidTeluguVoice';

type CaptureEvent = { requestId: string; uri?: string };
let mockListener: ((event: CaptureEvent) => void) | undefined;
const mockStart = jest.fn();
const mockFinish = jest.fn();
const mockDiscard = jest.fn();
const mockRequestId = '00000000-0000-4000-8000-000000000001';
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

jest.mock('expo-crypto', () => ({ randomUUID: () => mockRequestId }));
jest.mock('expo-modules-core', () => ({
  requireOptionalNativeModule: () => ({
    startTeluguRecording: (...args: unknown[]) => mockStart(...args),
    finishTeluguRecording: (...args: unknown[]) => mockFinish(...args),
    discardTeluguRecording: (...args: unknown[]) => mockDiscard(...args),
    addListener: (_name: string, listener: (event: CaptureEvent) => void) => {
      mockListener = listener;
      return { remove: () => { mockListener = undefined; } };
    },
  }),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  PermissionsAndroid: { PERMISSIONS: { RECORD_AUDIO: 'record' }, RESULTS: { GRANTED: 'granted' }, request: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockListener = undefined;
  mockStart.mockResolvedValue(true);
  mockFinish.mockResolvedValue(undefined);
  mockDiscard.mockResolvedValue(undefined);
  jest.mocked(PermissionsAndroid.request).mockResolvedValue('granted');
});

test('finishes once, uploads only the matching capture and discards the recording before returning its transcript', async () => {
  const transcript = 'పోయిన నెల fee collection ఎంత?';
  const upload = jest.fn(async () => transcript);
  const completed = jest.fn();
  const recording = startTeluguVoice(upload, jest.fn(), completed);
  recording.finish();
  await flush();
  expect(mockFinish).toHaveBeenCalledTimes(1);
  const uri = 'file:///data/cache/voice.wav';
  mockListener?.({ requestId: 'another-recording', uri });
  mockListener?.({ requestId: mockRequestId, uri });
  mockListener?.({ requestId: mockRequestId, uri });
  await flush();
  expect(mockDiscard).toHaveBeenCalledWith(mockRequestId);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledWith(uri, mockRequestId, expect.anything());
  expect(completed).toHaveBeenCalledWith({ transcript });
  expect(mockListener).toBeUndefined();
});

test('cancel aborts the active upload and suppresses a late transcript', async () => {
  let signal: AbortSignal | undefined;
  let finishUpload!: (text: string) => void;
  const completed = jest.fn();
  const recording = startTeluguVoice((_uri, _id, requestSignal) => {
    signal = requestSignal;
    return new Promise(resolve => { finishUpload = resolve; });
  }, jest.fn(), completed);
  await flush();
  mockListener?.({ requestId: mockRequestId, uri: 'file:///data/cache/voice.wav' });
  await recording.cancel();
  expect(signal?.aborted).toBe(true);
  expect(mockDiscard).toHaveBeenCalledWith(mockRequestId);
  finishUpload('stale transcript');
  await flush();
  expect(completed).not.toHaveBeenCalled();
  expect(mockListener).toBeUndefined();
});
