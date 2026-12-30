import React, { useEffect, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import {
  type CalendarEvent,
  type SchoolDayStatus,
  calendarService,
  monthWindow,
} from '../../src/services/calendarService';
import { CalendarMonthGrid } from '../../src/components/calendar/CalendarMonthGrid';
import { CalendarDayView } from '../../src/components/calendar/CalendarDayView';
import { EventDetailModal } from '../../src/components/calendar/EventDetailModal';
import { Empty, Header, Skeleton, useDriverTheme } from '../../src/features/driver/ui';

const dateKey = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join(
    '-',
  );

export default function DriverCalendarScreen() {
  const { s, c } = useDriverTheme();
  const { t } = useTranslation();
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(() => dateKey(month));
  const [events, setEvents] = useState<CalendarEvent[]>();
  const [status, setStatus] = useState<SchoolDayStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [version, setVersion] = useState(0);
  const [detail, setDetail] = useState<CalendarEvent | null>(null);
  useEffect(() => {
    let cancelled = false;
    const { startDate, endDate } = monthWindow(month);
    void calendarService
      .getEvents({ startDate, endDate })
      .then((result) => {
        if (!cancelled) {
          setEvents(result);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month, version]);
  useEffect(() => {
    let cancelled = false;
    setStatus(null);
    void calendarService
      .getDayStatus(selected)
      .then((result) => {
        if (!cancelled) setStatus(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selected, version]);
  const selectMonth = (date: Date) => {
    setMonth(date);
    setSelected(dateKey(date));
  };
  const refresh = () => {
    setRefreshing(true);
    setVersion((v) => v + 1);
  };
  const dayEvents =
    events?.filter((event) => selected >= event.start_date && selected <= (event.end_date || event.start_date)) ??
    [];
  const dayTitle = status?.isHoliday ? t('driver_ui.holiday') : t('driver_ui.regular_day');
  const color = status?.isHoliday ? c.warning : c.good;
  return (
    <View style={s.page}>
      <View style={s.column}>
        <TourTarget id="screen.driver-calendar.overview">
          <Header title={t('driver_ui.calendar')} back />
        </TourTarget>
        <TourTarget id="screen.driver-calendar.workspace" style={s.flex}>
          <TourScrollView
            contentContainerStyle={s.body}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          >
            {failed ? (
              <Empty icon="cloud-offline-outline" title={t('driver_ui.load_failed')} onPress={refresh} />
            ) : !events ? (
              <Skeleton />
            ) : (
              <>
                <CalendarMonthGrid
                  currentDate={month}
                  selectedDate={selected}
                  events={events}
                  onSelectDate={setSelected}
                  onChangeMonth={(delta) =>
                    selectMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1))
                  }
                  onGoToday={() => selectMonth(new Date())}
                />
                {status && (
                  <View style={[s.row, s.inset, { backgroundColor: status.isHoliday ? c.warnSoft : c.goodSoft }]}>
                    <Ionicons name={status.isHoliday ? 'moon' : 'school'} color={color} size={24} />
                    <Text style={[s.name, s.flex, { color }]}>
                      {[dayTitle, status.holidayName].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                )}
                <CalendarDayView
                  selectedDate={selected}
                  dayStatus={status}
                  events={dayEvents}
                  onSelectEvent={setDetail}
                  isAdmin={false}
                />
              </>
            )}
          </TourScrollView>
        </TourTarget>
        <EventDetailModal visible={!!detail} event={detail} onClose={() => setDetail(null)} />
      </View>
    </View>
  );
}
