import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/hooks/useAuth';
import { getHomeRouteForRole } from '../src/utils/portalRoutes';
import { isStudentRole, isStaffPortalRole } from '../src/utils/roleHelpers';
import AppStartupScreen from '../src/components/AppStartupScreen';

/** Where a cold start should land, given the restored auth state. */
const resolveTarget = (user: ReturnType<typeof useAuth>['user']): string => {
  if (!user) return '/welcome';

  const roleCode =
    typeof user.role === 'object' && user.role !== null
      ? (user.role as any).code
      : user.role;

  if (isStudentRole(roleCode) && user.has_student_profile === false) {
    return '/no-profile';
  }
  if (isStaffPortalRole(roleCode) && user.has_staff_profile === false) {
    return '/no-profile';
  }
  return getHomeRouteForRole(roleCode);
};

export default function StartupRoute() {
  const { user, authChecked, loading } = useAuth();
  // Never guess that the user is signed out because secure storage is slow.
  if (!authChecked || loading) return <AppStartupScreen />;
  return <Redirect href={resolveTarget(user) as any} />;
}
