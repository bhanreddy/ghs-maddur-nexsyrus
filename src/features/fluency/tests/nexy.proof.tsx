/* eslint-disable @typescript-eslint/no-require-imports */
// Run from the sibling backend with NEXY_MOBILE_PROOF=1. No scanner entry point in the build.
import React from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CameraView } from 'expo-camera';
import { api } from '../../../services/apiClient';
import { SubjectLibrary } from '../../media/LearningActivity';
import Scanner from '../../../../app/learning/scan';
import { readingQueue } from '../application/readingQueue';

// Jest provides a separate process object without the fork's IPC listeners.
const ipc = process.getBuiltinModule('node:process');
let seq = 0;
function send(path: string, body: unknown = {}) {
  const id = ++seq;
  return new Promise<any>((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('No proof reply for ' + path.split('/').at(-1))), 3500);
    const onMessage = (reply: any) => {
      if (reply.id !== id) return;
      clearTimeout(timeout);
      ipc.off('message', onMessage);
      if (reply.error) reject(new Error(reply.error));
      else resolve(reply.data);
    };
    ipc.on('message', onMessage);
    ipc.send!({ id, path, body });
  });
}
let mockChild: string;
let mockConnect: (state: { isConnected: boolean }) => void;
const mockStore = new Map<string, string>();
jest.mock('../../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      userId: 'parent',
      schoolId: 1,
      role: { code: 'parent' },
      portalContexts: { activeContext: { display_name: 'Mira', student_id: mockChild } },
    },
  }),
}));
jest.mock('../../../hooks/useTheme', () => ({
  useTheme: () => ({ theme: require('../../../theme/themes').lightTheme }),
}));
jest.mock('../../../hooks/useStudentQuery', () => ({ useStudentQuery: () => ({}) }));
jest.mock('../../../services/apiClient', () => ({ api: { post: jest.fn(), delete: async () => {} } }));
jest.mock('../../../components/lms/LMSVideoModal', () => 'Video');
jest.mock('expo-camera', () => ({ CameraView: 'Camera', useCameraPermissions: () => [{ granted: true }] }));
jest.mock('expo-router', () => ({
  useRouter: () => ({}),
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));
jest.mock('expo-haptics', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: (callback: typeof mockConnect) => {
    mockConnect = callback;
    return () => {};
  },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k),
  setItemAsync: async (k: string, v: string) => mockStore.set(k, v),
  deleteItemAsync: async (k: string) => mockStore.delete(k),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));
