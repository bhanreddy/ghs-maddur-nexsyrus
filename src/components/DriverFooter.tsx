import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { MaterialTopTabBarProps } from '@react-navigation/material-top-tabs';
import { useDriver } from '../features/driver/DriverSession';
import { Tap, useDriverTheme } from '../features/driver/ui';
import * as Haptics from '../utils/haptics';

const tabs = [
  { name: 'dashboard', label: 'trip_short', icon: 'bus', outline: 'bus-outline' },
  { name: 'students', label: 'students_short', icon: 'people', outline: 'people-outline' },
  { name: 'bus-attendance', label: 'bus-attendance_short', icon: 'checkbox', outline: 'checkbox-outline' },
  { name: 'profile', label: 'profile_short', icon: 'person', outline: 'person-outline' },
] as const;

export default function DriverFooter({ state, navigation }: MaterialTopTabBarProps) {
  const { attendance } = useDriver();
  const { t } = useTranslation();
  const { c, s } = useDriverTheme();
  const { bottom } = useSafeAreaInsets();
  const current = state.routes[state.index].name;
  const active =
    current === 'trip' ? 'dashboard' : ['updates', 'calendar', 'payslip'].includes(current) ? 'profile' : current;

  return (
    <View
      style={{
        paddingBottom: Math.max(bottom, 6),
        paddingTop: 6,
        borderTopWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surface,
      }}
    >
      <View style={[s.row, { gap: 2, paddingHorizontal: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }]}>
        {tabs.map((tab) => {
          const route = state.routes.find((r) => r.name === tab.name);
          if (!route || (tab.name === 'bus-attendance' && !attendance)) return null;
          const selected = active === tab.name;
          const color = selected ? c.accent : c.muted;
          return (
            <Tap
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t('driver_ui.' + (tab.name === 'dashboard' ? 'trip' : tab.name))}
              style={[
                s.flex,
                s.center,
                {
                  minHeight: 58,
                  gap: 2,
                  borderRadius: c.radii.control,
                  backgroundColor: selected ? c.soft : undefined,
                },
              ]}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!event.defaultPrevented && current !== route.name)
                  navigation.navigate(route.name, route.params);
              }}
            >
              <Ionicons name={selected ? tab.icon : tab.outline} size={26} color={color} />
              <Text style={[s.label, { color, textAlign: 'center', fontSize: c.sizes.xs }]}>
                {t('driver_ui.' + tab.label)}
              </Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}
