import { PermissionsAndroid } from 'react-native';
import { androidRecognition } from './androidRecognition';

const mockListeners = new Map<string, (event: { requestId: string; text?: string; alternatives?: string[]; confidence?: number; failed?: boolean }) => void>();
const mockSpeech = {
  available: jest.fn(),
  start: jest.fn(),
  cancel: jest.fn(),
  addListener: jest.fn((event: string, callback: (event: { requestId: string; text?: string; alternatives?: string[]; confidence?: number; failed?: boolean }) => void) => {
    mockListeners.set(event, callback);
    return { remove: () => { mockListeners.delete(event); } };
  }),
};
jest.mock('expo-modules-core', () => ({
  requireOptionalNativeModule: () => ({
    available: (...args: unknown[]) => mockSpeech.available(...args),
    start: (...args: unknown[]) => mockSpeech.start(...args),
    cancel: (...args: unknown[]) => mockSpeech.cancel(...args),
    addListener: (...args: Parameters<typeof mockSpeech.addListener>) => mockSpeech.addListener(...args),
  }),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  PermissionsAndroid: {
    PERMISSIONS: { RECORD_AUDIO: 'android.permission.RECORD_AUDIO' },
    RESULTS: { GRANTED: 'granted' },
    request: jest.fn(),
  },
}));

const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
  mockSpeech.available.mockResolvedValue(true);
  mockSpeech.start.mockResolvedValue(true);
  mockSpeech.cancel.mockResolvedValue(undefined);
});

test('Android adapter checks the exact locale, forwards transcripts and cancels the matching request', async () => {
  jest.mocked(PermissionsAndroid.request).mockResolvedValue('granted');
  const update = jest.fn();
  const finish = jest.fn();
  const stop = androidRecognition!.start('te-IN', update, finish);
  await flush();
  expect(mockSpeech.available).toHaveBeenCalledWith('te-IN');
  const [locale, requestId] = mockSpeech.start.mock.calls[0];
  expect(locale).toBe('te-IN');
  mockListeners.get('onTranscript')?.({ requestId: 'different', text: 'old' });
  mockListeners.get('onTranscript')?.({ requestId, text: 'హాజరు' });
  expect(update.mock.calls).toEqual([['హాజరు']]);
  mockListeners.get('onTranscript')?.({ requestId, text: 'class B', alternatives: ['class B', 'class D'], confidence: 0.51 });
  expect(update).toHaveBeenLastCalledWith('class B', { alternatives: ['class B', 'class D'], confidence: 0.51 });
  stop();
  expect(mockSpeech.cancel).toHaveBeenCalledWith(requestId);
  expect(mockListeners.size).toBe(0);
});

test('permission denial and missing local models leave recognition stopped', async () => {
  const finish = jest.fn();
  jest.mocked(PermissionsAndroid.request).mockResolvedValue('denied');
  androidRecognition!.start('hi-IN', jest.fn(), finish);
  await flush();
  expect(mockSpeech.start).not.toHaveBeenCalled();
  expect(finish).toHaveBeenCalledWith(true);
  mockSpeech.available.mockResolvedValue(false);
  expect(await androidRecognition!.available('hi-IN')).toBe(false);
});
