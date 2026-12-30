/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { AppState, Text, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Scanner from '../../../app/learning/scan';
import MediaLearning from '../../../app/q/[token]';
import Player from '../../components/lms/LMSVideoModal';
import { lightTheme } from '../../theme/themes';
import { api } from '../../services/apiClient';
import { lessonVideo, mediaVideo } from './lesson';

import { resetScanners } from './scannerLifecycle';
import { finishElement, prepareCamera, selectElement } from './scannerSession';
import { LearningActivity } from './LearningActivity';
import { extractMediaToken, cameraPayload, type MediaPlaybackDescriptor } from './contracts';
import { youtubeError } from '../../utils/youtube';
import type { ValidatedUser } from '../../types/auth';

jest.mock('../../hooks/useStudentQuery', () => ({ useStudentQuery: () => ({ data: undefined }) }));
jest.mock('../fluency/platform/nexyNarrator', () => ({
  createNarrator: () => ({ available: async () => false, stop: async () => {} }),
}));
jest.mock('./scannerSession', () => ({
  prepareCamera: jest.fn(),
  selectElement: jest.fn(),
  finishElement: jest.fn(),
}));
const { act, create } = require('react-test-renderer');
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
const mockToken = 'NX-T-ABCDEFGH23';
const mockUser = { userId: 'user', schoolId: 1, role: { code: 'student' } } as ValidatedUser;
let mockSignedIn = true,
  mockOnline = true,
  mockTime = 0;
const mockSeek = jest.fn();
jest.mock('../../hooks/useTheme', () => ({
  useTheme: () => ({ theme: require('../../theme/themes').lightTheme, isDark: false }),
}));
jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: mockSignedIn ? mockUser : null, loading: false }),
}));
jest.mock('../../services/activeContextStore', () => ({ getActiveContextId: async () => null }));
jest.mock('../../services/apiClient', () => ({ api: { post: jest.fn(), patch: jest.fn() } }));
jest.mock('../../services/staffPortalSession', () => ({ getStaffPortalSession: () => ({}) }));
jest.mock('../../services/authService', () => ({ AuthService: {} }));
jest.mock('expo-router', () => ({
  useSegments: () => ['login'],
  useRootNavigationState: () => ({ key: 'root' }),
  useGlobalSearchParams: () => ({}),
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ token: mockToken }),
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@react-native-community/netinfo', () => ({
  fetch: async () => ({ isConnected: mockOnline }),
  addEventListener: () => () => {},
}));
jest.mock('expo-av', () => ({
  ResizeMode: { CONTAIN: 'contain' },
  Video: 'NativeVideo',
}));
jest.mock('expo-camera', () => ({
  CameraView: 'CameraView',
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));
jest.mock('expo-haptics', () => ({
  notificationAsync: async () => {},
  NotificationFeedbackType: { Success: 1 },
}));
jest.mock('expo-application', () => ({ applicationId: 'com.school.test' }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'AnimatedView' },
  FadeIn: { duration: () => 0 },
  useSharedValue: () => ({ value: 0 }),
  useAnimatedStyle: () => ({}),
  withTiming: (n: number) => n,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ bottom: 0, top: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon', MaterialIcons: 'Icon' }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('react-native-youtube-iframe', () => {
  const R = require('react');
  return {
    __esModule: true,
    PLAYER_STATES: { ENDED: 'ended', PLAYING: 'playing', PAUSED: 'paused', BUFFERING: 'buffering' },
    default: R.forwardRef((props: unknown, ref: unknown) => {
      R.useImperativeHandle(
        ref,
        () => ({ getDuration: async () => 100, getCurrentTime: async () => mockTime, seekTo: mockSeek }),
        [],
      );
      return R.createElement('YT', props);
    }),
  };
});
const lesson = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Arithmetic',
  course_title: 'Math',
  teacher_name: 'Teacher',
  content_url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
};
const result = { legacy: lesson, learnerId: lesson.id, version: 1 };
let tree: any;
const render = async (node: React.ReactElement) => {
  await act(async () => {
    tree = create(node);
  });
};
const provider = () => tree.root.findByType('YT').props;
const unmount = async () => {
  await act(async () => {
    tree?.unmount();
  });
  tree = null;
};
beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockOnline = true;
  mockSignedIn = true;
  mockTime = 0;
  await AsyncStorage.clear();
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  (api.post as jest.Mock).mockResolvedValue(result);
});
afterEach(async () => {
  await unmount();
  jest.useRealTimers();
});

