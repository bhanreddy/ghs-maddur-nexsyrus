import { CommonActions, StackActions, StackRouter } from '@react-navigation/native';
import type { NavigationState } from '@react-navigation/native';
import { resetPortalNavigation } from './portalNavigation';

const config = {
  routeNames: ['admin', 'staff', 'accounts', '(tabs)', 'driver', 'library', 'gatekeeper', 'admission', 'notifications', 'login', 'qr-login'],
  routeParamList: {}, routeGetIdList: {},
};

function setup(wrapped = true) {
  const router = StackRouter({});
  let state = router.getRehydratedState({
    index: 2,
    routes: [
      { name: 'admin', state: { routes: [{ name: 'exams' }] } },
      { name: 'notifications' },
      { name: 'staff', state: { routes: [{ name: 'timetable' }] } },
    ],
  }, config);
  const navigation = {
    isReady: () => true,
    getRootState: (): NavigationState => wrapped ? {
      stale: false, type: 'stack', key: 'expo-container', index: 0,
      routeNames: ['router-shell'], routes: [{ key: 'shell', name: 'router-shell', state }],
    } : state,
    dispatch: jest.fn((action) => {
      expect(action.target).toBe(state.key);
      state = router.getRehydratedState(router.getStateForAction(state, action, config)!, config);
    }),
  };
  return { navigation, router, state: () => state };
}

it.each([
  ['admin', 'admin', 'dashboard'], ['principal', 'admin', 'dashboard'],
  ['accountant', 'accounts', 'dashboard'], ['accounts', 'accounts', 'dashboard'],
  ['staff', 'staff', 'dashboard'], ['teacher', 'staff', 'dashboard'],
  ['librarian', 'library', 'dashboard'], ['driver', 'driver', 'dashboard'],
  ['gatekeeper', 'gatekeeper', 'dashboard'], ['applicant', 'admission', 'dashboard'],
  ['student', '(tabs)', 'home'], ['parent', '(tabs)', 'home'],
])('removes Admin Exams and all older history when switching to %s', (role, portal, home) => {
  const app = setup();
  resetPortalNavigation(app.navigation, role);
  expect(app.state().routes).toHaveLength(1);
  expect(app.state().routes[0]).toMatchObject({ name: portal, state: { routes: [{ name: home }] } });
  expect(app.router.getStateForAction(app.state(), CommonActions.goBack(), config)).toBeNull();
});

it('keeps a notification opened after switching above the new portal home', () => {
  const app = setup();
  resetPortalNavigation(app.navigation, 'staff');
  const opened = app.router.getRehydratedState(
    app.router.getStateForAction(app.state(), StackActions.push('notifications'), config)!, config,
  );
  const back = app.router.getStateForAction(opened, CommonActions.goBack(), config)!;
  expect(back.routes).toHaveLength(1);
  expect(back.routes[0]).toMatchObject({ name: 'staff', state: { routes: [{ name: 'dashboard' }] } });
});

it('also resets without an Expo wrapper and waits for the navigator to be ready', () => {
  const app = setup(false);
  resetPortalNavigation({ ...app.navigation, isReady: () => false }, 'staff');
  expect(app.navigation.dispatch).not.toHaveBeenCalled();
  resetPortalNavigation(app.navigation, 'staff');
  expect(app.state().routes).toHaveLength(1);
});

it.each(['login', 'qr-login'])('removes old portal history while retaining %s for the final login redirect', authRoute => {
  const app = setup();
  app.navigation.dispatch({ ...StackActions.push(authRoute, { pendingLink: 'media' }), target: app.state().key });
  const current = app.state().routes[app.state().index];
  resetPortalNavigation(app.navigation, 'staff', { retainAuthRoute: true });
  expect(app.state().routes).toEqual([current]);
  expect(app.router.getStateForAction(app.state(), CommonActions.goBack(), config)).toBeNull();
});
