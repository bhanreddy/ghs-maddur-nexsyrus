/* eslint-disable import/first, @typescript-eslint/no-require-imports */
import React from 'react';
import { AppState, Platform } from 'react-native';
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPush = jest.fn();
const mockRoutes = [
  { name: 'welcome', key: 'w' },
  { name: 'login', key: 'l' },
];
const mockNav = { isFocused: () => true, getState: () => ({ routes: mockRoutes }) };
let mockKey = 'w';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useNavigation: () => mockNav,
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ key: mockKey }) }));
jest.mock('react-native-reanimated', () => ({
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  useAnimatedStyle: (cb: () => object) => cb(),
  withTiming: jest.fn(() => 1),
  cancelAnimation: jest.fn(),
}));
jest.mock('../../../modules/entrance-haptics', () => ({
  playEntrance: jest.fn(),
  prepareEntrance: jest.fn(),
  cancelEntrance: jest.fn(),
}));
import { playEntrance, prepareEntrance, cancelEntrance } from '../../../modules/entrance-haptics';
import { withTiming } from 'react-native-reanimated';
import { useWelcomeZoom, useLoginZoom, WelcomeTransitionProvider } from './WelcomeTransition';
import {
  ENTRANCE_GAINS,
  ENTRANCE_MS,
  ENTRANCE_ONSETS,
  springProgress,
  welcomeBehindLogin,
} from './entranceMotion';

let source: ReturnType<typeof useWelcomeZoom>;
let target: ReturnType<typeof useLoginZoom>;
let root: ReturnType<typeof renderer.create>;
function Welcome({ reduce }: { reduce: boolean }) {
  source = useWelcomeZoom(!reduce);
  return null;
}
function Login({ reduce }: { reduce: boolean }) {
  target = useLoginZoom(reduce);
  return null;
}
function mount(page: 'w' | 'l', reduce = false) {
  mockKey = page;
  const view = (
    <WelcomeTransitionProvider>
      {page === 'w' ? <Welcome reduce={reduce} /> : <Login reduce={reduce} />}
    </WelcomeTransitionProvider>
  );
  act(() => {
    if (root) root.update(view);
    else root = renderer.create(view);
  });
}
beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  root = null;
});
afterEach(() => {
  if (root) act(() => root.unmount());
});

it('prewarms silently, debounces navigation and plays once only after layout', () => {
  mount('w');
  source.prepare?.();
  expect(prepareEntrance).toHaveBeenCalledTimes(1);
  source.openLogin();
  source.openLogin();
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith('/login');
  mount('l');
  expect(playEntrance).not.toHaveBeenCalled();
  expect(target.surface.opacity).toBe(0);
  expect(target.sharesCampus).toBe(true);
  expect(target.progress).toBe(source.progress);
  target.onLayout();
  target.onLayout();
  expect(withTiming).toHaveBeenCalledWith(1, { duration: ENTRANCE_MS, easing: springProgress });
  expect(playEntrance).toHaveBeenCalledTimes(1);
  expect(playEntrance).toHaveBeenCalledWith(ENTRANCE_ONSETS, ENTRANCE_GAINS);
  mount('w');
  expect(cancelEntrance).toHaveBeenCalled();
});

it('keeps direct login and reduced motion immediately visible and silent', () => {
  mount('l');
  target.onLayout();
  expect(target.sharesCampus).toBe(false);
  expect(target.progress.value).toBe(1);
  expect(target.surface.opacity).toBe(1);
  mount('w', true);
  source.prepare?.();
  source.openLogin();
  mount('l', true);
  target.onLayout();
  expect(source.progress.value).toBe(1);
  expect(target.surface.opacity).toBe(1);
  expect(withTiming).not.toHaveBeenCalled();
  expect(prepareEntrance).not.toHaveBeenCalled();
  expect(playEntrance).not.toHaveBeenCalled();
});

it('cancels on backgrounding and never replays on a second layout', () => {
  const subscribe = jest.spyOn(AppState, 'addEventListener');
  try {
    mount('w');
    source.openLogin();
    mount('l');
    target.onLayout();
    const handler = subscribe.mock.calls.find(([event]) => event === 'change')![1];
    handler('background');
    expect(cancelEntrance).toHaveBeenCalled();
    target.onLayout();
    expect(playEntrance).toHaveBeenCalledTimes(1);
  } finally {
    subscribe.mockRestore();
  }
});

it.each([true, false])('waits for Android to paint the new route and respects an early exit (exit=%s)', (exit) => {
  const platform = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
  const frames = new Map<number, (time: number) => void>();
  let id = 0;
  const schedule = jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.set(++id, callback);
    return id;
  });
  const cancel = jest.spyOn(global, 'cancelAnimationFrame').mockImplementation((token) => {
    frames.delete(token);
  });
  const subscribe = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const nextFrame = () => {
    const callbacks = Array.from(frames.values());
    frames.clear();
    callbacks.forEach((callback) => callback(0));
  };
  try {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    mount('w');
    source.openLogin();
    mount('l');
    target.onLayout();
    nextFrame();
    expect(playEntrance).not.toHaveBeenCalled();
    if (exit) mount('w');
    nextFrame();
    expect(playEntrance).toHaveBeenCalledTimes(exit ? 0 : 1);
    expect(withTiming).toHaveBeenCalledTimes(exit ? 0 : 1);
  } finally {
    Object.defineProperty(Platform, 'OS', platform);
    schedule.mockRestore();
    cancel.mockRestore();
    subscribe.mockRestore();
  }
});

it('only changes presentation for the immediate welcome to login pair', () => {
  expect(welcomeBehindLogin(mockRoutes, 'l')).toBe('w');
  expect(welcomeBehindLogin(mockRoutes.slice(1), 'l')).toBeUndefined();
  expect(welcomeBehindLogin([{ name: 'settings', key: 's' }, mockRoutes[1]], 'l')).toBeUndefined();
});

it('lands with zero speed, after a quiet gap and one stronger detent', () => {
  const samples = Array.from({ length: 101 }, (_, i) => springProgress(i / 100));
  expect(samples[0]).toBe(0);
  expect(samples[100]).toBeCloseTo(1, 8);
  expect(samples[100] - samples[99]).toBeLessThan(0.0001);
  expect(samples).toEqual([...samples].sort((a, b) => a - b));
  const gaps = ENTRANCE_ONSETS.slice(1).map((ms, i) => ms - ENTRANCE_ONSETS[i]);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(20);
  expect(gaps.slice(2)).toEqual(gaps.slice(2).sort((a, b) => a - b));
  expect(ENTRANCE_ONSETS.at(-1)).toBe(ENTRANCE_MS);
  expect(Math.max(...ENTRANCE_GAINS.slice(0, -1))).toBeLessThanOrEqual(0.25);
  expect(ENTRANCE_GAINS.at(-1)).toBeGreaterThan(Math.max(...ENTRANCE_GAINS.slice(0, -1)));
});
