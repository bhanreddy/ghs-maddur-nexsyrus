import React from 'react';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/hooks/useAuth';
import { useTheme } from '../src/hooks/useTheme';
import { canAccessSelfAttendance } from '../src/utils/selfAttendanceEligibility';
import { getHomeRouteForRole } from '../src/utils/portalRoutes';
import { getStaffPortalSession } from '../src/services/staffPortalSession';
import AttendancePanel from '../src/components/attendance/AttendancePanel';
import { getGlassPalette } from '../src/components/attendance/LiquidGlassPrimitives';

export default function MyAttendance() {
  const { user, loading } = useAuth();
  const { theme } = useTheme();
  if (loading) return null;
  if (!user) return <Redirect href="/welcome" />;
  if (!canAccessSelfAttendance(user)) return <Redirect href={getHomeRouteForRole(user.role.code)} />;
  const palette = getGlassPalette(theme);
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: palette.worldGradient[0] }}>
      <AttendancePanel isViewingAsAdmin={Boolean(getStaffPortalSession().actorUserId)} />
    </SafeAreaView>
  );
}
