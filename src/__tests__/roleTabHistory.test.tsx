import React from 'react';
import { CommonActions, TabRouter } from '@react-navigation/native';
import StaffLayout from '../../app/staff/_layout';
import DriverLayout from '../../app/driver/_layout';
import LibraryLayout from '../../app/library/_layout';
import StudentLayout from '../../app/(tabs)/_layout';

jest.mock('expo-router', () => {
  const Tabs = Object.assign(() => null, { Screen: () => null });
  return { Tabs };
});
jest.mock('../layouts/MaterialTopTabs', () => ({ MaterialTopTabs: Object.assign(() => null, { Screen: () => null }) }));
jest.mock('../hooks/useRequireRole', () => ({ useRequireRole: jest.fn() }));
jest.mock('../hooks/useFeatures', () => ({ useFeatures: () => ({ isEnabled: () => true }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../components/StaffFooter', () => () => null);
jest.mock('../features/driver/DriverSession', () => ({ DriverSession: () => null }));
jest.mock('../components/DriverFooter', () => () => null);
jest.mock('../components/StudentBottomDock', () => () => null);
jest.mock('../features/library/LibraryAppearanceProvider', () => () => null);
jest.mock('../components/ErrorBoundary', () => ({ ErrorBoundary: () => null }));

it.each([
  ['staff', StaffLayout, 'dashboard', 'timetable', 'results'],
  ['driver', DriverLayout, 'dashboard', 'students', 'payslip'],
  ['library', LibraryLayout, 'dashboard', 'catalog', 'loans'],
  ['parent', StudentLayout, 'home', 'timetable', 'fees'],
] as const)('%s Back follows visited pages inside its own portal', (portal, Layout, home, first, second) => {
  const layout = Layout() as React.ReactElement<any>;
  const tabs = portal === 'library' || portal === 'driver' ? layout.props.children : layout;
  const config = {
    routeNames: React.Children.toArray(tabs.props.children)
      .filter(React.isValidElement).map((child: any) => child.props.name),
    routeParamList: {}, routeGetIdList: {},
  };
  // Exercise the real tab router with the options from each actual role layout.
  const router = TabRouter(tabs.props);
  let state = router.getInitialState(config);
  expect(state.routes[state.index].name).toBe(home);
  for (const name of [first, second]) {
    state = router.getRehydratedState(router.getStateForAction(state, CommonActions.navigate(name), config)!, config);
  }
  state = router.getRehydratedState(router.getStateForAction(state, CommonActions.goBack(), config)!, config);
  expect(state.routes[state.index].name).toBe(first);
  state = router.getRehydratedState(router.getStateForAction(state, CommonActions.goBack(), config)!, config);
  expect(state.routes[state.index].name).toBe(home);
});