test('quiz shows the selected hint, clears it on retry and keeps the generic fallback for older lessons', async () => {
  const row = { id: 'q', type: 'quiz' as const, icon: 'quiz', title: 'Count', done: false };
  (selectElement as jest.Mock).mockResolvedValue({
    state: 'content',
    data: { ...row, text: 'What is 4 + 3?', options: ['1', '12', '7'] },
  });
  (finishElement as jest.Mock)
    .mockResolvedValueOnce({ correct: false, explanation: 'You subtracted. Try adding.' })
    .mockResolvedValueOnce({ correct: false })
    .mockResolvedValueOnce({ correct: true, explanation: 'Count three more from four.' });
  const identity = { authUserId: 'student', schoolId: 1, contextId: null };
  await render(
    <LearningActivity
      identity={identity}
      childName="Sam"
      close={jest.fn()}
      lesson={{
        state: 'lesson',
        kind: 'LEARNING_ACTIVITY',
        subject: 'math',
        subjectLabel: 'Maths',
        sessionId: lesson.id,
        expires_at: new Date(Date.now() + 60000).toISOString(),
        child: null,
        review: true,
        placement: lesson.id,
        version: 1,
        title: 'Addition',
        instruction: '',
        first: null,
        layout: 'cards',
        accent: 'ink',
        typography: 'rounded',
        background: 'sky',
        elements: [row],
      }}
    />,
  );
  const tap = async (label: string) => {
    await act(async () => tree.root.findAllByProps({ accessibilityLabel: label })[0].props.onPress());
  };
  const screen = () => JSON.stringify(tree.toJSON());
  await tap('1');
  expect(finishElement).toHaveBeenCalledWith(identity, lesson.id, 'q', 0);
  expect(screen()).toContain('You subtracted. Try adding.');
  await tap('12');
  expect(screen()).not.toContain('You subtracted.');
  expect(screen()).toContain('Try another answer.');
  await tap('7');
  expect(screen()).not.toContain('Try another answer.');
  expect(screen()).toContain('Count three more from four.');
});

