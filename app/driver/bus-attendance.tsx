import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { TourTarget } from '@/src/features/app-tour';
import { BusAttendanceService, type BusStopStudent } from '../../src/services/busAttendanceService';
import { useDriver } from '../../src/features/driver/DriverSession';
import {
  Action,
  Empty,
  Header,
  HearName,
  IconButton,
  Skeleton,
  Tap,
  useDriverTheme,
} from '../../src/features/driver/ui';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import * as Haptics from '../../src/utils/haptics';

type Mark = 'present' | 'absent';
const Passenger = memo(function Passenger({
  student,
  mark,
  disabled,
}: {
  student: BusStopStudent;
  mark: (id: string, status: Mark) => void;
  disabled: boolean;
}) {
  const { c, s } = useDriverTheme();
  const { t } = useTranslation();
  const name = student.student_name || t('driver_ui.unknown');
  const [broken, setBroken] = useState(false);
  return (
    <View style={[s.card, s.row, { gap: 8, paddingHorizontal: 8, paddingVertical: 12 }]}>
      {student.photo_url && !broken ? (
        <Image source={{ uri: student.photo_url }} style={s.icon} onError={() => setBroken(true)} />
      ) : (
        <HearName id={student.student_id} name={name} />
      )}
      <View style={s.flex}>
        <Text style={s.name}>{name}</Text>
        <Text style={s.sub}>
          {[student.class_name, student.section_name, student.admission_no].filter(Boolean).join(' ')}
        </Text>
      </View>
      {(['present', 'absent'] as const).map((value) => {
        const checked = student.attendance_status === value;
        const label = t(value === 'present' ? 'driver_ui.mark_present' : 'driver_ui.mark_absent');
        const color = value === 'present' ? c.go : c.stop;
        const ink = checked ? c.white : value === 'present' ? c.good : c.danger;
        return (
          <Tap
            key={value}
            disabled={disabled}
            onPress={() => mark(student.student_id, value)}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            accessibilityLabel={name + ', ' + label}
            style={[
              s.center,
              {
                minHeight: 60,
                minWidth: 60,
                maxWidth: '28%',
                padding: 4,
                borderRadius: c.radii.control,
                backgroundColor: checked ? color : value === 'present' ? c.goodSoft : c.dangerSoft,
              },
            ]}
          >
            <Ionicons name={value === 'present' ? 'checkmark' : 'close'} color={ink} size={26} />
            <Text style={[s.label, { fontSize: c.sizes.xs, color: ink, textAlign: 'center' }]}>{label}</Text>
          </Tap>
        );
      })}
    </View>
  );
});

