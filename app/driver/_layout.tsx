import React from 'react';
import { MaterialTopTabs } from '../../src/layouts/MaterialTopTabs';
import DriverFooter from '../../src/components/DriverFooter';
import { useRequireRole } from '../../src/hooks/useRequireRole';
import { useTranslation } from 'react-i18next';
import { DriverSession } from '../../src/features/driver/DriverSession';
export { ErrorBoundary } from '@/src/components/ErrorBoundary';

export default function DriverLayout() {
  useRequireRole('driver', 'admin');
  const { t } = useTranslation();

  return (
    <DriverSession>
      <MaterialTopTabs
        initialRouteName="dashboard"
        backBehavior="history"
        tabBarPosition="bottom"
        tabBar={(props) => <DriverFooter {...props} />}
        screenOptions={{ swipeEnabled: false, animationEnabled: false, lazy: true }}
      >
        <MaterialTopTabs.Screen name="dashboard" options={{ title: t('driver_ui.trip') }} />
        <MaterialTopTabs.Screen name="students" options={{ title: t('driver_ui.students') }} />
        <MaterialTopTabs.Screen name="bus-attendance" options={{ title: t('driver_ui.bus_attendance') }} />
        <MaterialTopTabs.Screen name="profile" options={{ title: t('driver_ui.profile') }} />
        <MaterialTopTabs.Screen name="payslip" options={{ title: t('driver_ui.payslip') }} />
        <MaterialTopTabs.Screen name="updates" options={{ title: t('driver_ui.updates') }} />
        <MaterialTopTabs.Screen name="calendar" options={{ title: t('driver_ui.calendar') }} />
        <MaterialTopTabs.Screen name="trip" options={{ title: t('driver_ui.trip') }} />
      </MaterialTopTabs>
    </DriverSession>
  );
}