test('only live camera scans protected identities and locks repeated callbacks', async () => {
  const scanned = jest.fn().mockResolvedValue(null);
  (prepareCamera as jest.Mock).mockResolvedValue(scanned);
  await render(<Scanner />);
  const scan = tree.root.findByType('CameraView').props.onBarcodeScanned;
  const data = 'SIMS1P-' + 'A'.repeat(32);
  await act(async () => {
    await Promise.all([scan({ data }), scan({ data })]);
  });
  expect(scanned).toHaveBeenCalledTimes(1);
  expect(scanned).toHaveBeenCalledWith(data);
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(tree.root.findAllByType('CameraView')).toHaveLength(0);
  expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('being prepared');
  expect(JSON.stringify(tree.toJSON())).toContain('Coming soon');
  await act(async () =>
    tree.root
      .findAll(
        (n: { props: { accessibilityLabel?: string; onPress?: () => void } }) =>
          n.props.accessibilityLabel === 'Scan another page' && !!n.props.onPress,
      )[0]
      .props.onPress(),
  );
  expect(tree.root.findAllByType('CameraView')).toHaveLength(1);
  await unmount();
  await render(<MediaLearning />);
  expect(tree.root.findAllByType(Player)).toHaveLength(0);
  expect(api.post).not.toHaveBeenCalled();
});
test('a reading scan releases the camera, confirms the active child and forgets the passage at expiry', async () => {
  const child = lesson.id;
  const previous = mockUser.portalContexts;
  mockUser.portalContexts = { activeContext: { student_id: child, display_name: 'Mira' } } as typeof previous;
  const close = jest.fn();
  const line = 'Small birds fly.';
  const result = {
    grant: {
      state: 'reading',
      kind: 'ENGLISH_FLUENCY',
      child,
      chapter: 'Birds',
      goal: 'Read the line aloud.',
      mode: 'sentence',
      sessionId: 'proof',
      expires_at: new Date(Date.now() + 30000).toISOString(),
      units: [{ turn: 'child', text: line }],
      version: 1,
    },
    close,
  };
  (prepareCamera as jest.Mock).mockResolvedValue(async () => result);
  try {
    await render(<Scanner />);
    const scan = tree.root.findByType('CameraView').props.onBarcodeScanned;
    await act(async () => scan({ data: 'SIMS1P-' + 'A'.repeat(32) }));
    const page = () => JSON.stringify(tree.toJSON());
    expect(tree.root.findAllByType('CameraView')).toHaveLength(0);
    expect(page()).not.toContain(line);
    await press('Continue with Mira');
    expect(page()).toContain(line);
    expect(page()).toContain('Read now');
    expect(mockRouter.push).not.toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30001);
    });
    expect(close).toHaveBeenCalledTimes(1);
    expect(page()).not.toContain(line);
    expect(page()).toContain('Session expired');
  } finally {
    mockUser.portalContexts = previous;
  }
});
test('account change closes a late scan without playing it for the next account', async () => {
  let finish!: (grant: unknown) => void;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const close = jest.fn();
  (prepareCamera as jest.Mock).mockResolvedValue(() => pending);
  await render(<Scanner />);
  const scan = tree.root.findByType('CameraView').props.onBarcodeScanned;
  await act(async () => {
    void scan({ data: 'SIMS1P-' + 'C'.repeat(32) });
  });
  await act(async () => {
    resetScanners();
    finish({ close });
  });
  expect(close).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType('CameraView')).toHaveLength(0);
  expect(tree.root.findAllByType(Player)).toHaveLength(0);
  expect(mockRouter.push).not.toHaveBeenCalled();
});
test('signed out and unsupported clients cannot start a lesson', async () => {
  mockSignedIn = false;
  await render(<Scanner />);
  expect(tree.root.findAllByType('CameraView')).toHaveLength(0);
  await unmount();
  mockSignedIn = true;
  (prepareCamera as jest.Mock).mockRejectedValue(Error('offline'));
  await render(<Scanner />);
  await act(async () =>
    tree.root.findByType('CameraView').props.onBarcodeScanned({ data: 'SIMS1P-' + 'B'.repeat(32) }),
  );
  expect(JSON.stringify(tree.toJSON())).toContain('supported, online');
  expect(mockRouter.push).not.toHaveBeenCalled();
});
test('generic QR still opens and protected parsing is exact', async () => {
  const code = 'SIMS1P-' + 'F'.repeat(32);
  expect(cameraPayload(code)).toBe(code);
  const alias = 'https://learn.nexsyrus.com/q/' + mockToken;
  expect(cameraPayload(alias, 'proof')).toBe(alias);
  expect(() => extractMediaToken(alias)).toThrow();
  for (const raw of [
    alias,
    alias + '?',
    code + ' ',
    code + '\n',
    code.replace('1P', '1S'),
    code.replace('1P', '1T'),
  ])
    expect(() => cameraPayload(raw)).toThrow();
  await render(<Scanner />);
  const token = 'qr_' + 'a'.repeat(43);
  await act(async () =>
    tree.root
      .findByType('CameraView')
      .props.onBarcodeScanned({ data: 'https://learn.nexsyrus.com/q/' + token }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/q/[token]',
    params: { token, scanContext: 'camera' },
  });
});
test('ordinary lessons retain provider and seek position, require ENDED at 95% and count only once', async () => {
  const ordinary = lessonVideo(lesson, mockUser)!;
  expect(lessonVideo(lesson, { ...mockUser, userId: 'other' })?.progressKey).not.toBe(ordinary.progressKey);
  expect(
    lessonVideo({ ...lesson, content_url: 'https://youtu.be/AbCdEfGhI_1' }, mockUser)?.progressKey,
  ).not.toBe(ordinary.progressKey);
  await render(
    <Player
      visible
      material={ordinary}
      theme={lightTheme}
      isDark={false}
      onProgressUpdated={() => {}}
      onClose={() => {}}
    />,
  );
  const tick = async (t: number) => {
    mockTime = t;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(320);
    });
  };
  await act(async () => provider().onReady());
  await tick(2);
  await tick(4);
  await tick(20);
  expect(mockSeek).toHaveBeenCalledWith(4, true);
  await unmount();
  mockSeek.mockClear();
  await render(
    <Player
      visible
      material={ordinary}
      theme={lightTheme}
      isDark={false}
      onProgressUpdated={() => {}}
      onClose={() => {}}
    />,
  );
  expect(tree.root.findByType(Player).props.material.progressKey).toBe(ordinary.progressKey);
  expect(provider().videoId).toBe('M7lc1UVf-VE');
  expect(provider().useLocalHTML).toBe(true);
  expect(provider().baseUrlOverride).toBe('https://com.school.test/');
  await act(async () => provider().onReady());
  expect(mockSeek).toHaveBeenCalledWith(4, true);
  for (let i = 7; i <= 94; i += 3) await tick(i);
  await act(async () => provider().onChangeState('ended'));
  const views = () => (api.post as jest.Mock).mock.calls.filter(([path]) => path.endsWith('/view'));
  expect(views()).toHaveLength(0);
  await tick(95);
  expect(views()).toHaveLength(0);
  await act(async () => {
    await provider().onChangeState('ended');
    await provider().onChangeState('ended');
  });
  expect(views()).toHaveLength(1);
  expect(views()[0][0]).toBe('/lms/material/' + lesson.id + '/view');
  expect(views()[0][1]).toEqual({ videoId: 'M7lc1UVf-VE' });
});
test('ordinary media progress separates sources, and distinguishes provider failures', () => {
  const d = {
    smart: false,
    sourceVersionId: 'A',
    learnerId: 'L',
    qrId: 'p1',
    metadata: {},
    playbackMode: 'mp4',
  } as MediaPlaybackDescriptor;
  expect(mediaVideo(d, 'user').id).not.toEqual(mediaVideo({ ...d, sourceVersionId: 'B' }, 'user').id);
  expect(youtubeError('100')).toMatch(/private/);
  for (const code of ['101', '150']) expect(youtubeError(code)).toMatch(/blocked/);
  expect(youtubeError('153')).toMatch(/identify/);
  expect(youtubeError('network')).toMatch(/connection/);
});

