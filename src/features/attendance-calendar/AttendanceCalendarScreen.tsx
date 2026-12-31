import { isLocal, regionalField } from '../../config/language';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import ScreenLayout from '../../components/ScreenLayout';
import StudentHeader from '../../components/StudentHeader';
import ParentAttendanceCalendar from '../../components/attendance/ParentAttendanceCalendar';
import AppDatePicker from '../../components/AppDatePicker';
import { useAuth } from '../../hooks/useAuth';
import { useStudentQuery } from '../../hooks/useStudentQuery';
import { api } from '../../services/apiClient';
import type { Student } from '../../types/models';
import type { AcademicActivity, ActivityFilter, ActivityPeriod, AttendanceCalendarData, AttendanceDay, CalendarCapabilities } from './types';
import { activityKind, completedActivity, defaultSelectedDate, filterActivities, formatDay, monthShift, uniqueActivities } from './model';
import { Action, Body, Card, Heading, Summary, ui, useAttendanceUI } from './ui';
import { exportAttendanceReport } from './exportReport';

function ActivityButton({ event, onPress }: { event: AcademicActivity; onPress: () => void }) {
  const { p, c, locale, language } = useAttendanceUI(); const kind = activityKind(event);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${c[kind]}: ${isLocal(language) && regionalField(event.title_te) ? regionalField(event.title_te) : event.title}`}
    onPress={onPress} style={({ pressed }) => [styles.activity, { borderColor: p.border, backgroundColor: p[kind].bg, opacity: pressed ? 0.7 : 1 }]}>
    <Text style={[styles.activityIcon, { color: p[kind].ink }]}>{p[kind].symbol}</Text>
    <View style={styles.flex}><Text style={[styles.title, { color: p.text }]}>{isLocal(language) && regionalField(event.title_te) ? regionalField(event.title_te) : event.title}</Text>
      <Body>{formatDay(event.start_date, locale, { day: 'numeric', month: 'short', year: 'numeric' })}{event.end_date !== event.start_date ? ` – ${formatDay(event.end_date, locale, { day: 'numeric', month: 'short' })}` : ''} · {c[kind]}</Body></View>
  </Pressable>;
}
function Sheet({ title, visible, onClose, children }: { title: string; visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const { p, c } = useAttendanceUI();
  return <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
    <View style={styles.scrim}><View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: p.surface }]}>
      <ScrollView contentContainerStyle={ui.stack}><Heading>{title}</Heading>{children}<Action onPress={onClose}>{c.close}</Action></ScrollView>
    </View></View>
  </Modal>;
}
function DayDetail({ day, timezone, onEvent }: { day: AttendanceDay; timezone: string; onEvent: (e: AcademicActivity) => void }) {
  const { p, c, locale, language } = useAttendanceUI(); const status = day.attendance_display_status;
  return <Card><View accessibilityLiveRegion="polite" style={ui.stack}>
    <Body>{formatDay(day.date, locale)}</Body>
    <Text style={[styles.detailStatus, { color: p[status].ink }]}>{p[status].symbol} {c[status]}</Text>
    {status === 'NOT_MARKED' && <Body>{c.pending}</Body>}
    {!day.is_attendance_expected && day.day_type !== 'OUTSIDE_ENROLLMENT' && <Body>{day.day_type === 'WEEKLY_HOLIDAY' ? c.weekly : isLocal(language) && regionalField(day.holiday_name_te) ? regionalField(day.holiday_name_te) : day.holiday_name} · {c.holiday}</Body>}
    {day.day_type === 'OUTSIDE_ENROLLMENT' && <Body>{c.outside}</Body>}
    {day.attendance?.marked_at && <Body>{c.marked}: {new Date(day.attendance.marked_at).toLocaleString(locale, { timeZone: timezone })} · {day.attendance.teacher_name || day.attendance.source_label}</Body>}
    {day.class_name && <Body>{day.class_name} / {day.section_name}</Body>}
    {(day.conflict || day.has_record_conflict) && <Body>{c.conflict}</Body>}
    {day.events.map(e => <ActivityButton key={`${e.id}:${e.start_date}`} event={e} onPress={() => onEvent(e)} />)}
  </View></Card>;
}
function DayRows({ days }: { days: AttendanceDay[] }) {
  const { p, c, locale } = useAttendanceUI(); const [limit, setLimit] = useState(20);
  return <View style={ui.stack}>{days.slice(0, limit).map(day => <View key={day.date} style={[styles.dayRow, { borderColor: p.border }]}>
    <Body>{formatDay(day.date, locale, { day: 'numeric', month: 'short', year: 'numeric' })}</Body>
    <Text style={{ color: p[day.attendance_display_status].ink, fontWeight: '600' }}>{p[day.attendance_display_status].symbol} {c[day.attendance_display_status]}</Text>
    {!!day.events.length && <Body>{day.events.map(e => e.title).join(' · ')}</Body>}
  </View>)}{limit < days.length && <Action onPress={() => setLimit(n => n + 20)}>{c.more}</Action>}</View>;
}
function MonthBreakdown({ data }: { data: AttendanceCalendarData }) {
  const { c, locale } = useAttendanceUI(); const [expanded, setExpanded] = useState<string | null>(null);
  return <View style={ui.stack}><Heading>{c.months}</Heading>{data.months.map(month => <View key={month.month} style={ui.stack}>
    <Action selected={expanded === month.month} onPress={() => setExpanded(old => old === month.month ? null : month.month)}>
      {formatDay(`${month.month}-01`, locale, { month: 'long', year: 'numeric' })} · {month.attendance_percentage == null ? '—' : `${month.attendance_percentage.toFixed(1)}%`}
    </Action>
    {expanded === month.month && <><Summary metrics={month} title={formatDay(`${month.month}-01`, locale, { month: 'long' })} />
      <DayRows key={month.month} days={data.days.filter(d => d.date.startsWith(month.month))} /></>}
  </View>)}</View>;
}
function ReportPanel({ data, studentId }: { data: AttendanceCalendarData; studentId: string }) {
  const { c, p, language, locale } = useAttendanceUI();
  const last = [data.to_date, data.school_today, data.academic_year.end_date].sort()[0];
  const first = [data.from_date, data.academic_year.start_date].sort().at(-1)!;
  const [from, setFrom] = useState(first); const [to, setTo] = useState(last);
  const [report, setReport] = useState<AttendanceCalendarData | null>(null);
  const [busy, setBusy] = useState(false); const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(''); const [showDays, setShowDays] = useState(false);
  const [preset, setPreset] = useState('month'); const live = useRef(true); const generation = useRef(0); const exportLock = useRef(false);
  useEffect(() => { live.current = true; const requests = generation; return () => { live.current = false; requests.current++; }; }, []);
  const valid = !!from && !!to && from <= to && from >= data.academic_year.start_date && to <= data.academic_year.end_date && to <= data.school_today;
  const generate = async () => {
    if (!valid) { setError(c.rangeError); return; }
    const ticket = ++generation.current; setBusy(true); setError('');
    try {
      const result = await api.get<AttendanceCalendarData>(`/students/${studentId}/attendance/report`, { from_date: from, to_date: to, academic_year_id: data.academic_year.id }, { silent: true });
      if (live.current && ticket === generation.current) { setReport(result); setShowDays(false); }
    } catch (e) { if (live.current && ticket === generation.current) setError(e instanceof Error ? `${c.error} ${e.message}` : c.error); }
    finally { if (live.current && ticket === generation.current) setBusy(false); }
  };
  const exportFile = async (print: boolean) => {
    if (!report || exportLock.current) return;
    exportLock.current = true; setExporting(true); setError('');
    try { await exportAttendanceReport(report, language, print); }
    catch { if (live.current) setError(c.exportError); }
    finally { exportLock.current = false; if (live.current) setExporting(false); }
  };
  const setRange = (kind: string) => {
    setPreset(kind); setError('');
    if (kind !== 'custom') { setFrom(kind === 'year' ? data.academic_year.start_date : first); setTo(last); }
  };
  return <Card><Heading>{c.report}</Heading>
    <View style={ui.wrap}>{[['month', c.currentMonth], ['year', c.yearToDate], ['custom', c.custom]].map(([id, label]) => <Action key={id} selected={preset === id} onPress={() => setRange(id)}>{label}</Action>)}</View>
    <AppDatePicker label={c.from} value={from} onChange={v => { setPreset('custom'); setFrom(v); }} minimumDate={data.academic_year.start_date} maximumDate={last} />
    <AppDatePicker label={c.to} value={to} onChange={v => { setPreset('custom'); setTo(v); }} minimumDate={data.academic_year.start_date} maximumDate={last} />
    {!valid && <Body live>{c.rangeError}</Body>}
    <Action onPress={generate} disabled={busy || !valid}>{busy ? c.generating : c.generate}</Action>
    {!!error && <Body live>{error}</Body>}
    {report && <View style={ui.stack}>
      <Body>{report.from_date} — {report.to_date}</Body><Summary metrics={report.summary} title={c.report} />
      <Body>{c[report.summary.report_status]} · {report.summary.report_status === 'FINALIZED' ? c.finalized : c.provisional}</Body>
      <MonthBreakdown data={report} />
      <Action selected={showDays} onPress={() => setShowDays(v => !v)}>{c.days}</Action>
      {showDays && <DayRows key={report.generated_at} days={report.days} />}
      <View style={ui.wrap}><Action disabled={exporting} onPress={() => exportFile(false)}>{c.download}</Action><Action disabled={exporting} onPress={() => exportFile(true)}>{c.print}</Action></View>
      {exporting && <ActivityIndicator color={p.action} />}
      <Body>{c.generated}: {new Date(report.generated_at).toLocaleString(locale, { timeZone: report.timezone })}</Body>
    </View>}
  </Card>;
}

export default function AttendanceCalendarScreen({ capabilities }: { capabilities: CalendarCapabilities }) {
  const focused = useIsFocused();
  const { user } = useAuth(); const { p, c, locale, language } = useAttendanceUI();
  const { width } = useWindowDimensions();
  const [month, setMonth] = useState(capabilities.school_today.slice(0, 7)); const [picked, setPicked] = useState<string | null>(null);
  const [filter, setFilter] = useState<ActivityFilter>('ALL'); const [period, setPeriod] = useState<ActivityPeriod>('ALL');
  const [filterOpen, setFilterOpen] = useState(false); const [monthOpen, setMonthOpen] = useState(false);
  const [monthChoice, setMonthChoice] = useState(`${month}-01`); const [selectedEvent, setSelectedEvent] = useState<AcademicActivity | null>(null);
  const [allUpcoming, setAllUpcoming] = useState(false); const [page, setPage] = useState(1); const [limit, setLimit] = useState(5);
  const [showAttendanceDays, setShowAttendanceDays] = useState(false);
  const [showYear, setShowYear] = useState(false); const [refreshing, setRefreshing] = useState(false);
  const profile = useStudentQuery<Student>('/students/profile/me', `attendance-calendar:profile:${user?.schoolId}:${user?.portalContexts?.activeContextId}`, 180000, user?.userId, { enabled: !!user, revalidateOnMount: true });
  const studentId = profile.data?.id;
  const scope = `${user?.schoolId}:${user?.userId}:${user?.portalContexts?.activeContextId}:${studentId}`;
  const query = useStudentQuery<AttendanceCalendarData>(`/students/${studentId}/attendance/calendar`, `attendance-calendar:${scope}:${month}`, 60000, user?.userId,
    { enabled: !!studentId, query: { month }, persist: true, revalidateOnMount: true });
  const queried = query.data;
  const data = queried && queried.student.id === studentId && queried.from_date.startsWith(month) ? queried : null;
  const today = data?.school_today || capabilities.school_today;
  const year = data?.academic_year;
  const prev = monthShift(month, -1); const next = monthShift(month, 1);
  // Adjacent month caches use exactly the same keys as navigation queries.
  useStudentQuery<AttendanceCalendarData>(`/students/${studentId}/attendance/calendar`, `attendance-calendar:${scope}:${prev}`, 60000, user?.userId,
    { enabled: !!data && !!studentId, query: { month: prev }, persist: true });
  useStudentQuery<AttendanceCalendarData>(`/students/${studentId}/attendance/calendar`, `attendance-calendar:${scope}:${next}`, 60000, user?.userId,
    { enabled: !!data && !!studentId, query: { month: next }, persist: true });
  const yearEnd = year ? [year.end_date, today].sort()[0] : today;
  const yearQuery = useStudentQuery<AttendanceCalendarData>(`/students/${studentId}/attendance/report`, `attendance-calendar:year:${scope}:${year?.id}`, 60000, user?.userId,
    { enabled: showYear && !!year && year.start_date <= yearEnd, query: { academic_year_id: year?.id, from_date: year?.start_date, to_date: yearEnd }, revalidateOnMount: true });
  const yearData = yearQuery.data;
  const upcoming = useStudentQuery<{ events: AcademicActivity[]; meta: { page: number; total_pages: number } }>('/calendar', `attendance-calendar:activities:${scope}:${year?.id}`, 60000, user?.userId,
    { enabled: allUpcoming && !!studentId && !!year && today <= year.end_date, query: { student_id: studentId, academic_year_id: year?.id, start_date: today, end_date: year?.end_date, activity_period: 'UPCOMING', activity_type: filter, page, limit: 20 }, revalidateOnMount: true });
  const syncSources = useRef<() => void>(() => {});
  syncSources.current = () => {
    void query.refetch();
    if (showYear) void yearQuery.refetch();
    if (allUpcoming) void upcoming.refetch();
  };
  useEffect(() => {
    if (!focused || !studentId) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'background' || (typeof document !== 'undefined' && document.hidden)) return;
      syncSources.current();
    }, 30000);
    return () => clearInterval(timer);
  }, [focused, studentId]);
  const selected = data?.days.find(d => d.date === (picked || defaultSelectedDate(data.days, today)));
  const activityEvents = useMemo(() => allUpcoming ? upcoming.data?.events || [] : data ? uniqueActivities(data.days) : [], [allUpcoming, upcoming.data, data]);
  const visibleEvents = filterActivities(activityEvents, filter, allUpcoming ? 'UPCOMING' : period, today);
  const attendanceFilter = ['present', 'absent', 'half_day', 'NOT_MARKED'].includes(filter);
  const filteredDays = data?.days.filter(d => !d.is_future && (filter === 'present' ? ['present', 'late'].includes(d.attendance_display_status) : d.attendance_display_status === filter)).reverse() || [];
  const filters: [ActivityFilter, string][] = [['ALL', c.ALL], ['present', c.presentFilter], ['absent', c.absentFilter], ['half_day', c.halfFilter], ['NOT_MARKED', c.NOT_MARKED], ['EXAM', c.examFilter], ['HOLIDAY', c.holidays], ['SCHOOL_EVENT', c.eventsFilter]];
  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([query.refetch(), profile.refetch(), ...(showYear ? [yearQuery.refetch()] : []), ...(allUpcoming ? [upcoming.refetch()] : [])]); }
    finally { setRefreshing(false); }
  };
  const navigate = (date: Date) => { setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`); setPicked(null); setPage(1); setLimit(5); setShowYear(false); setShowAttendanceDays(false); };
  const eventTitle = selectedEvent ? isLocal(language) && regionalField(selectedEvent.title_te) ? regionalField(selectedEvent.title_te) : selectedEvent.title : '';
  return <ScreenLayout style={{ backgroundColor: p.base }}><StudentHeader showBackButton title={c.title} />
    <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: width < 360 ? 4 : 8 }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={p.action} />}>
      <View style={ui.between}><View style={styles.flex}><Heading>{c.daily}</Heading><Body>{c.tap}</Body></View><Action onPress={() => { setMonth(today.slice(0, 7)); setPicked(today); }}>{c.today}</Action></View>
      {data?.student.student_name && <Body>{data.student.student_name} · {selected?.class_name} {selected?.section_name}</Body>}
      <ParentAttendanceCalendar month={new Date(`${month}-01T12:00:00`)} selectedDate={selected?.date || null} dateLocale={locale} days={data?.days || []} today={today}
        loading={query.loading && !data} onMonthChange={navigate} onSelectDate={setPicked} onChooseMonth={() => { setMonthChoice(`${month}-01`); setMonthOpen(true); }} />
      {(query.loading || profile.loading) && !data && <ActivityIndicator color={p.action} accessibilityLabel={c.loading} />}
      {(query.error || profile.error) && <Card><Body live>{data ? c.offline : c.error}</Body><Action onPress={refresh}>{c.retry}</Action></Card>}
      {selected && <DayDetail day={selected} timezone={data!.timezone} onEvent={setSelectedEvent} />}
      {data && <>
        {!selected && <Card><Body>{month > today.slice(0, 7) ? c.future : c.outside}</Body></Card>}
        <Card><Summary metrics={data.summary} title={c.monthly} /></Card>
        <Card><Heading>{c.activities}</Heading>
          <Action onPress={() => setFilterOpen(true)} label={c.view}>{c.view}: {filters.find(([id]) => id === filter)?.[1]} ▾</Action>
          {!attendanceFilter && <><View style={ui.wrap}><Action selected={!allUpcoming} onPress={() => { setAllUpcoming(false); setPage(1); }}>{c.thisMonth}</Action><Action selected={allUpcoming} onPress={() => { setAllUpcoming(true); setPage(1); }}>{c.allUpcoming}</Action></View>
            {!allUpcoming && <View style={ui.wrap}>{(['UPCOMING', 'COMPLETED', 'ALL'] as const).map(id => <Action key={id} selected={period === id} onPress={() => { setPeriod(id); setLimit(20); }}>{id === 'ALL' ? c.all : c[id]}</Action>)}</View>}</>}
          {attendanceFilter ? <>{filteredDays.slice(0, limit).map(day => <Action key={day.date} selected={selected?.date === day.date} onPress={() => setPicked(day.date)}>{formatDay(day.date, locale, { day: 'numeric', month: 'short' })} · {c[day.attendance_display_status]}</Action>)}
            {!filteredDays.length && <Body>{c.noActivities}</Body>}{filteredDays.length > limit && <Action onPress={() => setLimit(n => n + 20)}>{c.more}</Action>}</>
            : <>{allUpcoming && upcoming.loading && <ActivityIndicator color={p.action} />}{allUpcoming && upcoming.error && <><Body>{c.error}</Body><Action onPress={() => upcoming.refetch()}>{c.retry}</Action></>}
              {visibleEvents.slice(0, limit).map((event, index) => <View key={`${event.id}:${event.start_date}`} style={ui.stack}>
                {(index === 0 || completedActivity(visibleEvents[index - 1], today) !== completedActivity(event, today)) && <Body>{completedActivity(event, today) ? c.COMPLETED : c.UPCOMING}</Body>}
                <ActivityButton event={event} onPress={() => setSelectedEvent(event)} />
              </View>)}
              {!visibleEvents.length && !upcoming.loading && <Body>{c.noActivities}</Body>}
              {visibleEvents.length > limit && <Action onPress={() => setLimit(n => n + 20)}>{c.more}</Action>}
              {allUpcoming && <View style={ui.wrap}>{page > 1 && <Action onPress={() => setPage(n => n - 1)}>‹ {page - 1}</Action>}{upcoming.data && page < upcoming.data.meta.total_pages && <Action onPress={() => setPage(n => n + 1)}>{c.more} ›</Action>}</View>}
            </>}
          {filter === 'ALL' && !allUpcoming && <><Action selected={showAttendanceDays} onPress={() => setShowAttendanceDays(value => !value)}>{c.days}</Action>
            {showAttendanceDays && <DayRows key={month} days={data.days.filter(d => !d.is_future && d.is_attendance_expected).slice().reverse()} />}</>}
        </Card>
        {year && year.start_date <= yearEnd && <ReportPanel key={`${studentId}:${month}:${year.id}`} data={data} studentId={studentId!} />}
        <Card><Heading>{c.year}</Heading><Body>{data.academic_year.code}</Body>
          {!showYear && <Action onPress={() => setShowYear(true)} disabled={year!.start_date > yearEnd}>{c.openYear}</Action>}
          {showYear && yearQuery.loading && <ActivityIndicator color={p.action} />}
          {showYear && yearQuery.error && <><Body>{c.error}</Body><Action onPress={() => yearQuery.refetch()}>{c.retry}</Action></>}
          {showYear && yearData && yearData.academic_year.id === year?.id && <><Summary metrics={yearData.summary} title={c.year} /><MonthBreakdown data={yearData} /></>}
        </Card>
        <Body>{c.refreshed}: {new Date(data.generated_at).toLocaleString(locale, { timeZone: data.timezone })}</Body>
      </>}
    </ScrollView>
    <Sheet visible={filterOpen} title={c.view} onClose={() => setFilterOpen(false)}>{filters.map(([id, label]) => <Action key={id} selected={filter === id} onPress={() => { setFilter(id); setFilterOpen(false); setLimit(20); setPage(1); }}>{label}</Action>)}</Sheet>
    <Sheet visible={monthOpen} title={c.selectMonth} onClose={() => setMonthOpen(false)}><AppDatePicker value={monthChoice} onChange={setMonthChoice} label={c.selectMonth} />
      <Action onPress={() => { setMonth(monthChoice.slice(0, 7)); setPicked(null); setMonthOpen(false); setShowYear(false); }}>{c.apply}</Action></Sheet>
    <Sheet visible={!!selectedEvent} title={c.details} onClose={() => setSelectedEvent(null)}>{selectedEvent && <>
      <Heading>{eventTitle}</Heading><Body>{formatDay(selectedEvent.start_date, locale)}{selectedEvent.end_date !== selectedEvent.start_date ? ` — ${formatDay(selectedEvent.end_date, locale)}` : ''}</Body>
      {!selectedEvent.is_all_day && selectedEvent.start_datetime && <Body>{new Date(selectedEvent.start_datetime).toLocaleTimeString(locale, { timeZone: data?.timezone || capabilities.timezone, hour: '2-digit', minute: '2-digit' })}{selectedEvent.end_datetime ? ` — ${new Date(selectedEvent.end_datetime).toLocaleTimeString(locale, { timeZone: data?.timezone || capabilities.timezone, hour: '2-digit', minute: '2-digit' })}` : ''}</Body>}
      {!!selectedEvent.location && <Body>{c.location}: {selectedEvent.location}</Body>}
      <Body>{isLocal(language) && regionalField(selectedEvent.description_te) ? regionalField(selectedEvent.description_te) : selectedEvent.description}</Body>
      {selectedEvent.attachments?.filter(a => a.url && /^https?:\/\//i.test(a.url)).map((a, i) => <Action key={i} onPress={() => { void Linking.openURL(a.url!).catch(() => undefined); }}>{a.name || c.attachments}</Action>)}
    </>}</Sheet>
  </ScreenLayout>;
}
const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', padding: 12, paddingBottom: 48, gap: 16 }, flex: { flex: 1, gap: 4 },
  title: { fontSize: 15, fontWeight: '600', lineHeight: 22 }, activity: { borderWidth: 1, borderRadius: 14, padding: 12, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10 },
  activityIcon: { fontSize: 22 }, detailStatus: { fontSize: 20, lineHeight: 29, fontWeight: '700' }, dayRow: { borderBottomWidth: 1, paddingVertical: 10, gap: 5 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  sheet: { borderRadius: 22, padding: 20, maxHeight: '85%', width: '100%', maxWidth: 560 },
});
