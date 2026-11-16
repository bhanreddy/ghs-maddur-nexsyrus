/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import AccountsWebSidebar from '../components/AccountsWebSidebar';
const { act, create } = require('react-test-renderer');
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ usePathname: () => '/accounts/dashboard', useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ signOut: jest.fn() }) }));
jest.mock('../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: () => false }) }));
jest.mock('../components/DashboardWebSidebar', () => ({ DASHBOARD_SIDEBAR_COLLAPSED: 60, DASHBOARD_SIDEBAR_EXPANDED: 240 }));
jest.mock('../utils/haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
it('shows Apply Leave in the expanded accounts sidebar and opens the form', () => {
  let tree: any;
  act(() => { tree = create(<AccountsWebSidebar collapsed={false} />); });
  const label = tree.root.findAllByType(Text).find((n: any) => n.props.children === 'Apply Leave');
  let button = label;
  while (button && typeof button.props.onPress !== 'function') button = button.parent;
  expect(button).toBeDefined();
  act(() => button.props.onPress());
  expect(mockPush).toHaveBeenCalledWith('/accounts/leaves');
  act(() => tree.unmount());
});
