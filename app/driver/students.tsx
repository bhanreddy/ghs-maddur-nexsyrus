import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { TourTarget } from '@/src/features/app-tour';
import { api } from '../../src/services/apiClient';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { translateRelationship } from '../../src/utils/driverI18n';
import { useDriver } from '../../src/features/driver/DriverSession';
import { TripChoice } from '../../src/features/driver/TripChoice';
import {
  Empty,
  Header,
  HearName,
  IconButton,
  Sheet,
  Skeleton,
  Tap,
  useDriverTheme,
} from '../../src/features/driver/ui';

type Contact = { relationship: string; contact_name?: string; phone: string; is_primary: boolean };
type Student = {
  student_id: string;
  student_name: string;
  admission_no?: string;
  class_name?: string;
  section_name?: string;
  phone_contacts: Contact[];
};
type Roster = { id: string; stops: { stop_id: string; stop_name: string; students: Student[] }[] };
type Row = { key: string; title: string; student?: Student; last?: boolean };

const RosterRow = memo(function RosterRow({ row, onCall }: { row: Row; onCall: (student: Student) => void }) {
  const { s, c } = useDriverTheme();
  const { t } = useTranslation();
  const student = row.student;
  if (!student)
    return (
      <View style={[s.row, { paddingVertical: 12, paddingHorizontal: 4, gap: 6 }]}>
        <Ionicons name="location" size={22} color={c.accent} />
        <Text style={[s.name, s.flex]}>{row.title}</Text>
      </View>
    );
  const name = student.student_name || t('driver_ui.unknown');
  const phone = student.phone_contacts?.some((contact) => contact.phone?.trim());
  return (
    <View
      style={[
        s.row,
        { padding: 12, backgroundColor: c.surface, borderBottomWidth: 1, borderColor: c.line },
        row.last && { borderBottomLeftRadius: c.radii.control, borderBottomRightRadius: c.radii.control },
      ]}
    >
      <HearName id={row.key} name={name} />
      <View style={s.flex}>
        <Text style={s.name}>{name}</Text>
        <Text style={s.sub}>
          {[[student.class_name, student.section_name].filter(Boolean).join(' '), student.admission_no]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <Tap
        style={[s.icon, { backgroundColor: phone ? c.goodSoft : c.canvas }]}
        accessibilityLabel={phone ? t('driver_ui.call_student', { name }) : t('driver_ui.no_phone')}
        onPress={() => onCall(student)}
        disabled={!phone}
      >
        <Ionicons name={phone ? 'call' : 'call-outline'} color={phone ? c.good : c.muted} size={24} />
      </Tap>
    </View>
  );
});

export default function DriverStudents() {
  const { s, c } = useDriverTheme();
  const { t } = useTranslation();
  const { bus, route, routeName, stops, selection, error, refresh } = useDriver();
  const [routes, setRoutes] = useState<Roster[]>();
  const [version, setVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [calling, setCalling] = useState<Student>();
  const [query, setQuery] = useState('');
  const list = React.useRef<FlatList<Row>>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void api
      .get<{ routes: Roster[] }>('/transport/driver/my-students', undefined, { silent: true })
      .then((data) => {
        if (!cancelled) {
          setRoutes(data.routes);
          setFailed(false);
        }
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
  }, [version]);
  useEffect(() => {
    setQuery('');
    setCalling(undefined);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [route?.id]);

  const rows = useMemo(() => {
    const roster = routes?.find((r) => r.id === route?.id);
    const order = new Map(stops.map((stop, index) => [stop.stop_id, index]));
    const sorted = [...(roster?.stops ?? [])].sort(
      (a, b) => (order.get(a.stop_id) ?? Infinity) - (order.get(b.stop_id) ?? Infinity),
    );
    const term = query.trim().toLowerCase();
    const items: Row[] = [];
    for (const stop of sorted) {
      const students = stop.students.filter((student) =>
        [stop.stop_name, student.student_name, student.admission_no].some((field) =>
          field?.toLowerCase().includes(term),
        ),
      );
      if (!students.length) continue;
      items.push({ key: stop.stop_id, title: stop.stop_name });
      students.forEach((student, index) =>
        items.push({
          key: stop.stop_id + student.student_id,
          title: student.student_name,
          student,
          last: index === students.length - 1,
        }),
      );
    }
    return items;
  }, [stops, routes, route?.id, query]);

  const dial = useCallback(
    async (number: string) => {
      setCalling(undefined);
      try {
        await Linking.openURL('tel:' + encodeURIComponent(number.trim()));
      } catch {
        alertCompat(t('driver_ui.call_unavailable'), t('driver_ui.could_not_open_phone', { phone: number }));
      }
    },
    [t],
  );
  const call = useCallback(
    (student: Student) => {
      const available = student.phone_contacts.filter((contact) => contact.phone?.trim());
      if (available.length === 1) return void dial(available[0].phone);
      setCalling({ ...student, phone_contacts: available });
    },
    [dial],
  );
  const render = useCallback(({ item }: { item: Row }) => <RosterRow row={item} onCall={call} />, [call]);
  const reload = () => {
    void refresh();
    setVersion((v) => v + 1);
  };
  const total = rows.filter((row) => row.student).length;
  return (
    <View style={s.page}>
      <View style={s.column}>
        <TourTarget id="screen.driver-students.overview">
          <Header
            title={t('driver_ui.students')}
            speech={[routeName, t('driver_ui.student_count', { count: total }), t('driver_ui.listen_students')]}
          />
        </TourTarget>
        <TourTarget id="screen.driver-students.workspace" style={s.flex}>
          <View style={s.flex}>
            <View style={[s.body, { paddingBottom: 8 }]}>
              {bus && <TripChoice compact />}
              {!!route && (
                <View
                  style={[
                    s.row,
                    {
                      backgroundColor: c.surface,
                      borderRadius: c.radii.control,
                      paddingHorizontal: 12,
                      borderWidth: 1,
                      borderColor: c.line,
                    },
                  ]}
                >
                  <Ionicons name="search" size={22} color={c.muted} />
                  <TextInput
                    accessibilityLabel={t('driver_ui.search')}
                    style={[s.flex, s.regular, { minHeight: 50 }]}
                    placeholder={t('driver_ui.search')}
                    placeholderTextColor={c.muted}
                    value={query}
                    onChangeText={(value) => {
                      setQuery(value);
                      list.current?.scrollToOffset({ offset: 0, animated: false });
                    }}
                  />
                  {query ? (
                    <IconButton label={t('driver_ui.clear_search')} icon="close" onPress={() => setQuery('')} />
                  ) : (
                    <Text style={s.label}>{total}</Text>
                  )}
                </View>
              )}
            </View>
            <FlatList
              ref={list}
              data={failed ? [] : rows}
              renderItem={render}
              keyExtractor={(row) => row.key}
              keyboardShouldPersistTaps="handled"
              windowSize={7}
              initialNumToRender={12}
              contentContainerStyle={[s.body, { gap: 0 }]}
              refreshing={!!routes && loading}
              onRefresh={reload}
              ListEmptyComponent={
                failed || (error && !selection) ? (
                  <Empty
                    icon="cloud-offline-outline"
                    title={t('driver_ui.failed_to_load_students')}
                    onPress={reload}
                  />
                ) : loading || !selection ? (
                  <Skeleton />
                ) : (
                  <Empty
                    icon="people-outline"
                    title={t(query ? 'driver_ui.no_matches' : 'driver_ui.no_students_on_route')}
                    onPress={query ? () => setQuery('') : reload}
                    label={query ? t('driver_ui.clear_search') : undefined}
                  />
                )
              }
            />
          </View>
        </TourTarget>
        {calling && (
          <Sheet
            title={t('driver_ui.choose_number_for', { name: calling.student_name })}
            onClose={() => setCalling(undefined)}
          >
            {calling.phone_contacts.map((contact, index) => (
              <Tap
                key={contact.phone + index}
                style={[s.row, s.inset, { backgroundColor: c.goodSoft }]}
                onPress={() => void dial(contact.phone)}
              >
                <Ionicons name="call" size={24} color={c.good} />
                <View style={s.flex}>
                  <Text style={s.name}>
                    {[contact.contact_name, translateRelationship(contact.relationship, t)]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Text style={s.regular}>{contact.phone}</Text>
                </View>
              </Tap>
            ))}
          </Sheet>
        )}
      </View>
    </View>
  );
}
