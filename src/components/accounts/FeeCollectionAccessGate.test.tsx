import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import FeeCollectionAccessGate from './FeeCollectionAccessGate';
import { FeeCollectionAccessService } from '../../services/feeCollectionAccessService';

const { create, act } = require('react-test-renderer');
let mockUserId = 'accounts-user';
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { userId: mockUserId } }) }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: { colors: {
  background: '#fff', text: '#111', textSecondary: '#666', primary: '#246',
} } }) }));
jest.mock('../../contexts/AccountsWebChromeContext', () => ({ useAccountsWebChrome: () => ({ shellActive: false }) }));
jest.mock('../AdminHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('../AppTextInput', () => ({ __esModule: true,
  default: (props: any) => require('react').createElement('TextInput', props),
}));
jest.mock('../../services/feeCollectionAccessService', () => ({ FeeCollectionAccessService: {
  check: jest.fn(), request: jest.fn(),
} }));
const check = jest.mocked(FeeCollectionAccessService.check);
const request = jest.mocked(FeeCollectionAccessService.request);
const denied = { allowed: false, code: 'FEE_COLLECTION_OUT_OF_HOURS', message: 'Collect Fee is available only during school hours.' };
let tree: any;
function screen() {
  return <FeeCollectionAccessGate><Text testID="payment-form">Payment form</Text></FeeCollectionAccessGate>;
}
async function render() {
  await act(async () => { tree = create(screen()); });
}
function hasForm() { return tree.root.findAllByProps({ testID: 'payment-form' }).length > 0; }
function button(label: string) {
  return tree.root.findAllByType(TouchableOpacity).find((node: any) =>
    node.findAllByType(Text).some((text: any) => text.props.children === label));
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockUserId = 'accounts-user';
  check.mockResolvedValue(denied);
  request.mockResolvedValue({});
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.useRealTimers();
});

it('keeps the collection form hidden until the server allows collection', async () => {
  let resolve!: (access: { allowed: boolean }) => void;
  check.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await render();
  expect(hasForm()).toBe(false);
  await act(async () => { resolve({ allowed: true }); });
  expect(hasForm()).toBe(true);
});

it('shows a local restriction and lets the user return to Accounts', async () => {
  await render();
  expect(hasForm()).toBe(false);
  expect(JSON.stringify(tree.toJSON())).toContain('Collect Fee is closed');
  await act(async () => button('Back to Accounts').props.onPress());
  expect(mockReplace).toHaveBeenCalledWith('/accounts/dashboard');
});

it('requests approval and unlocks on recheck after the administrator approves', async () => {
  await render();
  const input = tree.root.findByProps({ accessibilityLabel: 'Reason for after-hours fee collection' });
  await act(async () => input.props.onChangeText(' Parent arrived late '));
  await act(async () => button('Request collection access').props.onPress());
  expect(request).toHaveBeenCalledWith('Parent arrived late');
  expect(JSON.stringify(tree.toJSON())).toContain('Request sent.');
  check.mockResolvedValue({ allowed: true });
  await act(async () => button('Check again').props.onPress());
  expect(hasForm()).toBe(true);
});

it('rechecks an open collection screen and closes it when school hours end', async () => {
  check.mockResolvedValueOnce({ allowed: true }).mockResolvedValue(denied);
  await render();
  expect(hasForm()).toBe(true);
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(hasForm()).toBe(false);
  expect(check).toHaveBeenCalledTimes(2);
});

it('preserves approval request confirmation when a periodic access check overlaps it', async () => {
  let resolve!: (result: unknown) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await render();
  await act(async () => tree.root.findByProps({ accessibilityLabel: 'Reason for after-hours fee collection' }).props.onChangeText('Late parent'));
  act(() => { void button('Request collection access').props.onPress(); });
  await act(async () => { jest.advanceTimersByTime(60_000); });
  await act(async () => resolve({}));
  expect(JSON.stringify(tree.toJSON())).toContain('Request sent.');
});

it('does not remount an allowed payment form during a background recheck', async () => {
  check.mockResolvedValue({ allowed: true });
  await render();
  let resolve!: (access: { allowed: boolean }) => void;
  check.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(hasForm()).toBe(true);
  await act(async () => resolve({ allowed: true }));
  expect(hasForm()).toBe(true);
});

it('keeps collection closed if access cannot be verified', async () => {
  check.mockRejectedValue(new Error('Offline'));
  await render();
  expect(hasForm()).toBe(false);
  expect(JSON.stringify(tree.toJSON())).toContain('Unable to check fee collection access.');
});

it('discards another account\'s in-flight access decision after switching accounts', async () => {
  let resolve!: (access: { allowed: boolean }) => void;
  check.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await render();
  mockUserId = 'different-user';
  await act(async () => tree.update(screen()));
  await act(async () => resolve({ allowed: true }));
  expect(hasForm()).toBe(false);
});
