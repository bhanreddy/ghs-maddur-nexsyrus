import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { TourTarget } from '@/src/features/app-tour';
import PopupHistoryScreen from '../../src/features/popups/screens/PopupHistoryScreen';
import { Header, useDriverTheme } from '../../src/features/driver/ui';

export default function DriverUpdatesRoute() {
  const { s } = useDriverTheme();
  const { t } = useTranslation();
  return (
    <View style={s.page}>
      <View style={s.column}>
        <TourTarget id="screen.driver-updates.overview">
          <Header title={t('driver_ui.updates')} back />
        </TourTarget>
        <TourTarget id="screen.driver-updates.workspace" style={s.flex}>
          <PopupHistoryScreen embedded />
        </TourTarget>
      </View>
    </View>
  );
}