test('tap to play, blocked embeds, retry, reporting and duplicate callbacks stay in the original player', async () => {
  const onReport = jest.fn(async () => true),
    onMediaEvent = jest.fn();
  const d = {
    smart: false,
    sessionId: lesson.id,
    sourceVersionId: 'source',
    qrId: 'placement',
    learnerId: 'child',
    metadata: {},
    title: 'Standalone',
    duration: 100,
    playbackMode: 'youtube',
    playbackAuthorization: { videoId: 'M7lc1UVf-VE' },
    progress: { positionSeconds: 6, watchedSeconds: 0 },
  } as unknown as MediaPlaybackDescriptor;
  await render(
    <Player
      visible
      material={mediaVideo(d, 'user')}
      theme={lightTheme}
      isDark={false}
      onProgressUpdated={() => {}}
      onClose={() => {}}
      onMediaEvent={onMediaEvent}
      onReport={onReport}
    />,
  );
  expect(provider().play).toBe(false);
  await act(async () => {
    await provider().onReady();
    await provider().onChangeState('paused');
  });
  expect(mockSeek).toHaveBeenCalledWith(6, true);
  expect(onMediaEvent).not.toHaveBeenCalled();
  await act(async () => provider().onError('150'));
  await press('Report this video');
  expect(onReport).toHaveBeenCalledTimes(1);
  await press('Retry');
  await act(async () => {
    await provider().onReady();
    await provider().onChangeState('playing');
    await provider().onChangeState('playing');
  });
  expect(provider().play).toBe(true);
  await act(async () => {
    await provider().onChangeState('paused');
    await provider().onChangeState('paused');
  });
  await unmount();
  expect(onMediaEvent.mock.calls.map(([name]) => name)).toEqual([
    'playback_failed',
    'playback_started',
    'playback_paused',
  ]);
  expect(onMediaEvent.mock.calls[1].slice(1)).toEqual([6, 0]);
  expect(api.post).not.toHaveBeenCalled();
});

