import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import CollectFeesScreen from '../../../app/accounts/fees/collect';
import CollectMultiFeesScreen from '../../../app/accounts/fees/collect-multi';
import { FeeService, type PreviousCollection } from '../../services/feeService';
import { showConfirm } from '../CustomAlert';

let mockParams: Record<string, string>;
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('../../../components/keyboard/KeyboardAwareScreen', () => 'KeyboardAwareScreen');
jest.mock('./FeeCollectionAccessGate', () => 'AccessGate');
jest.mock('../AdminHeader', () => 'Header');
jest.mock('../AppTextInput', () => 'Input');
jest.mock('../LogoLoader', () => 'Loader');
jest.mock('../../contexts/AccountsWebChromeContext', () => ({ useAccountsWebChrome: () => ({ shellActive: false }) }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: {}, isDark: false }) }));
jest.mock('../../utils/pdfGenerator', () => ({}));
jest.mock('../../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../CustomAlert', () => ({ showConfirm: jest.fn(), showSuccess: jest.fn(), showError: jest.fn() }));
jest.mock('../../services/apiClient', () => ({ APIError: Error }));
jest.mock('../../services/defaulterService', () => ({ DefaulterService: { listForStudent: async () => [] } }));
jest.mock('../../services/feeService', () => ({ FeeService: {
  getPreviousCollections: jest.fn(), collectFee: jest.fn(), collectMultipleFees: jest.fn(),
} }));

const today: PreviousCollection = {
  total_amount: '1000.00', collected_by: 'Anita Rao', receipt_no: 'RCT-101',
  collection_date: '26-12-26', collection_time: '09:05', is_today: true,
};
const earlier = { ...today, total_amount: 500.25, collection_date: '25-12-26', is_today: false };
const history = jest.mocked(FeeService.getPreviousCollections);
let tree: ReactTestRenderer;

async function render(screen = <CollectFeesScreen />) {
  await act(async () => { tree = create(screen); });
}
function alert() {
  return tree.root.findAllByType(View).find(node => node.props.accessibilityRole === 'alert');
}
function button(label: string) {
  return tree.root.findAllByType(TouchableOpacity).find(node =>
    node.findAllByType(Text).some(text => text.props.children === label))!;
}
async function enter(value: string, index = 0) {
  const input = tree.root.findAllByProps({ keyboardType: 'numeric' })[index];
  await act(async () => input.props.onChangeText(value));
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockParams = { studentId: 'student-1', feeId: 'fee-1', due: '2000', name: 'Student' };
  history.mockResolvedValue([today, earlier]);
  jest.mocked(showConfirm).mockResolvedValue(false);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.useRealTimers();
});

it('warns in red on a same-day quick fill, repeats the receipt on confirmation and respects Cancel', async () => {
  await render();
  expect(alert()).toBeUndefined();
  await act(async () => button('Half').props.onPress());
  expect(StyleSheet.flatten(alert()!.props.style).backgroundColor).toBe('#B91C1C');
  expect(alert()!.props.accessibilityLiveRegion).toBe('assertive');
  const message = '₹1,000 was collected on 26-12-26 at 09:05 by Anita Rao.';
  expect(alert()!.findByProps({ children: message })).toBeTruthy();
  await act(async () => button('Collect ₹1,000').props.onPress());
  expect(showConfirm).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Already collected today', type: 'danger', confirmText: 'Record again',
    message: expect.stringContaining(message + '\nReceipt RCT-101'),
  }));
  expect(FeeService.collectFee).not.toHaveBeenCalled();
});

it('shows amber for an older payment, clears on an edit, and permits a confirmed repeat', async () => {
  await render();
  await enter('500.25');
  expect(StyleSheet.flatten(alert()!.props.style).backgroundColor).toBe('#FFFBEB');
  expect(alert()!.findByProps({ children: '₹500.25 was collected on 25-12-26 at 09:05 by Anita Rao.' })).toBeTruthy();
  await enter('500.26');
  expect(alert()).toBeUndefined();
  await enter('');
  expect(alert()).toBeUndefined();
  await enter('500.25');
  expect(history).toHaveBeenCalledTimes(1);
  jest.mocked(showConfirm).mockResolvedValueOnce(true);
  jest.mocked(FeeService.collectFee).mockResolvedValueOnce({ status: 'posted', transaction: {
    id: 'new', amount: 500.25, paid_at: '2026-12-26T09:00:00Z', payment_method: 'cash', receipt_no: 'RCT-102',
  } });
  await act(async () => button('Collect ₹500.25').props.onPress());
  expect(showConfirm).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
  expect(FeeService.collectFee).toHaveBeenCalledWith(expect.objectContaining({ student_fee_id: 'fee-1', amount: 500.25 }));
});

it('compares the combined receipt total, never an individual line or an incomplete subtotal', async () => {
  mockParams.items = JSON.stringify([{ id: 'a', due: 500.25 }, { id: 'b', due: 499.75 }]);
  await render(<CollectMultiFeesScreen />);
  expect(alert()!.props.accessibilityLiveRegion).toBe('assertive');
  await act(async () => button('Collect ₹1,000 · 1 Receipt').props.onPress());
  expect(showConfirm).toHaveBeenCalledWith(expect.objectContaining({ type: 'danger' }));
  expect(FeeService.collectMultipleFees).not.toHaveBeenCalled();
  await enter('100', 1);
  expect(alert()).toBeUndefined();
  await enter('', 1);
  expect(alert()).toBeUndefined();
});

it('waits for history and ignores a late response for the previous student', async () => {
  let resolve!: (receipts: PreviousCollection[]) => void;
  history.mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValueOnce([]);
  mockParams.due = '1000';
  await render();
  expect(tree.root.findAllByType(TouchableOpacity).some(node => node.props.disabled === true)).toBe(true);
  mockParams.studentId = 'student-2';
  await act(async () => tree.update(<CollectFeesScreen />));
  expect(history).toHaveBeenLastCalledWith('student-2');
  await act(async () => resolve([today]));
  expect(alert()).toBeUndefined();
  expect(button('Collect ₹1,000').props.disabled).toBe(false);
  await act(async () => button('Collect ₹1,000').props.onPress());
  expect(showConfirm).toHaveBeenCalledWith(expect.objectContaining({ type: 'confirm', title: 'Confirm Payment' }));
});

it('distinguishes an unavailable history from no match without blocking collection', async () => {
  history.mockRejectedValueOnce(new Error('offline'));
  await render();
  expect(alert()!.findByProps({ children: 'Payment history unavailable' })).toBeTruthy();
  expect(button('Collect ₹2,000').props.disabled).toBe(false);
});

it('checks for a posted receipt after a timeout before the accountant retries', async () => {
  mockParams.due = '1000';
  history.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...today, collected_by: null }]);
  jest.mocked(showConfirm).mockResolvedValueOnce(true);
  jest.mocked(FeeService.collectFee).mockRejectedValueOnce(new Error('Timed out'));
  await render();
  expect(alert()).toBeUndefined();
  await act(async () => button('Collect ₹1,000').props.onPress());
  expect(history).toHaveBeenCalledTimes(2);
  expect(alert()!.findByProps({ children: '₹1,000 was collected on 26-12-26 at 09:05. Collector unknown.' })).toBeTruthy();
  expect(FeeService.collectFee).toHaveBeenCalledTimes(1);
});
