import React, { memo, useCallback, useEffect, useRef } from 'react';
import { FlatList, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { AppTourQuickAction, TourCondition, TourScrollView, TourTarget } from '../app-tour';
import SelfAttendanceEntry from '../../components/attendance/SelfAttendanceEntry';
import DriverTrackingHealth from '../../components/DriverTrackingHealth';
import { translateDriverDirection } from '../../utils/driverI18n';
import { useDriver, type Stop } from './DriverSession';
import { TripChoice } from './TripChoice';
import { Action, Empty, Header, Skeleton, Tap, useDriverTheme } from './ui';

const StopRow = memo(function StopRow({
  stop,
  index,
  last,
  current,
}: {
  stop: Stop;
  index: number;
  last: boolean;
  current: boolean;
}) {
  const { s, c } = useDriverTheme();
  const { t } = useTranslation();
  const done = stop.status === 'completed';
  const skipped = stop.status === 'skipped';
  const color = done ? c.good : skipped ? c.danger : current ? c.accent : c.muted;
  return (
    <View style={[s.row, styles.stop, { backgroundColor: c.surface, borderColor: c.line }, last && styles.last]}>
      <View style={[styles.track, s.center]}>
        {!last && <View style={[styles.line, { backgroundColor: c.line }]} />}
        {index > 0 && <View style={[styles.line, { top: 0, backgroundColor: c.line }]} />}
        <View
          style={[
            styles.number,
            s.center,
            { backgroundColor: done ? c.goodSoft : skipped ? c.dangerSoft : current ? c.selected : c.canvas },
          ]}
        >
          {done || skipped ? (
            <Ionicons name={done ? 'checkmark' : 'close'} size={22} color={color} />
          ) : (
            <Text style={[s.name, { color }]}>{index + 1}</Text>
          )}
        </View>
      </View>
      <View style={[s.flex, { paddingVertical: 12 }]}>
        <Text style={[s.name, current && { color }]}>{stop.stop_name}</Text>
        {stop.status !== 'pending' && <Text style={[s.sub, { color }]}>{t('driver_ui.' + stop.status)}</Text>}
      </View>
      <View
        style={[s.row, { gap: 6 }]}
        accessible
        accessibilityLabel={t('driver_ui.student_count', { count: stop.assigned_students })}
      >
        <Ionicons name="people" size={19} color={c.muted} />
        <Text style={s.label}>{stop.assigned_students}</Text>
      </View>
    </View>
  );
});

function LiveTrip() {
  const { trip, current, stops, attendance, act, busy, sending, sos } = useDriver();
  const { t } = useTranslation();
  const { c, s } = useDriverTheme();
  const router = useRouter();
  if (!trip) return null;
  const done = stops.filter((stop) => stop.status === 'completed' || stop.status === 'skipped').length;
  const elapsed = trip.started_at
    ? Math.max(0, Math.floor((Date.now() - Date.parse(trip.started_at)) / 60000))
    : 0;
  return (
    <>
      <View style={[s.card, c.shadow]}>
        <View style={s.row}>
          <View style={s.flex}>
            <Text style={[s.label, { color: c.good }]}>
              {t('driver_ui.in_progress')} · {t('driver_ui.minute_short', { count: elapsed })}
            </Text>
            <Text style={s.sub}>
              {t('driver_ui.stops')} {done} / {stops.length}
            </Text>
          </View>
          <Tap
            onPress={sos}
            disabled={sending}
            accessibilityLabel={t('driver_ui.send_sos')}
            style={[s.row, s.inset, { backgroundColor: c.dangerSoft, gap: 6 }]}
          >
            <Ionicons name="warning" size={24} color={c.danger} />
            <Text style={[s.name, { color: c.danger }]}>SOS</Text>
          </Tap>
        </View>
        <View style={[styles.progress, { backgroundColor: c.line }]}>
          <View
            style={[styles.progress, { backgroundColor: c.go, width: `${(100 * done) / (stops.length || 1)}%` }]}
          />
        </View>
        {current ? (
          <>
            <View style={s.row}>
              <View style={[s.icon, { backgroundColor: c.goodSoft }]}>
                <Ionicons name="location" color={c.good} size={30} />
              </View>
              <View style={s.flex} accessibilityLiveRegion="polite">
                <Text style={s.label}>
                  {t(current.status === 'arrived' ? 'driver_ui.at_stop' : 'driver_ui.next_stop_full')}
                </Text>
                <Text style={s.title}>{current.stop_name}</Text>
                <Text style={s.sub}>{t('driver_ui.student_count', { count: current.assigned_students })}</Text>
              </View>
            </View>
            <View style={s.wrap}>
              {attendance && (
                <Tap
                  style={[s.row, s.inset, { gap: 6 }]}
                  onPress={() => router.navigate('/driver/bus-attendance')}
                >
                  <Ionicons name="checkbox" color={c.accent} size={22} />
                  <Text style={s.link}>{t('driver_ui.go_attendance')}</Text>
                </Tap>
              )}
              {current.status === 'pending' && (
                <Tap style={[s.row, { marginLeft: 'auto', gap: 4 }]} disabled={!!busy} onPress={() => act('skip')}>
                  <Ionicons name="play-skip-forward-outline" color={c.muted} size={20} />
                  <Text style={s.label}>{t('driver_ui.skip_stop')}</Text>
                </Tap>
              )}
            </View>
          </>
        ) : (
          <View style={s.row}>
            <Ionicons name="checkmark-circle" color={c.good} size={32} />
            <Text style={[s.heading, s.flex]}>{t('driver_ui.trip_finished')}</Text>
          </View>
        )}
      </View>
      {Platform.OS !== 'web' && <DriverTrackingHealth />}
    </>
  );
}

function RouteSummary() {
  const { selection, trip, bus, route, stops, current, error, stopError, loadingStops, refresh, act, busy } =
    useDriver();
  const { s, c } = useDriverTheme();
  const { t } = useTranslation();
  if (!selection)
    return error ? (
      <Empty icon="cloud-offline-outline" title={t('driver_ui.could_not_load_trip')} onPress={refresh} />
    ) : (
      <Skeleton />
    );
  return (
    <View style={{ gap: 12 }}>
      {error && (
        <Tap onPress={refresh} style={[s.row, s.inset, { backgroundColor: c.warnSoft }]}>
          <Ionicons name="refresh" color={c.warning} size={22} />
          <Text style={[s.name, s.flex, { color: c.warning }]}>{t('driver_ui.last_sync_failed')}</Text>
          <Text style={[s.label, { color: c.warning }]}>{t('driver_ui.retry')}</Text>
        </Tap>
      )}
      <TourTarget id="driver.route">
        {bus || trip ? (
          <TripChoice compact={!!trip} />
        ) : (
          <Empty
            icon="bus-outline"
            title={t('driver_ui.no_bus_assigned')}
            hint={t('driver_ui.contact_admin_bus')}
            onPress={refresh}
          />
        )}
      </TourTarget>
      {trip && <LiveTrip />}
      {!!bus && !route && !trip && (
        <Empty
          icon="map-outline"
          title={t('driver_ui.no_route_assigned')}
          hint={t('driver_ui.contact_admin_route')}
          onPress={refresh}
        />
      )}
      {loadingStops && <Skeleton />}
      {stopError && <Empty icon="cloud-offline-outline" title={t('driver_ui.failed_stops')} onPress={refresh} />}
      {route && !trip && !loadingStops && !error && !stopError && !stops.length && (
        <Empty icon="location-outline" title={t('driver_ui.no_stops_on_route')} onPress={refresh} />
      )}
      {!!stops.length && (
        <View style={[s.row, styles.listTop, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Text style={[s.name, s.flex]}>
            {t('driver_ui.route_stops')} · {stops.length}
          </Text>
          {trip && current ? (
            <Tap disabled={!!busy} style={[s.row, { gap: 6 }]} onPress={() => act('end')}>
              <Ionicons name="stop-circle-outline" color={c.danger} size={20} />
              <Text style={[s.label, { color: c.danger }]}>{t('driver_ui.end_trip')}</Text>
            </Tap>
          ) : (
            <Text style={s.label}>
              {t('driver_ui.student_count', {
                count: stops.reduce((sum, item) => sum + item.assigned_students, 0),
              })}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

function Tools() {
  const { calibration, trip } = useDriver();
  const { t } = useTranslation();
  const { s, c } = useDriverTheme();
  return (
    <View style={{ gap: 8, paddingVertical: 12 }}>
      {calibration && (
        <View style={[s.row, { padding: 8 }]}>
          <Ionicons
            name={calibration.is_calibrated ? 'checkmark-circle' : 'compass-outline'}
            size={22}
            color={c.muted}
          />
          <View style={s.flex}>
            <Text style={s.label}>
              {calibration.is_calibrated
                ? t('driver_ui.route_calibrated')
                : t('driver_ui.calibrating_route') +
                  ' · ' +
                  t('driver_ui.trip_of', {
                    current: Math.min(
                      calibration.clean_trip_count + 1,
                      calibration.required_clean_trip_count || 4,
                    ),
                    total: calibration.required_clean_trip_count || 4,
                  })}
            </Text>
            <Text style={s.sub}>
              {t(calibration.is_calibrated ? 'driver_ui.calibrated_sub' : 'driver_ui.calibrating_sub')}
            </Text>
          </View>
        </View>
      )}
      {!trip && <SelfAttendanceEntry />}
      <AppTourQuickAction portal="driver" />
    </View>
  );
}

export default function TripBoard({ target }: { target: 'screen.driver-dashboard' | 'screen.driver-trip' }) {
  const {
    trip,
    bus,
    route,
    leg,
    routeName,
    current,
    stops,
    act,
    busy,
    refresh,
    refreshing,
    confirmed,
    error,
    stopError,
  } = useDriver();
  const { t } = useTranslation();
  const { s } = useDriverTheme();
  const focused = useIsFocused();
  const list = useRef<FlatList<Stop>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [trip?.id, route?.id, leg]);
  const action = !trip ? 'start' : !current ? 'end' : current.status === 'arrived' ? 'complete' : 'arrive';
  const control = {
    start: { icon: 'play', label: t('driver_ui.start_trip') },
    end: { icon: 'stop', label: t('driver_ui.end_trip') },
    arrive: { icon: 'location', label: t('driver_ui.arrive') },
    complete: { icon: 'checkmark-circle', label: t('driver_ui.complete_stop') },
  } as const;
  const speech = [
    bus && t('driver_ui.bus_label', { number: bus.bus_no }),
    routeName,
    route && translateDriverDirection(route.direction === 'both' ? leg : route.direction, t),
    current &&
      t(!trip ? 'driver_ui.first_stop' : action === 'arrive' ? 'driver_ui.next_stop_full' : 'driver_ui.at_stop'),
    current?.stop_name,
    error || stopError
      ? t('driver_ui.last_sync_failed')
      : !bus
        ? t('driver_ui.contact_admin_bus')
        : !route
          ? t('driver_ui.contact_admin_route')
          : stops.length
            ? t('driver_ui.listen_' + action)
            : undefined,
  ];
  const renderStop = useCallback(
    ({ item, index }: { item: Stop; index: number }) => (
      <StopRow
        stop={item}
        index={index}
        current={current?.stop_id === item.stop_id}
        last={index === stops.length - 1}
      />
    ),
    [current?.stop_id, stops.length],
  );
  return (
    <View style={s.page}>
      <View style={s.column}>
        {focused && <TourCondition name="driver.active-trip" available={!!trip} />}
        <TourTarget id={`${target}.overview`}>
          <Header title={t('driver_ui.trip')} speech={speech} />
        </TourTarget>
        <TourTarget id={`${target}.workspace`} style={s.flex}>
          <FlatList
            ref={list}
            data={stops}
            keyExtractor={(item) => item.stop_id}
            ListHeaderComponent={<RouteSummary />}
            ListFooterComponent={<Tools />}
            renderScrollComponent={(props) => <TourScrollView {...props} />}
            renderItem={renderStop}
            initialNumToRender={8}
            windowSize={7}
            maxToRenderPerBatch={8}
            contentContainerStyle={[s.body, { gap: 0 }]}
            showsVerticalScrollIndicator={false}
            refreshing={refreshing}
            onRefresh={refresh}
          />
        </TourTarget>
        {(trip || (route && !!stops.length)) && (
          <View style={s.dock}>
            <TourTarget id={trip ? 'driver.current-stop' : 'driver.start'}>
              <Action
                icon={control[action].icon}
                tone={action === 'end' ? 'stop' : 'go'}
                label={trip && current ? control[action].label + ' · ' + current.stop_name : control[action].label}
                busy={!!busy}
                disabled={!confirmed || (!trip && (error || stopError))}
                onPress={() => act(action)}
              />
            </TourTarget>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  listTop: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  stop: { paddingHorizontal: 16, borderLeftWidth: 1, borderRightWidth: 1, minHeight: 58 },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  track: { alignSelf: 'stretch', width: 36 },
  line: { position: 'absolute', top: '50%', height: '50%', width: 3, left: 16 },
  number: { width: 36, height: 36, borderRadius: 18 },
  progress: { height: 8, borderRadius: 8, overflow: 'hidden' },
});