function Attendance() {
  const { c, s } = useDriverTheme();
  const { t } = useTranslation();
  const { stops, current, trip, bus } = useDriver();
  const [stopId, setStopId] = useState(current?.stop_id ?? stops[0]?.stop_id);
  const index = stops.findIndex((stop) => stop.stop_id === stopId);
  const stop = stops[index];
  const [students, setStudents] = useState<BusStopStudent[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const savingRef = useRef(false);
  const focused = useIsFocused();
  const lastCurrent = useRef(current?.stop_id);
  const list = useRef<FlatList<BusStopStudent>>(null);

  const select = useCallback((id: string) => {
    setSaved(false);
    setDirty(false);
    setStudents([]);
    setLoading(true);
    setStopId(id);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);
  // Follow the trip when returning from the board. Never replace an open roll
  // call or an unsaved draft when GPS advances to another stop.
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (
      focused &&
      !wasFocused.current &&
      !dirty &&
      !saving &&
      current &&
      lastCurrent.current !== current.stop_id
    ) {
      lastCurrent.current = current.stop_id;
      if (current.stop_id !== stopId) select(current.stop_id);
    }
    wasFocused.current = focused;
  }, [current, dirty, focused, saving, select, stopId]);

  useEffect(() => {
    if (!stopId || !trip?.id) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    void BusAttendanceService.getStopStudents(stopId, trip.id)
      .then((data) => {
        if (!cancelled) setStudents(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stopId, trip?.id, version]);

  const change = (id?: string) => {
    if (savingRef.current) return;
    const proceed = () => {
      if (id) select(id);
      else {
        setDirty(false);
        setSaved(false);
        setStudents([]);
        setVersion((v) => v + 1);
      }
    };
    if (!dirty) return proceed();
    alertCompat(t('driver_ui.unsaved'), t('driver_ui.discard_hint'), [
      { text: t('driver_ui.cancel'), style: 'cancel' },
      { text: t('driver_ui.discard'), style: 'destructive', onPress: proceed },
    ]);
  };
  const mark = useCallback((id: string | null, value: Mark) => {
    if (savingRef.current) return;
    void Haptics.selectionAsync().catch(() => {});
    setStudents((prev) =>
      prev.map((item) => (id == null || item.student_id === id ? { ...item, attendance_status: value } : item)),
    );
    setDirty(true);
    setSaved(false);
  }, []);
  const remaining = students.filter((student) => !student.attendance_status).length;
  const present = students.filter((student) => student.attendance_status === 'present').length;
  const save = async () => {
    if (!trip || !stop || savingRef.current || loading || failed || remaining || !students.length) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await BusAttendanceService.markAttendance({
        trip_id: trip.id,
        route_id: trip.route_id,
        stop_id: stop.stop_id,
        // The server compares against the trip's school date, including on overnight runs.
        date: new Date(new Date(trip.trip_date ?? trip.started_at ?? Date.now()).getTime() + 330 * 60_000)
          .toISOString()
          .slice(0, 10),
        attendance: students.map((student) => ({
          student_id: student.student_id,
          status: student.attendance_status!,
        })),
      });
      setDirty(false);
      setSaved(true);
      void Haptics.notificationAsync().catch(() => {});
    } catch {
      alertCompat(t('driver_ui.error'), t('driver_ui.failed_to_save_attendance'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const render = useCallback(
    ({ item }: { item: BusStopStudent }) => <Passenger student={item} mark={mark} disabled={saving} />,
    [mark, saving],
  );
  const next = stops[index + 1];
  return (
    <>
      <TourTarget id="screen.driver-bus-attendance.overview">
        <Header
          title={t('driver_ui.bus-attendance')}
          speech={[
            stop?.stop_name,
            t('driver_ui.student_count', { count: students.length }),
            t('driver_ui.listen_attendance'),
          ]}
        />
      </TourTarget>
      <TourTarget id="screen.driver-bus-attendance.workspace" style={s.flex}>
        <View style={s.flex}>
          <View style={[s.body, { paddingBottom: 8 }]}>
            <TourTarget id="driver.attendance.stop">
              <View style={[s.card, s.row, { padding: 12 }]}>
                <IconButton
                  icon="chevron-back"
                  label={t('driver_ui.previous_stop')}
                  disabled={saving || index <= 0}
                  onPress={() => change(stops[index - 1].stop_id)}
                />
                <View style={[s.flex, s.center]}>
                  <Text style={[s.sub, { textAlign: 'center' }]}>
                    {bus?.bus_no} · {t('driver_ui.stop_of', { current: index + 1, total: stops.length })}
                  </Text>
                  <Text style={[s.heading, { textAlign: 'center' }]}>{stop?.stop_name}</Text>
                </View>
                <IconButton
                  icon="chevron-forward"
                  label={t('driver_ui.next_stop_full')}
                  disabled={saving || !next}
                  onPress={() => change(next.stop_id)}
                />
              </View>
            </TourTarget>
            {!!students.length && (
              <View style={[s.wrap, { justifyContent: 'space-between' }]}>
                <View style={s.wrap}>
                  <Ionicons name="checkmark-circle" color={c.good} size={22} />
                  <Text style={s.name}>{present}</Text>
                  <Ionicons name="close-circle" color={c.danger} size={22} />
                  <Text style={s.name}>{students.length - present - remaining}</Text>
                </View>
                <Tap style={[s.row, { gap: 6 }]} onPress={() => mark(null, 'present')} disabled={saving}>
                  <Ionicons name="checkmark-done" color={c.accent} size={24} />
                  <Text style={s.link}>{t('driver_ui.mark_all_present')}</Text>
                </Tap>
              </View>
            )}
          </View>
          <TourTarget id="driver.attendance.list" style={s.flex}>
            <FlatList
              ref={list}
              data={students}
              keyExtractor={(item) => item.student_id}
              renderItem={render}
              windowSize={7}
              initialNumToRender={8}
              contentContainerStyle={s.body}
              refreshing={false}
              onRefresh={() => change()}
              ListEmptyComponent={
                loading ? (
                  <Skeleton />
                ) : failed ? (
                  <Empty
                    icon="cloud-offline-outline"
                    title={t('driver_ui.failed_to_load_students')}
                    onPress={() => change()}
                  />
                ) : (
                  <Empty icon="people-outline" title={t('driver_ui.no_students_at_stop')} />
                )
              }
            />
          </TourTarget>
        </View>
      </TourTarget>
      {!!students.length && (
        <View style={s.dock}>
          {saved && (
            <Text accessibilityLiveRegion="polite" style={[s.name, { textAlign: 'center', color: c.good }]}>
              {t('driver_ui.attendance_saved')}
            </Text>
          )}
          {saved ? (
            next && (
              <Action
                label={t('driver_ui.move_to_next_stop')}
                icon="arrow-forward"
                onPress={() => change(next.stop_id)}
              />
            )
          ) : (
            <Action
              icon={remaining ? 'people' : 'checkmark-circle'}
              busy={saving}
              disabled={!!remaining || !dirty}
              label={
                remaining ? t('driver_ui.remaining_count', { count: remaining }) : t('driver_ui.save_attendance')
              }
              onPress={save}
            />
          )}
        </View>
      )}
    </>
  );
}

export default function DriverBusStopAttendanceScreen() {
  const { s } = useDriverTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { selection, trip, stops, attendance, error, refresh } = useDriver();
  const ready = attendance && trip && !!stops.length;
  return (
    <View style={s.page}>
      <View style={s.column}>
        {ready ? (
          <Attendance key={trip.id} />
        ) : (
          <>
            <Header title={t('driver_ui.bus_attendance')} />
            <View style={s.body}>
              {attendance === undefined ? (
                <Skeleton />
              ) : attendance === false ? (
                <Empty
                  icon="lock-closed"
                  title={t('driver_ui.feature_disabled')}
                  hint={t('driver_ui.attendance_disabled_by_admin')}
                />
              ) : error || attendance === null ? (
                <Empty icon="refresh" title={t('driver_ui.load_failed')} onPress={refresh} />
              ) : !selection ? (
                <Skeleton />
              ) : (
                <Empty
                  icon="bus"
                  title={t('driver_ui.no_active_trip')}
                  label={t('driver_ui.view_trip')}
                  onPress={() => router.navigate('/driver/dashboard')}
                />
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
}
