import { localLanguage, localEnglishName } from '../config/language';
/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import StaffSettings from '../../app/staff/settings';
import StudentSettings from '../../app/Screen/settings';
import AccountsSettings from '../../app/accounts/settings';
import LibraryAccountSettings from '../../app/library/account-settings';
import { SettingsGrid } from '../components/SettingsPage';
import { SettingRow, SettingsAction, SettingsToggle } from '../components/SettingsSection';
import { alertCompat } from '../utils/crossPlatformAlert';
import { StaffService } from '../services/staffService';
const { act, create } = require('react-test-renderer');
const mockPush = jest.fn();
const mockSignOut = jest.fn().mockResolvedValue(undefined);
const mockToggle = jest.fn();
const mockLanguage = jest.fn().mockResolvedValue(undefined);
let mockViewing = false;
const mockFingerprint = { showRow: true, enabled: false, busy: false, deviceReady: true, unavailableReason: null, setEnabled: jest.fn().mockResolvedValue({ ok: true }) };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { userId: 'role-test', displayName: 'Role Test', staff_code: 'STAFF-42', admission_no: 'STUDENT-17' }, signOut: mockSignOut }) }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../theme/types').defaultLightTheme, isDark: false, toggleTheme: mockToggle }) }));
jest.mock('../hooks/useEffectiveStaffId', () => ({ useEffectiveStaffId: () => ({ staffId: 'staff-42', isViewingAsAdmin: mockViewing, viewAsName: 'Viewed Staff' }) }));
jest.mock('../services/fingerprintGate', () => ({ describeFingerprintFailure: (reason: string) => reason }));
jest.mock('../hooks/useFingerprintAuth', () => ({ useFingerprintAuth: () => mockFingerprint }));
jest.mock('../contexts/AccountsWebChromeContext', () => ({ useAccountsWebChrome: () => ({ shellActive: false }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, fallback?: string) => fallback || key, i18n: { language: 'en', changeLanguage: mockLanguage } }) }));
jest.mock('../features/app-tour', () => ({ TourTarget: ({ children }: any) => children, TourScrollView: require('react-native').ScrollView }));
jest.mock('../components/AdminHeader', () => () => null);
jest.mock('../components/StaffHeader', () => () => null);
jest.mock('../components/StudentHeader', () => () => null);
jest.mock('../components/ViewAsBanner', () => () => null);
jest.mock('../components/AvatarUploader', () => ({ AvatarUploader: 'AvatarUploader' }));
jest.mock('../components/AccountSwitcherSheet', () => ({ __esModule: true, default: (props: any) => require('react').createElement('AccountSwitcher', props) }));
jest.mock('../components/PortalSwitcherSheet', () => ({ __esModule: true, default: (props: any) => require('react').createElement('PortalSwitcher', props) }));
jest.mock('../theme/surfaceStyles', () => ({ useSurfaceStyleMap: (styles: any) => styles }));
jest.mock('../services/staffService', () => ({ StaffService: { getById: jest.fn() } }));
jest.mock('../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons', MaterialIcons: 'MaterialIcons', FontAwesome5: 'FontAwesome5' }));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
let tree: any;
const rows = () => tree.root.findAllByType(SettingRow);
const row = (label: string) => rows().find((n: any) => n.props.label === label);
const toggles = () => tree.root.findAllByType(SettingsToggle);
async function mount(Component: React.ComponentType<any>) { await act(async () => { tree = create(<Component />); }); }
async function press(label: string) { await act(async () => { row(label).props.onPress(); }); }
beforeEach(() => {
  jest.clearAllMocks(); mockViewing = false; mockFingerprint.showRow = true;
  mockFingerprint.busy = false; mockFingerprint.enabled = false;
  mockFingerprint.setEnabled.mockResolvedValue({ ok: true });
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
  (StaffService.getById as jest.Mock).mockResolvedValue({ staff_code: 'VIEW-99', display_name: 'Viewed Person', photo_url: 'viewed-photo' });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(async () => { if (tree) await act(async () => tree.unmount()); tree = undefined; jest.restoreAllMocks(); });
const support = ['Help Center', 'Privacy Policy', 'Why do we show Ads', 'Contact Us', 'Dev Contact'];
it.each([
  ['staff', StaffSettings, ['Switch account', 'Dark Mode', 'Language (' + localEnglishName + ')', 'Birthday celebration sounds', 'fingerprint.login', 'Change Password', ...support, 'Delete Account']],
  ['accounts', AccountsSettings, ['Switch account', 'Dark Mode', 'Language (' + localEnglishName + ')', 'Change Password', ...support, 'Delete Account']],
  ['students / parents', StudentSettings, ['Switch account', 'Dark Mode', 'Language (' + localEnglishName + ')', 'Birthday celebration sounds', 'Change Password', 'Help Center', 'Privacy Policy', 'Why do we show ads', 'Contact Us', 'Dev Contact']],
  ['library account', LibraryAccountSettings, ['Switch account', 'Switch portal', 'Dark Mode', 'Language (' + localEnglishName + ')', 'Birthday celebration sounds', 'fingerprint.login', 'Change Password', ...support, 'Delete Account']],
] as const)('preserves the exact %s feature inventory', async (_role, Component, expected) => {
  await mount(Component);
  expect(rows().map((n: any) => n.props.label)).toEqual(expected);
});
it.each([StaffSettings, AccountsSettings, StudentSettings, LibraryAccountSettings])('keeps switching, theme, language, password and legal actions wired for %p', async Component => {
  await mount(Component);
  await press('Switch account'); expect(tree.root.findByType('AccountSwitcher').props.visible).toBe(true);
  await act(async () => tree.root.findByType('AccountSwitcher').props.onClose());
  expect(tree.root.findByType('AccountSwitcher').props.visible).toBe(false);
  await act(async () => { await toggles()[0].props.onValueChange(true); await toggles()[1].props.onValueChange(true); });
  expect(mockToggle).toHaveBeenCalled(); expect(mockLanguage).toHaveBeenCalledWith(localLanguage);
  await press('Change Password'); expect(mockPush).toHaveBeenCalledWith('/change-password');
  await press('Privacy Policy'); expect(Linking.openURL).toHaveBeenCalledWith('https://schoolims.nexsyrus.com/privacy');
});
it.each([StaffSettings, StudentSettings, LibraryAccountSettings])('retains birthday sound loading and persistence for %p', async Component => {
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue('false'); await mount(Component);
  const sound = () => toggles().find((n: any) => n.props.onValueChange.name === 'handleToggleBirthdaySound');
  expect(sound().props.value).toBe(false);
  await act(async () => { await sound().props.onValueChange(true); });
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('birthday_celebration_sound_enabled', 'true');
  expect(sound().props.value).toBe(true);
});
it('keeps library portal switching exclusive to its existing screen', async () => {
  await mount(LibraryAccountSettings); await press('Switch portal');
  expect(tree.root.findByType('PortalSwitcher').props.visible).toBe(true);
  await act(async () => tree.root.findByType('PortalSwitcher').props.onClose());
  expect(tree.root.findByType('PortalSwitcher').props.visible).toBe(false);
});
it('retains biometric capability visibility, busy state and failure feedback', async () => {
  mockFingerprint.busy = true; await mount(StaffSettings);
  expect(toggles().at(-1).props.disabled).toBe(true);
  mockFingerprint.busy = false; mockFingerprint.setEnabled.mockResolvedValueOnce({ ok: false, error: 'Unavailable' });
  await act(async () => tree.update(<StaffSettings />));
  await act(async () => { await toggles().at(-1).props.onValueChange(true); });
  expect(alertCompat).toHaveBeenCalledWith('fingerprint.login', 'Unavailable');
  mockFingerprint.showRow = false; await act(async () => tree.update(<StaffSettings />));
  expect(row('fingerprint.login')).toBeUndefined();
});
it('preserves viewed-staff photo handling and blocks logout from another staff portal', async () => {
  mockViewing = true; await mount(StaffSettings);
  expect(row('fingerprint.login')).toBeUndefined();
  expect(tree.root.findByType('AvatarUploader').props.syncAuthContext).toBe(false);
  expect(tree.root.findByType('AvatarUploader').props.photoUrl).toBe('viewed-photo');
  await act(async () => tree.root.findByType('AvatarUploader').props.onUploaded('updated-photo'));
  expect(tree.root.findByType('AvatarUploader').props.photoUrl).toBe('updated-photo');
  const logout = tree.root.findAllByType(SettingsAction).find((n: any) => n.props.onPress?.name === 'handleLogout');
  await act(async () => logout.props.onPress());
  expect(alertCompat).toHaveBeenCalledWith('Not available', "You can't log out from another staff member's portal.");
  expect(mockSignOut).not.toHaveBeenCalled();
});
it('preserves the accountant Edit Profile placeholder', async () => {
  await mount(AccountsSettings);
  const edit = tree.root.findAllByType(SettingsAction).find((n: any) => n.props.onPress?.toString().includes("handlePress('Edit Profile')"));
  await act(async () => edit.props.onPress());
  expect(alertCompat).toHaveBeenCalledWith('Edit Profile', 'This feature will be available in the next update.');
});

it('retains every role control when available content width changes', async () => {
  await mount(LibraryAccountSettings);
  const original = rows().map((n: any) => n.props.label);
  for (const width of [375, 768, 1024, 1440]) {
    const grid = tree.root.findByType(SettingsGrid);
    const host = grid.findAll((node: any) => typeof node.props.onLayout === 'function')[0];
    await act(async () => host.props.onLayout({ nativeEvent: { layout: { width } } }));
    expect(rows().map((n: any) => n.props.label)).toEqual(original);
    expect(toggles()).toHaveLength(4);
  }
});