async function press(title: string) {
  let node = tree.root.findAllByType(Text).find((n: any) => n.props.children === title);
  while (node && !node.props.onPress) node = node.parent;
  expect(node).toBeTruthy();
  await act(async () => {
    await node.props.onPress();
  });
}

async function linkedLesson(link: object, review = false) {
  const session = {
    grant: {
      sessionId: 'scanner-session',
      title: 'Plants',
      position: 0,
      start: 0,
      watched: 0,
      review,
      link,
      expires_at: new Date(Date.now() + 900000).toISOString(),
    },
    progress: jest.fn().mockResolvedValue({ accepted: true }),
    approveReview: jest.fn().mockResolvedValue({ reviewed: true }),
    close: jest.fn(),
  };
  (prepareCamera as jest.Mock).mockResolvedValue(async () => session);
  await render(<Scanner />);
  await act(async () =>
    tree.root
      .findByType('CameraView')
      .props.onBarcodeScanned({ data: (review ? 'SIMS1R-' : 'SIMS1P-') + 'D'.repeat(32) }),
  );
  expect(tree.root.findAllByType('CameraView')).toHaveLength(0);
  expect(mockRouter.push).not.toHaveBeenCalled();
  return session;
}
test('a verified YouTube scan renders in the existing LMS and review follows measured completion', async () => {
  const session = await linkedLesson({ provider: 'youtube', videoId: 'M7lc1UVf-VE' }, true);
  expect(provider().videoId).toBe('M7lc1UVf-VE');
  expect(tree.root.findByType(Player).props.reviewAction).toBeUndefined();
  await act(async () => provider().onReady());
  await act(async () => provider().onChangeState('playing'));
  for (let i = 1; i <= 100; i++) {
    mockTime = i;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
  }
  await act(async () => provider().onChangeState('ended'));
  expect(session.progress).toHaveBeenCalledWith('playback_completed', 100, expect.any(Number), 100);
  await press('Approve this draft');
  expect(session.approveReview).toHaveBeenCalledTimes(1);
  expect(session.close).toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});
test.each([
  ['mp4', undefined],
  ['hls', 'm3u8'],
  ['dash', 'mpd'],
])('a verified %s link uses the native adapter with no browser fallback', async (playbackMode, ext) => {
  const url = 'https://cdn.example.net/play?sig=%2F+X';
  const session = await linkedLesson({ provider: 'direct_url', url, playbackMode });
  const native = () => tree.root.findByType('NativeVideo').props;
  expect(native().source.uri).toBe(url);
  expect(native().source.overrideFileExtensionAndroid).toBe(ext);
  expect(tree.root.findAllByType('YT')).toHaveLength(0);
  await act(async () => native().onError());
  expect(JSON.stringify(tree.toJSON())).toContain('check the link');
  await press('Retry');
  expect(native().source.uri).toBe(url);
  await act(async () => {
    native().onPlaybackStatusUpdate({
      isLoaded: true,
      positionMillis: 0,
      durationMillis: 90000,
      isPlaying: true,
    });
  });
  expect(session.progress).toHaveBeenCalledWith('playback_started', 0, 0, expect.any(Number));
  await act(async () => {
    resetScanners();
  });
  expect(session.close).toHaveBeenCalled();
  expect(tree.root.findAllByType('NativeVideo')).toHaveLength(0);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});