jest.mock('../../../../modules/smartqr-integrity', () => ({
  integrity: {
    prepare: async () => 'a'.repeat(64),
    evidence: async (_: string, body: string) => ({
      test: jest.requireActual('node:crypto').createHash('sha256').update(body).digest('hex'),
    }),
  },
}));
jest.mock('../../intelligence-compiler/androidAnswerVoice', () => ({
  androidAnswerVoice: {
    available: async () => true,
    speak: (_: string, locale: string, done: (failed: boolean) => void) => done(false),
    stop: async () => {},
  },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('expo-av', () => ({ Audio: {} }));

test(
  process.env.PROOF_ACTIVITY === 'subjects'
    ? 'Scan Book → rotating Maths model → E-Content → EVS matching and sequencing'
    : process.env.PROOF_ACTIVITY === 'smart'
      ? 'Scan Book → story → Read Aloud → library → quiz and progress'
      : 'proof release through school scanner and offline reread to private history',
  async () => {
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    const fixture = await send('fixture');
    mockChild = fixture.child;
    (api.post as jest.Mock).mockImplementation(send);
    let tree!: ReactTestRenderer;
    const page = () => JSON.stringify(tree.toJSON());
    const press = async (label: string) => {
      const button = tree.root.findAll((n) => n.props.accessibilityLabel === label && !!n.props.onPress)[0];
      if (!button) throw Error('Button missing ' + label);
      await act(async () => {
        await button.props.onPress();
      });
    };
    await act(async () => {
      tree = create(<Scanner />);
    });
    try {
      await act(async () =>
        tree.root.findByType(CameraView).props.onBarcodeScanned({ data: fixture.payload }),
      );
      expect(tree.root.findAllByType(CameraView)).toHaveLength(0);
      expect(page()).not.toContain('Aarav');
      await press('Continue with Mira');
      if (['smart', 'subjects'].includes(process.env.PROOF_ACTIVITY || '')) {
        const until = async (label: string) => {
          for (let tries = 0; tries < 100; tries++) {
            if (page().includes(label)) return;
            await act(async () => {
              await new Promise((resolve) => setTimeout(resolve, 20));
            });
          }
          throw Error('Waiting for ' + label + ' failed. ' + page().slice(-650));
        };
        if (process.env.PROOF_ACTIVITY === 'subjects') {
          await until('Start with 3.');
          const before = page();
          await press('Turn right');
          expect(page()).not.toBe(before);
          await press('Next step');
          await press('Show result');
          expect(page()).toContain('3 + 2 = 5');
          await press('I’m done');
          await until('Lesson complete!');
          await act(async () => tree.update(<SubjectLibrary />));
          await press('E-Content');
          await until('Environmental Studies');
          await press('Environmental Studies');
          await until('Environmental Studies practice');
          await press('Environmental Studies practice');
          await until('Continue with Mira');
          await press('Continue with Mira');
          await press('Who lives where?');
          await until('Hive');
          for (const target of ['Hive', 'Nest', 'Burrow', 'Check answer']) await press(target);
          await until('Animals use different shelters');
          await press('Continue');
          await press('A seed grows');
          await until('Sprout');
          for (const target of ['Seed', 'Sprout', 'Young plant', 'Flowering plant', 'Check answer'])
            await press(target);
          await until('A sprout grows');
          await press('Continue');
          return;
        }
        expect(page()).toContain('Catch the ball');
        await press('The little ball');
        await until('I catch it');
        (api.post as jest.Mock).mockRejectedValueOnce(Error('Connection interrupted'));
        await press('I’m done');
        await until('Could not connect');
        expect(page()).toContain('I catch it');
        await press('I’m done');
        await until('Step 2');
        await press('Read with Nexy');
        await until('Read now');
        await press('Read now');
        await press('Mark phrase');
        await press('Mark phrase and finish');
        await press('Finish');
        await until('Step 3');
        await act(async () => tree.update(<SubjectLibrary />));
        await press('E-Content');
        await until('Catch the ball');
        await press('Catch the ball');
        await until('Continue with Mira');
        await press('Continue with Mira');
        await press('Pick a colour');
        await until('Blue');
        await press('Blue');
        await until('Try another answer');
        await press('Red');
        await until('Yes! The ball is red.');
        await press('Continue');
        expect(page()).toContain('Lesson complete!');
        return;
      }
      expect(page()).toContain('a sturdy safety helmet');
      await act(async () => mockConnect({ isConnected: false }));
      for (const label of [
        'Listen first',
        'My turn',
        'Mark phrase',
        'Practise this phrase',
        'Listen to phrase',
        'Try the whole line',
        'Mark phrase',
        'Mark phrase',
        'Mark phrase and finish',
        'For parents',
        'Save to private history',
      ])
        await press(label);
      expect(mockStore.size).toBe(1);
      expect(page()).toContain('Saved on this phone');
      expect(api.post).toHaveBeenCalledTimes(4);
      const queue = readingQueue({ authUserId: 'parent', schoolId: 1, contextId: null, child: mockChild });
      await act(async () => {
        mockConnect({ isConnected: true });
        await queue.flush();
      });
      expect(mockStore.size).toBe(0);
      expect(api.post).toHaveBeenCalledTimes(8);
      await queue.flush();
      expect(api.post).toHaveBeenCalledTimes(8);
      await press('Finish');
      expect(page()).not.toContain('Aarav');
    } finally {
      await act(async () => tree.unmount());
    }
  },
);
