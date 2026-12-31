import { localLanguage, regionalText, isNamma } from '../config/language';
/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text, TextInput } from 'react-native';
import Login from '../../app/login';
import { schoolIdentity, entranceMetrics } from '../components/auth/entranceDesign';
import { showAlert } from '../components/CustomAlert';
import { issueFingerprintTicket } from '../services/biometricService';

const { act, create } = require('react-test-renderer');
let mockLanguage = 'en';
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false };
const mockSignIn = jest.fn();
const mockRestore = jest.fn();
const mockList = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: mockLanguage } }),
}));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'KeyboardScroll' }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'AnimatedView' },
  useReducedMotion: () => true,
  useAnimatedStyle: (make: () => unknown) => make(),
  useSharedValue: (value: number) => ({ value }),
}));
jest.mock('../components/auth/WelcomeTransition', () => ({
  useLoginZoom: () => ({ progress: { value: 1 }, sharesCampus: true }),
}));
jest.mock('../components/auth/LoginShared', () => ({ SignInButton: 'ModalSubmit' }));
jest.mock('../components/LogoLoader', () => ({ __esModule: true, default: 'Loader' }));
jest.mock('../components/CustomAlert', () => ({ showAlert: jest.fn() }));
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ signIn: mockSignIn, switchAccount: mockRestore, user: null, loading: false }),
}));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false, toggleTheme: jest.fn() }) }));
jest.mock('../services/accessControlService', () => ({
  AccessControlService: { requestOutOfHoursAccess: jest.fn() },
}));
jest.mock('../services/accountVault', () => ({ listAccounts: () => mockList() }));
jest.mock('../services/pushFanout', () => ({ removeVaultedAccount: jest.fn() }));
jest.mock('../services/biometricService', () => ({
  isFingerprintEnabledForAccount: async () => true,
  verifyFingerprintForAccount: async () => ({ success: true }),
  issueFingerprintTicket: jest.fn(),
}));
jest.mock('../services/fingerprintGate', () => ({ getFingerprintPromptCopy: () => ({}) }));
jest.mock('../utils/portalRoutes', () => ({ getVaultAccountSubtitle: () => 'Student' }));
let tree: ReturnType<typeof create>;
beforeEach(() => {
  mockLanguage = 'en';
  jest.clearAllMocks();
  mockList.mockResolvedValue([]);
  mockRestore.mockResolvedValue({ session: {} });
});
afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = null;
});
async function render() {
  await act(async () => {
    tree = create(<Login />);
  });
}
function field(label: string) {
  return tree.root.findAllByType(TextInput).find((node: any) => node.props.accessibilityLabel === label);
}
async function press(label: string) {
  const node = tree.root.findAll(
    (item: any) => item.props.accessibilityLabel === label && typeof item.props.onPress === 'function',
  )[0];
  expect(node).toBeDefined();
  await act(async () => {
    await node.props.onPress();
  });
}

it('renders the real login fields, validates locally and submits through the auth provider', async () => {
  mockSignIn.mockResolvedValue({ error: 'Try again' });
  await render();
  await press('Sign in');
  expect(mockSignIn).not.toHaveBeenCalled();
  const messages = tree.root.findAllByType(Text).map((line: any) => line.props.children);
  expect(messages).toEqual(expect.arrayContaining(['Email is required', 'Password is required']));
  act(() => {
    field('Email address').props.onChangeText('test@example.test');
    field('Password').props.onChangeText('example');
  });
  expect(field('Password').props.secureTextEntry).toBe(true);
  await press('Show password');
  expect(field('Password').props.secureTextEntry).toBe(false);
  await press('Sign in');
  expect(mockSignIn).toHaveBeenCalledWith('test@example.test', 'example');
  expect(showAlert).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', message: 'Try again' }));
});

it('opens the scanner, preserves email mode and goes to Welcome if there is no previous route', async () => {
  await render();
  await press('Sign in with QR code');
  expect(mockRouter.push).toHaveBeenCalledWith('/qr-login');
  expect(field('Email address')).toBeDefined();
  await press('Back');
  expect(mockRouter.replace).toHaveBeenCalledWith('/welcome');
});

it('restores only the chosen saved account after a successful fingerprint challenge', async () => {
  mockList.mockResolvedValue([
    { userId: 'picked', displayName: 'Student', validatedUser: { schoolId: 17, role: { code: 'student' } } },
  ]);
  await render();
  await press('fingerprint.signInWith');
  expect(issueFingerprintTicket).toHaveBeenCalledWith('picked');
  expect(mockRestore).toHaveBeenCalledWith('picked');
  expect(mockSignIn).not.toHaveBeenCalled();
});

it('uses the school supplied by each build, including account-based brands', () => {
  expect(schoolIdentity('Example High School Valley')).toEqual({
    title: 'Example',
    kind: 'High School',
    location: 'Valley',
    full: 'Example High School, Valley',
  });
  expect(schoolIdentity('Example Academy').full).toBe('Example Academy');
});
it.each([
  [320, 568],
  [360, 740],
  [400, 864],
  [412, 915],
])('keeps the sheet and campus together at %i × %i', (w, h) => {
  const { unit, trim, shift, sceneScale } = entranceMetrics(w, h, 0);
  expect(unit * 400).toBeCloseTo(w);
  expect(451 + shift + 40).toBeLessThan((500 - 45 * trim) * sceneScale);
  expect((247 + shift - 44) * unit).toBeGreaterThan(56);
});

it('renders the school language on the real login screen and validates empty fields', async () => {
  mockLanguage = localLanguage;
  await render();
  expect(field(regionalText('Email address'))).toBeDefined();
  expect(field(regionalText('Password'))).toBeDefined();
  await press(regionalText('Sign in'));
  const text = tree.root.findAllByType(Text).map((line: any) => line.props.children).join(' ');
  expect(text).toContain(regionalText('Email is required'));
  expect(text).toContain(regionalText('Password is required'));
  if (isNamma) {
    expect(text).toContain('ನಮ್ಮ ಶಾಲೆ');
    expect(text).not.toMatch(/[ఀ-౿]/);
  }
});
