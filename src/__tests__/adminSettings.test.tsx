import { localLanguage, localEnglishName, isNamma } from '../config/language';
/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Linking } from 'react-native';
import AdminSettings from '../../app/admin/settings';
import { SettingRow, SettingsAction, SettingsToggle } from '../components/SettingsSection';
import { alertCompat } from '../utils/crossPlatformAlert';
import { SchoolSettingsService } from '../services/schoolSettingsService';
import { SCHOOL_CONFIG } from '../constants/schoolConfig';
const { create, act } = require('react-test-renderer');

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSignOut = jest.fn().mockResolvedValue(undefined);
const mockToggleTheme = jest.fn();
const mockChangeLanguage = jest.fn().mockResolvedValue(undefined);
const mockFingerprint = { showRow: true, enabled: false, busy: false, setEnabled: jest.fn().mockResolvedValue({ ok: true }) };
let mockDark = false;
let mockLanguage = 'en';

jest.mock('expo-router', () => ({ useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]), useRouter: () => ({ push: mockPush, replace: mockReplace }) }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ schoolId: 17, role: 'admin', user: { displayName: 'Regression Test Administrator', userId: 'test-id-123', photoUrl: 'https://test.invalid/avatar' }, signOut: mockSignOut }) }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../theme/themes')[mockDark ? 'darkTheme' : 'lightTheme'], isDark: mockDark, toggleTheme: mockToggleTheme }) }));
jest.mock('../hooks/useFingerprintAuth', () => ({ useFingerprintAuth: () => mockFingerprint }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: mockLanguage, changeLanguage: mockChangeLanguage } }) }));
jest.mock('../features/app-tour', () => ({ TourTarget: ({ children }: any) => children, TourScrollView: require('react-native').ScrollView }));
jest.mock('../components/AdminHeader', () => () => null);
jest.mock('../components/AvatarUploader', () => ({ AvatarUploader: () => null }));
jest.mock('../components/AccountSwitcherSheet', () => ({ __esModule: true, default: (props: any) => require('react').createElement('AccountSwitcher', props) }));
jest.mock('../theme/surfaceStyles', () => ({ useSurfaceStyleMap: (styles: any) => styles }));
jest.mock('../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../services/schoolSettingsService', () => ({ SchoolSettingsService: { getSettings: jest.fn(), updateSettings: jest.fn() } }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons', MaterialIcons: 'MaterialIcons', FontAwesome5: 'FontAwesome5', Feather: 'Feather' }));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));

let tree: any;
const getSettings = SchoolSettingsService.getSettings as jest.Mock;
const updateSettings = SchoolSettingsService.updateSettings as jest.Mock;
const alert = alertCompat as jest.Mock;
const actions = (name: string) => tree.root.findAllByType(SettingsAction).find((n: any) => n.props.accessibilityLabel === name);
const toggle = (name: string) => tree.root.findAllByType(SettingsToggle).find((n: any) => n.props.accessibilityLabel === name);
const row = (label: string) => tree.root.findAllByType(SettingRow).find((n: any) => n.props.label === label);
const radio = (name: string) => tree.root.findAllByType(SettingsAction).find((n: any) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === name);
async function mount() { await act(async () => { tree = create(<AdminSettings />); }); }
async function press(name: string) { await act(async () => { actions(name).props.onPress(); }); }

beforeEach(() => {
  jest.clearAllMocks();
  mockDark = false; mockLanguage = 'en';
  mockFingerprint.showRow = true; mockFingerprint.enabled = false; mockFingerprint.busy = false;
  mockFingerprint.setEnabled.mockResolvedValue({ ok: true });
  getSettings.mockResolvedValue({ result_ranking_method: 'dense', allow_parent_profile_photo_upload: 'true' });
  updateSettings.mockResolvedValue({});
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(async () => { if (tree) await act(async () => { tree.unmount(); }); tree = undefined; jest.restoreAllMocks(); });

it('loads persisted policies and retains the actual institution and every setting', async () => {
  await mount();
  expect(getSettings).toHaveBeenCalledTimes(1);
  expect(toggle('Allow parent profile picture upload').props.value).toBe(true);
  expect(radio('Consecutive ranks').props.accessibilityState.checked).toBe(true);
  expect(row('Active Institution').props.sublabel).toContain(SCHOOL_CONFIG.name);
  expect(tree.root.findAllByType(SettingRow).map((n: any) => n.props.label)).toEqual([
    'Switch account', 'Active Institution', 'Dark Mode', 'Language', 'Parent Profile Pictures', 'fingerprint.login',
    'Change Password', 'Session Security', 'Help Center & FAQs', 'Privacy Policy', 'Transparent Ad Model',
    'Contact School Support', 'Technical Development Desk', 'Delete Account',
  ]);
});

it('opens the same account switcher from both entry points', async () => {
  await mount();
  await press('Switch Account');
  expect(tree.root.findByType('AccountSwitcher').props.visible).toBe(true);
  await act(async () => tree.root.findByType('AccountSwitcher').props.onClose());
  expect(tree.root.findByType('AccountSwitcher').props.visible).toBe(false);
  await press('Switch account');
  expect(tree.root.findByType('AccountSwitcher').props.visible).toBe(true);
});

it('preserves the existing managed-profile notice and password route', async () => {
  await mount(); await press('Edit Profile');
  expect(alert).toHaveBeenCalledWith('Edit Profile', 'This profile configuration is managed by the institutional administrator.');
  await press('Change Password'); expect(mockPush).toHaveBeenCalledWith('/change-password');
  expect(row('Session Security').props.onPress).toBeUndefined();
});

it('delegates theme and both language choices to the existing integrations', async () => {
  await mount();
  await act(async () => { toggle('Toggle Dark Mode').props.onValueChange(true); toggle('Toggle ' + localEnglishName + ' language').props.onValueChange(true); });
  expect(mockToggleTheme).toHaveBeenCalled(); expect(mockChangeLanguage).toHaveBeenCalledWith(localLanguage);
  await act(async () => toggle('Toggle ' + localEnglishName + ' language').props.onValueChange(false));
  expect(mockChangeLanguage).toHaveBeenCalledWith('en');
  mockDark = true; mockLanguage = localLanguage;
  await act(async () => tree.update(<AdminSettings />));
  expect(toggle('Toggle Dark Mode').props.value).toBe(true);
  expect(toggle(isNamma ? 'ಕನ್ನಡ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ' : 'Toggle Telugu language').props.value).toBe(true);
});

it('preserves section search, combined category filtering and reset', async () => {
  await mount(); await press('Preferences');
  expect(row('Dark Mode')).toBeDefined(); expect(row('Parent Profile Pictures')).toBeUndefined();
  const input = () => tree.root.findByProps({ accessibilityLabel: 'Search settings' });
  await act(async () => input().props.onChangeText('  PASSWORD  '));
  expect(tree.root.findAllByType(SettingRow)).toHaveLength(0);
  const reset = tree.root.findAllByType(SettingsAction).find((n: any) => !n.props.accessibilityLabel && n.props.children?.props?.children === 'Reset All Filters');
  await act(async () => reset.props.onPress());
  await act(async () => input().props.onChangeText('password'));
  expect(row('Change Password')).toBeDefined(); expect(row('Dark Mode')).toBeUndefined();
  await press('Clear search'); expect(row('Dark Mode')).toBeDefined();
});

it.each(['Academic Policy', 'Parent Portal', 'Security', 'Support & Help'])('retains the %s category', async (category) => {
  await mount(); await press(category);
  expect(actions(category).props.accessibilityState.selected).toBe(true);
  if (category === 'Academic Policy') expect(radio('Standard competition')).toBeDefined();
  if (category === 'Parent Portal') expect(row('Parent Profile Pictures')).toBeDefined();
  if (category === 'Security') expect(row('Change Password')).toBeDefined();
  if (category === 'Support & Help') expect(row('Privacy Policy')).toBeDefined();
});

it('preserves loading states and the existing safe defaults after load failure', async () => {
  let reject!: (e: Error) => void;
  getSettings.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  await mount();
  expect(toggle('Allow parent profile picture upload')).toBeUndefined();
  expect(radio('Standard competition')).toBeUndefined();
  await act(async () => reject(new Error('offline')));
  expect(toggle('Allow parent profile picture upload').props.value).toBe(false);
  expect(radio('Standard competition').props.accessibilityState.checked).toBe(true);
});

it('persists parent permissions, disables during saving and rolls back failures', async () => {
  await mount(); let reject!: (e: Error) => void;
  updateSettings.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  await act(async () => { void toggle('Allow parent profile picture upload').props.onValueChange(false); });
  expect(updateSettings).toHaveBeenCalledWith({ allow_parent_profile_photo_upload: 'false' });
  expect(toggle('Allow parent profile picture upload').props.disabled).toBe(true);
  await act(async () => reject(new Error('forbidden')));
  expect(toggle('Allow parent profile picture upload').props.value).toBe(true);
  expect(toggle('Allow parent profile picture upload').props.disabled).toBe(false);
  expect(alert).toHaveBeenCalledWith('Could not save parent photo permission', expect.any(String));
  await act(async () => { await toggle('Allow parent profile picture upload').props.onValueChange(false); });
  expect(toggle('Allow parent profile picture upload').props.value).toBe(false);
});

it('persists ranking, blocks duplicate saves and rolls back failed changes', async () => {
  await mount(); let reject!: (e: Error) => void;
  updateSettings.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  await act(async () => { void radio('Attendance tie-break').props.onPress(); });
  expect(updateSettings).toHaveBeenCalledWith({ result_ranking_method: 'attendance_tiebreak' });
  expect(radio('Standard competition').props.disabled).toBe(true);
  await act(async () => { radio('Standard competition').props.onPress(); });
  expect(updateSettings).toHaveBeenCalledTimes(1);
  await act(async () => reject(new Error('forbidden')));
  expect(radio('Consecutive ranks').props.accessibilityState.checked).toBe(true);
  expect(alert).toHaveBeenCalledWith('Could not save ranking policy', expect.any(String));
  await act(async () => { await radio('Standard competition').props.onPress(); });
  expect(radio('Standard competition').props.accessibilityState.checked).toBe(true);
});

it('retains conditional biometric availability, busy state and failure handling', async () => {
  mockFingerprint.busy = true; await mount();
  expect(toggle('Toggle Fingerprint Authentication').props.disabled).toBe(true);
  mockFingerprint.busy = false; mockFingerprint.setEnabled.mockResolvedValueOnce({ ok: false, error: 'Test device unavailable' });
  await act(async () => tree.update(<AdminSettings />));
  await act(async () => { await toggle('Toggle Fingerprint Authentication').props.onValueChange(true); });
  expect(mockFingerprint.setEnabled).toHaveBeenCalledWith(true);
  expect(alert).toHaveBeenCalledWith('fingerprint.login', 'Test device unavailable');
  mockFingerprint.showRow = false; await act(async () => tree.update(<AdminSettings />));
  expect(toggle('Toggle Fingerprint Authentication')).toBeUndefined();
});

it('keeps every support and legal destination unchanged', async () => {
  await mount();
  await press('Help Center & FAQs'); await press('Privacy Policy'); await press('Transparent Ad Model');
  await press('Contact School Support'); await press('Technical Development Desk');
  expect(Linking.openURL).toHaveBeenNthCalledWith(1, 'https://api.whatsapp.com/send?phone=917892654731&text=Hey%2C%20I%20have%20a%20problem%20in%20the%20app');
  expect(Linking.openURL).toHaveBeenNthCalledWith(2, 'https://schoolims.nexsyrus.com/privacy');
  expect(mockPush).toHaveBeenCalledWith('/why-ads');
  expect(Linking.openURL).toHaveBeenNthCalledWith(3, 'https://api.whatsapp.com/send?phone=917892654731&text=Hi%20there...');
  expect(Linking.openURL).toHaveBeenNthCalledWith(4, 'https://bhanureddy.nexsyrus.com');
});

it('requires confirmation before deletion or sign-out', async () => {
  await mount(); await press('Delete Account');
  const deletion = alert.mock.calls.at(-1)?.[2];
  expect(deletion[0].style).toBe('cancel');
  expect(Linking.openURL).not.toHaveBeenCalled();
  // The known placeholder is deliberately preserved, not fixed as part of UI work.
  await act(async () => deletion[1].onPress());
  expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/delete-account');
  await press('Sign Out of SchoolIMS');
  expect(mockSignOut).not.toHaveBeenCalled();
  const signOutConfirmation = alert.mock.calls.at(-1)?.[2];
  expect(signOutConfirmation[0].style).toBe('cancel');
  expect(signOutConfirmation[1].text).toBe('Log Out');
  expect(typeof signOutConfirmation[1].onPress).toBe('function');
  expect(mockReplace).not.toHaveBeenCalled();
});

it('previews campus changes privately and only confirms a server-accepted design', async () => {
  const button = (label: string) => tree.root.findAll((n:any) =>
    n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  getSettings.mockResolvedValue({school_name:'Example',campus_design:'modern'});
  await mount();
  await act(async()=>button('heritage').props.onPress());
  expect(updateSettings).not.toHaveBeenCalled();
  updateSettings.mockRejectedValueOnce(new Error('Offline'));
  await act(async()=>button('Apply for all admins').props.onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('Could not confirm');
  updateSettings.mockResolvedValueOnce({school_name:'Example',campus_design:'heritage'});
  await act(async()=>button('Apply for all admins').props.onPress());
  expect(updateSettings).toHaveBeenLastCalledWith({campus_design:'heritage'});
  expect(JSON.stringify(tree.toJSON())).toContain('Saved for all administrators');
});
