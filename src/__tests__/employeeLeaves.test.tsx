/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import AccountsLeaves from '../../app/accounts/leaves';
import LibraryLeaves from '../../app/library/leaves';
import ApplyLeave from '../../app/staff/leaves';
import AdminHeader from '../components/AdminHeader';
import StaffHeader from '../components/StaffHeader';
import AppDatePicker from '../components/AppDatePicker';
import AppTextInput from '../components/AppTextInput';
import ViewAsBanner from '../components/ViewAsBanner';
import { LeaveService } from '../services/commonServices';
const { act, create } = require('react-test-renderer');
const mockOpenMobileNav = jest.fn();
let mockShellActive = false;
let mockRole = 'accountant';
const mockUser = { userId: 'employee-1' };
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon', MaterialIcons: 'Icon' }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('../features/app-tour', () => ({ TourTarget: ({ children }: any) => children }));
jest.mock('../../components/keyboard/KeyboardAwareScreen', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../components/AdminHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/StaffHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/ViewAsBanner', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/AppDatePicker', () => ({
  __esModule: true, default: () => null,
  parseYMD: (value: string) => new Date(`${value}T12:00:00`),
  toYMD: (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`,
}));
jest.mock('../components/AppTextInput', () => ({ __esModule: true, default: 'ReasonInput' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false, theme: require('../theme/types').defaultLightTheme }) }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser, role: mockRole }) }));
jest.mock('../hooks/useFeatures', () => ({ useFeatures: () => ({ isEnabled: (key: string) => key === 'leave_mixed_days' }) }));
jest.mock('../hooks/useEffectiveStaffId', () => ({ useEffectiveStaffId: () => ({ isViewingAsAdmin: true, viewAsName: 'Previous staff' }) }));
jest.mock('../contexts/AccountsWebChromeContext', () => ({ useAccountsWebChrome: () => ({ shellActive: mockShellActive, openMobileNav: mockOpenMobileNav }) }));
jest.mock('../services/commonServices', () => ({ LeaveService: { getAll: jest.fn(), create: jest.fn() } }));
jest.mock('../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
let tree: any;
const allText = () => tree.root.findAllByType(Text).map((n: any) => n.props.children).flat().join(' ').replace(/\s+/g, ' ');
async function press(label: string) {
  let button = tree.root.findAllByType(Text).find((n: any) => n.props.children === label);
  while (button && typeof button.props.onPress !== 'function') button = button.parent;
  if (!button) throw new Error(`Missing button: ${label}`);
  await act(async () => { await button.props.onPress(); });
}
beforeEach(() => {
  jest.clearAllMocks();
  mockShellActive = false;
  mockRole = 'accountant';
  (LeaveService.getAll as jest.Mock).mockResolvedValue([]);
  (LeaveService.create as jest.Mock).mockResolvedValue({});
});
afterEach(() => { act(() => tree?.unmount()); });
it.each([
  ['accountant', AccountsLeaves], ['librarian', LibraryLeaves],
] as const)('submits own leave and reloads application history for %s', async (role, Screen) => {
  mockRole = role;
  await act(async () => { tree = create(<Screen />); });
  expect(LeaveService.getAll).toHaveBeenCalledWith({ limit: 100 });
  expect(tree.root.findAllByType(ViewAsBanner)).toHaveLength(0);
  await act(async () => {
    const dates = tree.root.findAllByType(AppDatePicker);
    dates[0].props.onChange('2026-11-20');
    dates[1].props.onChange('2026-11-20');
    tree.root.findByType(AppTextInput).props.onChangeText('Medical appointment');
  });
  (LeaveService.getAll as jest.Mock).mockResolvedValue([{
    id: 'leave-1', leave_type: 'sick', start_date: '2026-11-20', end_date: '2026-11-20',
    status: 'pending', reason: 'Medical appointment', half_day: false, created_at: '2026-11-16T08:00:00Z',
  }]);
  const label = tree.root.findAllByType(Text).find((n: any) => n.props.children === 'Submit request');
  let button = label;
  while (button && typeof button.props.onPress !== 'function') button = button.parent;
  expect(button).toBeDefined();
  await act(async () => { await button.props.onPress(); });
  expect(LeaveService.create).toHaveBeenCalledWith({
    leave_type: 'sick', start_date: '2026-11-20', end_date: '2026-11-20', half_day: false, reason: 'Medical appointment',
  });
  expect(LeaveService.getAll).toHaveBeenCalledTimes(2);
  expect(allText()).toContain('Request submitted');
  expect(allText()).toContain('Your leave request has been sent for review.');
  await press('View application');
  expect(allText()).toContain('Medical appointment');
});
it('keeps librarian navigation on the leave screen', async () => {
  mockRole = 'librarian';
  await act(async () => { tree = create(<LibraryLeaves />); });
  const headers = tree.root.findAllByType(StaffHeader);
  expect(headers).toHaveLength(1);
  expect(headers[0].props).toMatchObject({ portal: 'library', title: 'Apply Leave' });
});
it('opens the accounts drawer from the mobile leave screen', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  expect(tree.root.findAllByType(StaffHeader)).toHaveLength(0);
  tree.root.findByType(AdminHeader).props.onMenuPress();
  expect(mockOpenMobileNav).toHaveBeenCalled();
});
it('uses the existing accounts header on desktop', async () => {
  mockShellActive = true;
  await act(async () => { tree = create(<AccountsLeaves />); });
  expect(tree.root.findAllByType(AdminHeader)).toHaveLength(0);
  expect(tree.root.findAllByType(StaffHeader)).toHaveLength(0);
});
it('preserves the staff header when opened in the staff portal', async () => {
  await act(async () => { tree = create(<ApplyLeave />); });
  expect(tree.root.findByType(StaffHeader).props.title).toBe('Apply Leave');
  expect(tree.root.findAllByType(ViewAsBanner)).toHaveLength(1);
});

it('explains missing fields without sending an incomplete request', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await press('Submit request');
  expect(LeaveService.create).not.toHaveBeenCalled();
  expect(allText()).toContain('Choose a start and end date for your leave.');
  expect(allText()).toContain('Please add a short reason');
});
it('preserves the half-day choice for a date range and submits 2.5 days', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await act(async () => tree.root.findAllByType(AppDatePicker)[0].props.onChange('2026-11-20'));
  expect(tree.root.findAllByType(AppDatePicker)[1].props.value).toBe('2026-11-20');
  await press('Half day');
  expect(allText()).toContain('Half day of leave');
  await act(async () => tree.root.findAllByType(AppDatePicker)[1].props.onChange('2026-11-22'));
  expect(allText()).toContain('2.5 days of leave');
  await press('Morning');
  await act(async () => tree.root.findByType(AppTextInput).props.onChangeText('Family commitment'));
  await press('Submit request');
  expect(LeaveService.create).toHaveBeenCalledWith(expect.objectContaining({ half_day: true, end_date: '2026-11-22', half_day_date: '2026-11-20', half_day_period: 'morning' }));
});
it('preserves the draft when switching between requests and history', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await act(async () => tree.root.findByType(AppTextInput).props.onChangeText('Medical appointment'));
  await press('My applications');
  expect(allText()).toContain('Your time off starts here');
  await press('New request');
  expect(tree.root.findByType(AppTextInput).props.value).toBe('Medical appointment');
});
it('keeps entered details and explains a server rejection', async () => {
  (LeaveService.create as jest.Mock).mockRejectedValueOnce({ response: { data: { error: 'You have overlapping leave applications' } } });
  await act(async () => { tree = create(<AccountsLeaves />); });
  await act(async () => {
    tree.root.findAllByType(AppDatePicker)[0].props.onChange('2026-11-20');
    tree.root.findByType(AppTextInput).props.onChangeText('Medical appointment');
  });
  await press('Submit request');
  expect(allText()).toContain('You have overlapping leave applications');
  expect(tree.root.findByType(AppTextInput).props.value).toBe('Medical appointment');
  expect(tree.root.findAllByType(AppDatePicker)[0].props.value).toBe('2026-11-20');
  expect(allText()).not.toContain('Request submitted');
});
it('submits a half-day request and prevents repeated submissions while sending', async () => {
  let complete!: (value: any) => void;
  (LeaveService.create as jest.Mock).mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  await act(async () => { tree = create(<LibraryLeaves />); });
  await act(async () => {
    tree.root.findAllByType(AppDatePicker)[0].props.onChange('2026-11-20');
    tree.root.findByType(AppTextInput).props.onChangeText('Medical appointment');
  });
  await press('Half day');
  await press('Afternoon');
  const submitButton = tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Submit request' && node.props.onPress)[0];
  await act(async () => { submitButton.props.onPress(); submitButton.props.onPress(); });
  expect(LeaveService.create).toHaveBeenCalledTimes(1);
  expect(LeaveService.create).toHaveBeenCalledWith(expect.objectContaining({ half_day: true }));
  await act(async () => complete({}));
  expect(allText()).toContain('Request submitted');
});
it('shows a recoverable history error instead of a misleading empty state', async () => {
  (LeaveService.getAll as jest.Mock).mockRejectedValueOnce(new Error('Offline'));
  await act(async () => { tree = create(<AccountsLeaves />); });
  await press('My applications');
  expect(allText()).toContain('Couldn’t refresh applications');
  expect(allText()).not.toContain('Your time off starts here');
  await press('Retry');
  expect(LeaveService.getAll).toHaveBeenCalledTimes(2);
  expect(allText()).toContain('Your time off starts here');
});
it('filters applications and reveals review remarks', async () => {
  (LeaveService.getAll as jest.Mock).mockResolvedValue([
    { id: 'approved', leave_type: 'casual', start_date: '2026-11-10', end_date: '2026-11-10', status: 'approved', reason: 'Family event', reviewed_by_name: 'Principal', review_remarks: 'Approved for your family event.' },
    { id: 'pending', leave_type: 'sick', start_date: '2026-11-20', end_date: '2026-11-20', status: 'pending', reason: 'Medical appointment' },
  ]);
  await act(async () => { tree = create(<AccountsLeaves />); });
  await press('My applications');
  const approvedFilter = tree.root.findAll((node: any) => node.props.accessibilityRole === 'button' && node.props.accessibilityState?.selected === false)
    .find((node: any) => node.findAllByType(Text).some((label: any) => Array.isArray(label.props.children) && label.props.children[0] === 'Approved'));
  await act(async () => approvedFilter.props.onPress());
  expect(allText()).toContain('Family event');
  expect(allText()).not.toContain('Medical appointment');
  await press('View details');
  expect(allText()).toContain('Reviewed by Principal');
  expect(allText()).toContain('Approved for your family event.');
});

it.each(['morning', 'afternoon'] as const)('submits 1.5 days with the selected %s session', async session => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await act(async () => tree.root.findAllByType(AppDatePicker)[0].props.onChange('2026-11-20'));
  await act(async () => tree.root.findAllByType(AppDatePicker)[1].props.onChange('2026-11-21'));
  await press('Includes half day');
  expect(allText()).toContain('1.5 days of leave');
  await act(async () => tree.root.findAllByType(AppDatePicker)[2].props.onChange('2026-11-21'));
  await press(session === 'morning' ? 'Morning' : 'Afternoon');
  await act(async () => tree.root.findByType(AppTextInput).props.onChangeText('Personal appointment'));
  await press('Submit request');
  expect(LeaveService.create).toHaveBeenCalledWith(expect.objectContaining({
    half_day: true, half_day_date: '2026-11-21', half_day_period: session,
  }));
  expect(allText()).toContain('1.5 days');
  expect(allText()).toContain(session === 'morning' ? 'Morning leave' : 'Afternoon leave');
});
it('requires an explicit half-day session before submitting', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await act(async () => {
    tree.root.findAllByType(AppDatePicker)[0].props.onChange('2026-11-20');
    tree.root.findByType(AppTextInput).props.onChangeText('Personal appointment');
  });
  await press('Half day');
  await press('Submit request');
  expect(LeaveService.create).not.toHaveBeenCalled();
  expect(allText()).toContain('Choose morning or afternoon for your half-day leave.');
});
it('clamps a half-day date when dates change and drops half-day details for full days', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await act(async () => tree.root.findAllByType(AppDatePicker)[0].props.onChange('2026-11-20'));
  await act(async () => tree.root.findAllByType(AppDatePicker)[1].props.onChange('2026-11-23'));
  await press('Includes half day');
  await press('Morning');
  await act(async () => tree.root.findAllByType(AppDatePicker)[2].props.onChange('2026-11-23'));
  await act(async () => tree.root.findAllByType(AppDatePicker)[1].props.onChange('2026-11-22'));
  expect(tree.root.findAllByType(AppDatePicker)[2].props.value).toBe('2026-11-22');
  await press('Full days');
  await act(async () => tree.root.findByType(AppTextInput).props.onChangeText('Family commitment'));
  await press('Submit request');
  expect(LeaveService.create).toHaveBeenCalledWith({ leave_type: 'sick', start_date: '2026-11-20', end_date: '2026-11-22', half_day: false, reason: 'Family commitment' });
});
it('shows the fractional total and half-day session in application history', async () => {
  (LeaveService.getAll as jest.Mock).mockResolvedValue([{
    id: 'partial', leave_type: 'casual', start_date: '2026-11-20', end_date: '2026-11-22',
    half_day: true, half_day_date: '2026-11-21', half_day_period: 'afternoon', status: 'pending', reason: 'Family event',
  }]);
  await act(async () => { tree = create(<AccountsLeaves />); });
  await press('My applications');
  expect(allText()).toContain('2.5 days');
  expect(allText()).toContain('Afternoon leave');
});

it('keeps the half-day summary valid when a session is chosen before dates', async () => {
  await act(async () => { tree = create(<AccountsLeaves />); });
  await press('Includes half day');
  await press('Morning');
  expect(allText()).not.toContain('Invalid Date');
  await press('Submit request');
  expect(LeaveService.create).not.toHaveBeenCalled();
  expect(allText()).toContain('Choose a start and end date for your leave.');
});
