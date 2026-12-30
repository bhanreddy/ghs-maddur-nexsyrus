import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getTrackingHealth, subscribeTrackingHealth } from '../services/driverLocationTask';
import { Tap, useDriverTheme } from '../features/driver/ui';

export default function DriverTrackingHealth() {
  const health = useSyncExternalStore(subscribeTrackingHealth, getTrackingHealth, getTrackingHealth);
  const { t } = useTranslation();
  const { c, s } = useDriverTheme();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  if (Platform.OS === 'web') return null;
  const age = health.lastUploadAt ? Math.max(0, Math.floor((now - health.lastUploadAt) / 1000)) : null;
  const paused = ['permission_denied', 'stopped', 'error'].includes(health.mode);
  const weak = ['limited', 'reacquiring', 'jump_rejected'].includes(health.gpsQuality);
  const stale = age == null || age > 30 || !health.lastReliableFixAt || now - health.lastReliableFixAt > 30000;
  const settings = !health.precisePermission || paused || health.mode === 'foreground_only';
  const message = paused
    ? 'location_paused_short'
    : !health.precisePermission
      ? 'gps_precise'
      : health.mode === 'offline'
        ? 'gps_offline'
        : weak
          ? 'gps_weak'
          : health.mode === 'foreground_only'
            ? 'gps_limited'
            : stale
              ? 'gps_wait'
              : 'gps_live';
  const good = message === 'gps_live';
  const color = good ? c.good : c.warning;
  return (
    <View style={[s.inset, s.wrap, { backgroundColor: good ? c.goodSoft : c.warnSoft }]}>
      <Ionicons name={good ? 'location' : 'warning'} size={22} color={color} />
      <View style={{ flexGrow: 1, flexShrink: 1 }}>
        <Text style={[s.label, { color }]}>{t('driver_ui.' + message, { count: health.queued })}</Text>
        {(age != null || health.accuracyMeters != null) && (
          <Text style={[s.sub, { color }]}>
            {[
              age != null && t('driver_ui.gps_last', { count: age }),
              health.accuracyMeters != null &&
                t('driver_ui.gps_accuracy', { metres: Math.ceil(health.accuracyMeters) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        )}
      </View>
      {settings && (
        <Tap onPress={() => void Linking.openSettings()}>
          <Text style={[s.label, { color, textDecorationLine: 'underline' }]}>{t('driver_ui.gps_settings')}</Text>
        </Tap>
      )}
    </View>
  );
}
