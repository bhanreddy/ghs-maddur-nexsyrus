import { CommonActions } from '@react-navigation/native';
import type { NavigationContainerRef, NavigationState, ParamListBase, PartialState } from '@react-navigation/native';
import { getHomeRouteForRole } from './portalRoutes';

type RootNavigation = Pick<NavigationContainerRef<ParamListBase>, 'isReady' | 'getRootState' | 'dispatch'>;

/** Drop the outgoing account's entire app history before opening the new portal. */
export function resetPortalNavigation(
  navigation: RootNavigation,
  roleCode: string,
  options: { retainAuthRoute?: boolean } = {},
): void {
  if (!navigation.isReady()) return;

  const [portal, screen] = getHomeRouteForRole(roleCode).slice(1).split('/') as string[];
  let state: NavigationState | PartialState<NavigationState> | undefined = navigation.getRootState();

  // Expo Router can wrap the app navigator. Target the app stack rather than
  // assuming the NavigationContainer directly owns admin/staff/accounts.
  while (state && !state.routeNames?.includes(portal)) {
    state = state.routes[state.index ?? 0]?.state;
  }
  if (!state?.key) return;

  const currentRoute = state.routes[state.index ?? 0];
  // Login callers and the auth guard still own their final redirect (including
  // pending media links). Retain the auth screen while removing everything below it.
  const retainCurrent = options.retainAuthRoute && ['login', 'qr-login'].includes(currentRoute.name);
  const resetState: PartialState<NavigationState> = {
    index: 0,
    routes: retainCurrent
      ? [{ name: currentRoute.name, key: currentRoute.key, params: currentRoute.params, path: currentRoute.path }]
      : [{ name: portal, state: { index: 0, routes: [{ name: screen }] } }],
  };

  navigation.dispatch({
    ...CommonActions.reset(resetState),
    target: state.key,
  });
}
