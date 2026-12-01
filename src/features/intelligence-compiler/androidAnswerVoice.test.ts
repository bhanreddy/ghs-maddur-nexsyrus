import { androidAnswerVoice } from './androidAnswerVoice';

const mockCallbacks: ((event: { requestId: string; failed: boolean }) => void)[] = [];
const mockNative = {
  voiceAvailable: jest.fn(), speakAnswer: jest.fn(), stopAnswer: jest.fn(),
  addListener: jest.fn((_event: string, callback: (event: { requestId: string; failed: boolean }) => void) => {
    mockCallbacks.push(callback);
    return { remove: jest.fn() };
  }),
};
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-modules-core', () => ({
  requireOptionalNativeModule: () => ({
    voiceAvailable: (...args: unknown[]) => mockNative.voiceAvailable(...args),
    speakAnswer: (...args: unknown[]) => mockNative.speakAnswer(...args),
    stopAnswer: (...args: unknown[]) => mockNative.stopAnswer(...args),
    addListener: (...args: Parameters<typeof mockNative.addListener>) => mockNative.addListener(...args),
  }),
}));
beforeEach(async () => {
  await androidAnswerVoice.stop();
  jest.clearAllMocks();
  mockCallbacks.length = 0;
  mockNative.voiceAvailable.mockResolvedValue(true);
  mockNative.speakAnswer.mockResolvedValue(true);
  mockNative.stopAnswer.mockResolvedValue(undefined);
});

test('device voice is checked only on demand and failures report unavailable', async () => {
  expect(mockNative.voiceAvailable).not.toHaveBeenCalled();
  expect(await androidAnswerVoice.available('te-IN')).toBe(true);
  expect(mockNative.voiceAvailable).toHaveBeenCalledWith('te-IN');
  mockNative.voiceAvailable.mockRejectedValueOnce(new Error('Engine missing'));
  expect(await androidAnswerVoice.available('hi-IN')).toBe(false);
});

test('stop and replay ignore stale native completions', async () => {
  const first = jest.fn();
  androidAnswerVoice.speak('First summary', 'en-IN', first);
  const firstId = mockNative.speakAnswer.mock.calls[0][2];
  const firstCallback = mockCallbacks[0];
  await androidAnswerVoice.stop();
  const second = jest.fn();
  androidAnswerVoice.speak('రెండో సమాధానం', 'te-IN', second);
  const secondId = mockNative.speakAnswer.mock.calls[1][2];
  firstCallback({ requestId: firstId, failed: false });
  mockCallbacks[1]({ requestId: firstId, failed: false });
  expect(first).not.toHaveBeenCalled();
  expect(second).not.toHaveBeenCalled();
  mockCallbacks[1]({ requestId: secondId, failed: false });
  mockCallbacks[1]({ requestId: secondId, failed: false });
  expect(second.mock.calls).toEqual([[false]]);
});

test('a voice removed before playback reports one failure and remains retryable', async () => {
  mockNative.speakAnswer.mockResolvedValueOnce(false);
  const finish = jest.fn();
  androidAnswerVoice.speak('Short summary', 'en-IN', finish);
  await Promise.resolve();
  expect(finish.mock.calls).toEqual([[true]]);
  androidAnswerVoice.speak('Short summary', 'en-IN', jest.fn());
  expect(mockNative.speakAnswer).toHaveBeenCalledTimes(2);
});
