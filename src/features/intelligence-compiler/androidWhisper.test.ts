import { PermissionsAndroid } from 'react-native';
import { startWhisperRecognition } from './androidWhisper';

type Event = { requestId: string; text?: string; failed?: boolean };
const mockListeners = new Map<string, (event: Event) => void>();
const mockStart = jest.fn();
const mockStop = jest.fn();
const mockCancel = jest.fn();

jest.mock('expo-modules-core', () => ({
  requireOptionalNativeModule: () => ({
    whisperStatus: jest.fn(),
    startWhisper: (...args: unknown[]) => mockStart(...args),
    finishWhisper: (...args: unknown[]) => mockStop(...args),
    cancelWhisper: (...args: unknown[]) => mockCancel(...args),
    addListener: (name: string, handler: (event: Event) => void) => {
      mockListeners.set(name, handler);
      return { remove: () => { mockListeners.delete(name); } };
    },
  }),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  PermissionsAndroid: { PERMISSIONS: { RECORD_AUDIO: 'record' }, RESULTS: { GRANTED: 'granted' }, request: jest.fn() },
}));
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
  mockStart.mockResolvedValue(true);
  mockStop.mockResolvedValue(undefined);
  mockCancel.mockResolvedValue(undefined);
  jest.mocked(PermissionsAndroid.request).mockResolvedValue('granted');
});

test('stop finalizes the matching local recording and returns an editable transcript', async () => {
  const transcript = jest.fn();
  const end = jest.fn();
  const recording = startWhisperRecognition('te-IN', transcript, end);
  await flush();
  const [locale, requestId] = mockStart.mock.calls[0];
  expect(locale).toBe('te-IN');
  recording.finish();
  expect(mockStop).toHaveBeenCalledWith(requestId);
  mockListeners.get('onTranscript')?.({ requestId: 'prior', text: 'stale' });
  mockListeners.get('onTranscript')?.({ requestId, text: 'ఈరోజు class 7B attendance' });
  mockListeners.get('onEnd')?.({ requestId, failed: false });
  expect(transcript.mock.calls).toEqual([['ఈరోజు class 7B attendance']]);
  expect(end).toHaveBeenCalledWith(false);
  expect(mockListeners.size).toBe(0);
});

test('permission denial and a late native start both leave the microphone stopped', async () => {
  const denied = jest.fn();
  jest.mocked(PermissionsAndroid.request).mockResolvedValueOnce('denied');
  startWhisperRecognition('hi-IN', jest.fn(), denied);
  await flush();
  expect(denied).toHaveBeenCalledWith(true);
  expect(mockStart).not.toHaveBeenCalled();

  let confirmStart!: (allowed: boolean) => void;
  mockStart.mockImplementationOnce(() => new Promise<boolean>(resolve => { confirmStart = resolve; }));
  const transcript = jest.fn();
  const active = startWhisperRecognition('en-IN', transcript, jest.fn());
  await flush();
  const [, requestId] = mockStart.mock.calls[0];
  await active.cancel();
  confirmStart(true);
  await flush();
  expect(mockCancel).toHaveBeenCalledWith(requestId);
  expect(mockListeners.size).toBe(0);
  expect(transcript).not.toHaveBeenCalled();
});
