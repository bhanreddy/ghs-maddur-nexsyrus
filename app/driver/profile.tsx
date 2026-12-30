import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppTourQuickAction, TourScrollView, TourTarget } from '@/src/features/app-tour';
import { AvatarUploader } from '../../src/components/AvatarUploader';
import SelfAttendanceEntry from '../../src/components/attendance/SelfAttendanceEntry';
import {
  SettingsAccountSwitcherSheet,
  useSettingsAccountSwitcher,
} from '../../src/components/SettingsAccountSwitcher';
import { useAuth } from '../../src/hooks/useAuth';
import { useStaffPortalConfig } from '../../src/hooks/useStaffPortalConfig';
import { StaffService, type StaffMyProfile } from '../../src/services/staffService';
import { notificationInboxService } from '../../src/services/notificationInboxService';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { driverDateLocale } from '../../src/utils/driverI18n';
import { useDriver } from '../../src/features/driver/DriverSession';
import { Empty, Header, type Icon, Skeleton, Tap, useDriverTheme } from '../../src/features/driver/ui';

function Row({
  icon,
  label,
  value,
  action,
  danger,
}: {
  icon: Icon;
  label: string;
  value?: string;
  action?: () => void;
  danger?: boolean;
}) {
  const { c, s } = useDriverTheme();
  const color = danger ? c.danger : c.accent;
  return (
    <Tap
      accessibilityRole={action ? 'button' : 'text'}
      disabled={!action}
      onPress={action}
      style={[s.row, { minHeight: 56 }]}
    >
      <Ionicons name={icon} size={24} color={color} />
      <View style={s.flex}>
        <Text style={[value ? s.sub : s.name, danger && { color }]}>{label}</Text>
        {!!value && (
          <Text selectable style={s.regular}>
            {value}
          </Text>
        )}
      </View>
      {!!action && <Ionicons name="chevron-forward" color={c.muted} size={20} />}
    </Tap>
  );
}

export default function DriverProfile() {
  const { user, signOut } = useAuth();
  const { t, i18n } = useTranslation();
  const { s, c } = useDriverTheme();
  const { selection } = useDriver();
  const router = useRouter();
  const { switcherOpen, openSwitcher, closeSwitcher } = useSettingsAccountSwitcher();
  const { payslipsEnabled, loading: configLoading } = useStaffPortalConfig();
  const [profile, setProfile] = useState<StaffMyProfile | null>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setProfile(undefined);
    void StaffService.getMyProfile()
      .then((result) => {
        if (!cancelled) setProfile(result);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const displayName = profile?.display_name || user?.displayName || user?.first_name || t('driver_ui.driver');
  const dob = profile?.dob && new Date(profile.dob);
  const email = profile?.email || user?.email;
  const phone = profile?.phone || user?.phone;
  const buses = selection?.buses ?? (profile?.bus ? [profile.bus] : []);
  const logout = () =>
    alertCompat(t('driver_ui.log_out'), t('driver_ui.logout_confirm'), [
      { text: t('driver_ui.cancel'), style: 'cancel' },
      {
        text: t('driver_ui.log_out'),
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem('driver_auto_login');
          await signOut();
          router.replace('/welcome');
        },
      },
    ]);

  return (
    <View style={s.page}>
      <View style={s.column}>
        <TourTarget id="screen.driver-profile.overview">
          <Header title={t('driver_ui.my_profile')} />
        </TourTarget>
        <TourTarget id="screen.driver-profile.workspace" style={s.flex}>
          <TourScrollView contentContainerStyle={s.body}>
            <View style={[s.card, s.row]}>
              <AvatarUploader
                photoUrl={profile ? profile.photo_url : user?.photoUrl}
                name={displayName}
                size={76}
                accentColor={c.accent}
                ringColor={c.soft}
                ringWidth={3}
                onUploaded={(url) => setProfile((prev) => prev && { ...prev, photo_url: url })}
                onRemoved={() => setProfile((prev) => prev && { ...prev, photo_url: null })}
              />
              <View style={s.flex}>
                <Text style={s.heading}>{displayName}</Text>
                <Text style={s.sub}>
                  {[t('driver_ui.driver'), profile?.staff_code || user?.staff_code].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
            <View style={[s.card, { paddingVertical: 6, gap: 0 }]}>
              <Row
                icon="megaphone"
                label={t('driver_ui.updates')}
                action={() => router.navigate('/driver/updates')}
              />
              <Row
                icon="notifications"
                label={t('driver_ui.notifications')}
                action={() => {
                  void notificationInboxService.markAllRead();
                  router.push('/notifications');
                }}
              />
              <Row
                icon="calendar"
                label={t('driver_ui.calendar')}
                action={() => router.navigate('/driver/calendar')}
              />
              {payslipsEnabled && !configLoading && (
                <Row
                  icon="wallet"
                  label={t('driver_ui.my_payslips')}
                  action={() => router.navigate('/driver/payslip')}
                />
              )}
              <Row
                icon="settings"
                label={t('driver_ui.settings')}
                action={() => router.push('/Screen/settings')}
              />
            </View>
            <SelfAttendanceEntry />
            <AppTourQuickAction portal="driver" />
            {!!buses.length && (
              <View style={s.card}>
                <Text style={s.name}>{t('driver_ui.vehicle_and_route')}</Text>
                {buses.map((bus) => (
                  <Row
                    key={bus.id}
                    icon="bus"
                    label={[t('driver_ui.bus_label', { number: bus.bus_no }), bus.registration_no]
                      .filter(Boolean)
                      .join(' · ')}
                    value={(selection ? selection.routes.filter((r) => r.bus_id === bus.id) : profile?.routes)
                      ?.map((r) => r.name)
                      .join(', ')}
                  />
                ))}
              </View>
            )}
            {profile === undefined ? (
              <Skeleton />
            ) : profile === null ? (
              <Empty
                icon="cloud-offline-outline"
                title={t('driver_ui.load_failed')}
                onPress={() => setAttempt((a) => a + 1)}
              />
            ) : (
              <View style={s.card}>
                <Text style={s.name}>{t('driver_ui.personal_information')}</Text>
                {!!email && (
                  <Row
                    icon="mail-outline"
                    label={t('driver_ui.email_address')}
                    value={email}
                    action={() => void Linking.openURL('mailto:' + email)}
                  />
                )}
                {!!phone && <Row icon="call-outline" label={t('driver_ui.phone_number')} value={phone} />}
                {!!dob && !Number.isNaN(dob.getTime()) && (
                  <Row
                    icon="calendar-outline"
                    label={t('driver_ui.date_of_birth')}
                    value={dob.toLocaleDateString(driverDateLocale(i18n.language), {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  />
                )}
                {!!profile.address && (
                  <Row icon="location-outline" label={t('driver_ui.address')} value={profile.address} />
                )}
              </View>
            )}
            <View style={[s.card, { paddingVertical: 6 }]}>
              <Row icon="swap-horizontal" label={t('driver_ui.switch_account')} action={openSwitcher} />
              <View style={s.divider} />
              <Row icon="log-out-outline" label={t('driver_ui.log_out')} action={logout} danger />
            </View>
          </TourScrollView>
        </TourTarget>
        <SettingsAccountSwitcherSheet visible={switcherOpen} onClose={closeSwitcher} />
      </View>
    </View>
  );
}
