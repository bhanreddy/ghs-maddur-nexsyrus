import { Audio } from 'expo-av';
import { androidAnswerVoice } from '../../intelligence-compiler/androidAnswerVoice';
import { createNarrator } from '../platform/nexyNarrator';
import type { ReadingGrant } from '../application/reading';

jest.mock('expo-av', () => ({ Audio: { Sound: { createAsync: jest.fn() } } }));
jest.mock('../../intelligence-compiler/androidAnswerVoice', () => ({
  androidAnswerVoice: {
    available: jest.fn(async () => true),
    speak: jest.fn(),
    stop: jest.fn(async () => {}),
  },
}));
const grant: ReadingGrant = {
  state: 'reading',
  kind: 'ENGLISH_FLUENCY',
  mode: 'sentence',
  version: 1,
  child: 'test',
  placement: 'test',
  sessionId: 'test',
  chapter: 'Example',
  goal: 'Read aloud.',
  expires_at: '',
  units: [
    { turn: 'direction', text: 'A. ' },
    { turn: 'child', text: 'Read.' },
  ],
  narration: {
    base64: 'YQ==',
    cues: [
      [0, 100],
      [100, 400],
    ],
    durationMs: 400,
  },
};
beforeEach(() => jest.clearAllMocks());
test('the reviewed cue seeks to the phrase and unloads at its end without a remote request', async () => {
  const narrator = createNarrator(grant);
  const sound = {
    setOnPlaybackStatusUpdate: jest.fn(),
    unloadAsync: jest.fn(async () => {}),
    pauseAsync: jest.fn(async () => {}),
    playFromPositionAsync: jest.fn(async () => {}),
  };
  (Audio.Sound.createAsync as jest.Mock).mockResolvedValue({
    sound,
    status: { isLoaded: true, durationMillis: 400 },
  });
  const highlight = jest.fn();
  const result = new Promise<boolean>((done) => void narrator.play([1], highlight, done));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  expect(Audio.Sound.createAsync).toHaveBeenCalledWith(
    { uri: 'data:audio/mpeg;base64,YQ==' },
    expect.objectContaining({ shouldPlay: false }),
  );
  expect(highlight).toHaveBeenCalledWith(1);
  expect(sound.playFromPositionAsync).toHaveBeenCalledWith(100, expect.anything());
  const status = sound.setOnPlaybackStatusUpdate.mock.calls[0][0];
  status({ isLoaded: true, positionMillis: 395 });
  expect(sound.pauseAsync).not.toHaveBeenCalled();
  status({ isLoaded: true, positionMillis: 401 });
  await expect(result).resolves.toBe(false);
  expect(sound.unloadAsync).toHaveBeenCalledTimes(1);
  expect(androidAnswerVoice.speak).not.toHaveBeenCalled();
});
test('an interrupted voice cannot advance to another turn and a sound cannot fall back to word synthesis', async () => {
  const voice = createNarrator({ ...grant, narration: null });
  const done = jest.fn();
  await voice.play([1, 1], jest.fn(), done);
  await voice.stop();
  (androidAnswerVoice.speak as jest.Mock).mock.calls[0][2](false);
  expect(done).not.toHaveBeenCalled();
  const sound = createNarrator({ ...grant, narration: null, mode: 'sound' });
  await expect(sound.available()).resolves.toBe(false);
  await sound.play([1], jest.fn(), done);
  expect(done).toHaveBeenCalledWith(true);
  expect(androidAnswerVoice.speak).toHaveBeenCalledTimes(1);
});
