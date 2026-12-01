/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { AccessibilityInfo, View } from 'react-native';
import AttendanceActionButton from './AttendanceActionButton';
const { create, act } = require('react-test-renderer');
let mockPan: any;
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../../theme/types').defaultLightTheme }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return { ...mock, useSharedValue: (value: unknown) => require('react').useRef({ value }).current, runOnJS: (fn: unknown) => fn };
});
jest.mock('react-native-gesture-handler', () => ({
  Gesture: jest.requireActual('react-native-gesture-handler').Gesture,
  GestureDetector: ({ gesture, children }: any) => { mockPan = gesture; return children; },
}));
let tree: any;
const onPress = jest.fn();
async function mount(props: Record<string, unknown> = {}) {
  await act(async () => { tree = create(<AttendanceActionButton label="Check in" onPress={onPress} interaction="swipe" {...props} />); });
  const track = tree.root.findAllByType(View).find((node: any) => node.props.onLayout && node.props.accessible);
  act(() => track.props.onLayout({ nativeEvent: { layout: { width: 320 } } }));
  return track;
}
function drag(distance: number, end = true) {
  const pan = mockPan;
  pan.handlers.onBegin({ absoluteX: 40 });
  pan.handlers.onUpdate({ absoluteX: 40 + distance, translationX: distance, velocityX: 2000 });
  if (end) pan.handlers.onEnd({}, true);
  pan.handlers.onFinalize({}, end);
}
beforeEach(() => {
  onPress.mockReset();
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => { act(() => tree?.unmount()); jest.restoreAllMocks(); });

it.each(['Check in', 'Check out'])('requires a full swipe and release for %s', async label => {
  await mount({ label });
  act(() => drag(100));
  expect(onPress).not.toHaveBeenCalled();
  await act(async () => drag(260));
  expect(onPress).toHaveBeenCalledTimes(1);
});
it.each([-100, 0, 200, 238])('does not confirm an incomplete or reversed swipe of %s points', async distance => {
  await mount();
  await act(async () => drag(distance));
  expect(onPress).not.toHaveBeenCalled();
});
it('cancels without confirming even when a cancelled drag reached the end', async () => {
  await mount();
  act(() => drag(260, false));
  expect(onPress).not.toHaveBeenCalled();
  await act(async () => drag(260));
  expect(onPress).toHaveBeenCalledTimes(1);
});
it('includes finger movement consumed by gesture activation before tracking starts', async () => {
  await mount();
  await act(async () => {
    mockPan.handlers.onBegin({ absoluteX: 40 });
    mockPan.handlers.onUpdate({ absoluteX: 300, translationX: 185 });
    mockPan.handlers.onEnd({}, true);
    mockPan.handlers.onFinalize({}, true);
  });
  expect(onPress).toHaveBeenCalledTimes(1);
});
it('locks repeated swipes until verification settles, then allows retry', async () => {
  let finish!: () => void;
  onPress.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
  await mount();
  act(() => { drag(260); drag(260); });
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(mockPan.config.enabled).toBe(false);
  await act(async () => { finish(); });
  await act(async () => drag(260));
  expect(onPress).toHaveBeenCalledTimes(2);
});
it.each([{ disabled: true }, { loading: true }])('blocks gestures and accessibility activation when unavailable: %j', async props => {
  const track = await mount(props);
  expect(mockPan.config.enabled).toBe(false);
  await act(async () => track.props.onAccessibilityTap());
  expect(onPress).not.toHaveBeenCalled();
});
it('cancels an active swipe if the track resizes', async () => {
  const track = await mount();
  act(() => {
    mockPan.handlers.onBegin({ absoluteX: 40 });
    mockPan.handlers.onUpdate({ absoluteX: 240 });
    track.props.onLayout({ nativeEvent: { layout: { width: 280 } } });
    mockPan.handlers.onUpdate({ absoluteX: 300 });
    mockPan.handlers.onEnd({}, true);
    mockPan.handlers.onFinalize({}, true);
  });
  expect(onPress).not.toHaveBeenCalled();
});
it('provides a standard activation button when a screen reader is enabled', async () => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  await act(async () => { tree = create(<AttendanceActionButton label="Check out" onPress={onPress} interaction="swipe" />); });
  const button = tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Check out' && typeof node.props.onPress === 'function')[0];
  expect(button.props.accessibilityLabel).toBe('Check out');
  await act(async () => button.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
});
it('keeps ordinary tap actions working for phone setup and confirmation retries', async () => {
  await act(async () => { tree = create(<AttendanceActionButton label="Retry confirmation" onPress={onPress} />); });
  act(() => tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Retry confirmation' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
});
