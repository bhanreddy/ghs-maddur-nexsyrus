import { useSettingsPageStyles, SettingsPageHeading } from '../../components/SettingsPage';
import { SettingsAction, SettingsToggle } from '../../components/SettingsSection';
import { SettingsDesign as D } from '../../theme/themes';
import { useTheme } from '../../hooks/useTheme';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import AdminHeader from '../../components/AdminHeader';
import ScreenLayout from '../../components/ScreenLayout';
import AppDatePicker from '../../components/AppDatePicker';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/apiClient';
import { ClassService, type AcademicYear } from '../../services/classService';
import { StudentService } from '../../services/studentService';
import type { Student } from '../../types/models';
import type { AttendanceCalendarData, AttendancePolicy, CalendarCapabilities } from './types';
import { Body, Heading, Summary, ui, useAttendanceUI } from './ui';

function Card({ children }: { children: React.ReactNode }) {
  const styles = useSettingsPageStyles();
  return <View style={styles.formCard}>{children}</View>;
}
function Action({ children, onPress, disabled, selected, label }: { children: React.ReactNode; onPress: () => void; disabled?: boolean; selected?: boolean; label?: string }) {
  const { isDark } = useTheme();
  const styles = useSettingsPageStyles();
  return <SettingsAction onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ selected, disabled }}
    style={[styles.primaryButton, !selected && { backgroundColor: isDark ? D.surfaces.cardElevatedDark : D.brand.primaryLight, borderWidth: 1, borderColor: isDark ? D.surfaces.borderDark : D.brand.primaryBorder }]}>
    <Text style={[styles.primaryButtonText, !selected && { color: isDark ? D.brand.onDark : D.brand.primary }]}>{children}</Text>
  </SettingsAction>;
}

interface PolicyResponse extends CalendarCapabilities { policies: AttendancePolicy[]; defaults: AttendancePolicy }
export default function AttendanceCalendarAdmin() {
  const { user } = useAuth();
  return <AttendanceCalendarAdminInner key={`${user?.schoolId}:${user?.userId}`} />;
}
function AttendanceCalendarAdminInner() {
  const presentation = useSettingsPageStyles();
  const { p, c, language } = useAttendanceUI(); const { user } = useAuth();
  const te = language.startsWith('te'); const text = (en: string, telugu: string) => te ? telugu : en;
  const [loaded, setLoaded] = useState<PolicyResponse | null>(null); const [policy, setPolicy] = useState<AttendancePolicy | null>(null);
  const [enabled, setEnabled] = useState(false); const [reason, setReason] = useState(''); const [message, setMessage] = useState('');
  const [halfWeight, setHalfWeight] = useState('0.5');
  const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true); const [years, setYears] = useState<AcademicYear[]>([]);
  const [yearId, setYearId] = useState(''); const [search, setSearch] = useState(''); const [students, setStudents] = useState<Student[]>([]);
  const [student, setStudent] = useState<Student | null>(null); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [report, setReport] = useState<AttendanceCalendarData | null>(null); const [finalizeReason, setFinalizeReason] = useState('');
  const live = useRef(true); const searchGeneration = useRef(0); const operation = useRef(false);
  const allowed = user?.permissions?.includes('academics.manage') || user?.roles?.some(r => ['admin', 'principal'].includes(r)) || ['admin', 'principal'].includes(user?.role?.code || '');
  const load = async () => {
    setLoading(true); setMessage('');
    try {
      const [response, academicYears] = await Promise.all([api.get<PolicyResponse>('/calendar/attendance-policy', undefined, { silent: true }), ClassService.getAcademicYears()]);
      if (!live.current) return;
      setLoaded(response); setEnabled(response.enabled); setYears(academicYears);
      const current = response.policies.find(item => item.effective_from <= response.school_today) || response.defaults;
      setPolicy({ ...current, effective_from: response.school_today });
      setHalfWeight(String(current.half_day_weight));
      const year = academicYears.find(y => y.start_date.slice(0, 10) <= response.school_today && y.end_date.slice(0, 10) >= response.school_today) || academicYears[0];
      if (year) { setYearId(year.id); setFrom(year.start_date.slice(0, 10)); setTo([year.end_date.slice(0, 10), response.school_today].sort()[0]); }
    } catch (e) { if (live.current) setMessage(e instanceof Error ? e.message : c.error); }
    finally { if (live.current) setLoading(false); }
  };
  useEffect(() => { live.current = true; if (allowed) void load(); else setLoading(false); return () => { live.current = false; searchGeneration.current++; }; }, [allowed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ticket = ++searchGeneration.current; setStudents([]);
    if (search.trim().length < 2 || !allowed) return;
    const timer = setTimeout(() => {
      void StudentService.getAll({ search: search.trim(), limit: 10 }).then(result => {
        if (live.current && ticket === searchGeneration.current) setStudents(result.data || []);
      }).catch(() => { if (live.current && ticket === searchGeneration.current) setMessage(c.error); });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, allowed, c.error]);
  const fieldStyle = presentation.field;
  const field = (label: string, value: string, change: (v: string) => void, numeric = false) => <View style={ui.stack}><Body>{label}</Body><TextInput accessibilityLabel={label} value={value} onChangeText={change} keyboardType={numeric ? 'decimal-pad' : 'default'} style={fieldStyle} /></View>;
  const toggle = (label: string, value: boolean, change: (v: boolean) => void) => <View style={ui.between}><View style={{ flex: 1 }}><Body>{label}</Body></View><SettingsToggle trackColor={{ false: p.border, true: D.brand.primary }} accessibilityLabel={label} value={value} onValueChange={change} /></View>;
  const run = async (action: () => Promise<void>) => {
    if (operation.current) return; operation.current = true; setBusy(true); setMessage('');
    try { await action(); } catch (e) { if (live.current) setMessage(e instanceof Error ? e.message : c.error); }
    finally { operation.current = false; if (live.current) setBusy(false); }
  };
  if (!allowed) return <ScreenLayout><AdminHeader title={c.title} showBackButton /><Body>{text('Attendance management permission is required.', 'హాజరు నిర్వహణ అనుమతి అవసరం.')}</Body></ScreenLayout>;
  const year = years.find(y => y.id === yearId);
  return <ScreenLayout style={presentation.container}><AdminHeader title={text('Attendance policies & reports', 'హాజరు విధానాలు & నివేదికలు')} showBackButton />
    <ScrollView contentContainerStyle={[presentation.scroll, { maxWidth: 960 }]}>
      <SettingsPageHeading title={text('Attendance policies & reports', 'హాజరు విధానాలు & నివేదికలు')} />
      {loading && <ActivityIndicator color={p.action} />}{!!message && <Card><Body live>{message}</Body>{!loaded && <Action onPress={load}>{c.retry}</Action>}</Card>}
      {policy && <Card><Heading>{text('School attendance policy', 'పాఠశాల హాజరు విధానం')}</Heading>
        {toggle(text('Enable enhanced parent calendar for this school', 'ఈ పాఠశాలలో మెరుగైన క్యాలెండర్‌ను ప్రారంభించండి'), enabled, setEnabled)}
        <Body>{text('Enable only after the school validates its holidays, exams, working days and attendance policy.', 'సెలవులు, పరీక్షలు, పనిదినాలు, హాజరు విధానాన్ని తనిఖీ చేసిన తర్వాత ప్రారంభించండి.')}</Body>
        <AppDatePicker label={text('Policy effective from', 'విధానం ప్రారంభ తేదీ')} value={policy.effective_from} onChange={effective_from => setPolicy({ ...policy, effective_from })} />
        <Body>{text('Working weekdays', 'పని చేసే వారాలు')}</Body><View style={ui.wrap}>{Array.from({ length: 7 }, (_, d) => <Action key={d} selected={policy.working_weekdays.includes(d)} onPress={() => setPolicy({ ...policy, working_weekdays: policy.working_weekdays.includes(d) ? policy.working_weekdays.filter(x => x !== d) : [...policy.working_weekdays, d].sort() })}>
          {new Date(Date.UTC(2026, 10, 1 + d)).toLocaleDateString(te ? 'te-IN' : 'en-IN', { weekday: 'short', timeZone: 'UTC' })}</Action>)}</View>
        {field(text('Half-day weight (0–1)', 'అర్ధ దినం బరువు (0–1)'), halfWeight, setHalfWeight, true)}
        {field(text('Submission cutoff (HH:mm, optional)', 'నమోదు గడువు (HH:mm, ఐచ్ఛికం)'), policy.submission_cutoff || '', value => setPolicy({ ...policy, submission_cutoff: value || null }))}
        {toggle(text('Show teacher names to parents', 'తల్లిదండ్రులకు ఉపాధ్యాయుల పేర్లు చూపండి'), policy.show_teacher_name, value => setPolicy({ ...policy, show_teacher_name: value }))}
        {toggle(text('Exam schedule alerts', 'పరీక్ష షెడ్యూల్ సమాచారం'), policy.notify_exams, value => setPolicy({ ...policy, notify_exams: value }))}
        {toggle(text('Holiday and closure alerts', 'సెలవులు, మూసివేత సమాచారం'), policy.notify_holidays, value => setPolicy({ ...policy, notify_holidays: value }))}
        {field(text('Quiet hours start (HH:mm, optional)', 'నిశ్శబ్ద సమయ ప్రారంభం (HH:mm)'), policy.quiet_start || '', value => setPolicy({ ...policy, quiet_start: value || null }))}
        {field(text('Quiet hours end (HH:mm, optional)', 'నిశ్శబ్ద సమయ ముగింపు (HH:mm)'), policy.quiet_end || '', value => setPolicy({ ...policy, quiet_end: value || null }))}
        {field(text('Reason for policy change', 'విధాన మార్పుకు కారణం'), reason, setReason)}
        <Action disabled={busy || !reason.trim() || !halfWeight.trim() || !Number.isFinite(Number(halfWeight)) || Number(halfWeight) < 0 || Number(halfWeight) > 1} onPress={() => run(async () => {
          const response = await api.put<PolicyResponse>('/calendar/attendance-policy', { ...policy, half_day_weight: Number(halfWeight), enabled, reason }, { silent: true });
          if (live.current) { setLoaded(response); setReason(''); setMessage(text('Policy saved. Effective dates preserve historical calculations.', 'విధానం సేవ్ అయింది. పాత తేదీల లెక్కలు వర్తించే విధానం ప్రకారమే ఉంటాయి.')); }
        })}>{text('Save school policy', 'పాఠశాల విధానాన్ని సేవ్ చేయండి')}</Action>
        {loaded?.policies.map(item => <Action key={item.id} onPress={() => { setPolicy({ ...item }); setHalfWeight(String(item.half_day_weight)); }}>{item.effective_from} · {item.working_weekdays.length} {text('working weekdays', 'పని వారాలు')} · {item.half_day_weight}</Action>)}
      </Card>}
      {loaded?.enabled && <Card><Heading>{text('Review & finalize attendance', 'హాజరు సమీక్ష & ఖరారు')}</Heading>
        {field(text('Find student by name or admission number', 'పేరు లేదా ప్రవేశ సంఖ్యతో విద్యార్థిని వెతకండి'), search, v => { setSearch(v); setStudent(null); setReport(null); })}
        {students.map(s => <Action key={s.id} selected={student?.id === s.id} onPress={() => { setStudent(s); setStudents([]); setReport(null); }}>{s.display_name || s.first_name || s.admission_no} · {s.admission_no}</Action>)}
        {student && <Body>{student.display_name || student.first_name} · {student.admission_no}</Body>}
        <View style={ui.wrap}>{years.map(y => <Action key={y.id} selected={yearId === y.id} onPress={() => { setYearId(y.id); setFrom(y.start_date.slice(0, 10)); setTo([y.end_date.slice(0, 10), loaded.school_today].sort()[0]); setReport(null); }}>{y.code}</Action>)}</View>
        <AppDatePicker label={c.from} value={from} onChange={v => { setFrom(v); setReport(null); }} minimumDate={year?.start_date} maximumDate={loaded.school_today} />
        <AppDatePicker label={c.to} value={to} onChange={v => { setTo(v); setReport(null); }} minimumDate={year?.start_date} maximumDate={loaded.school_today} />
        <Action disabled={busy || !student} onPress={() => run(async () => {
          const response = await api.get<AttendanceCalendarData>(`/students/${student!.id}/attendance/report`, { academic_year_id: yearId, from_date: from, to_date: to }, { silent: true });
          if (live.current) setReport(response);
        })}>{text('Review selected period', 'ఎంచుకున్న కాలాన్ని సమీక్షించండి')}</Action>
        {report && <><Summary metrics={report.summary} title={c.report} />
          {report.days.filter(d => d.attendance_display_status === 'NOT_MARKED' || d.conflict || d.has_record_conflict).map(d => <Body key={d.date}>{d.date} · {d.attendance_display_status === 'NOT_MARKED' ? d.submission_overdue ? text('Submission overdue', 'నమోదు గడువు ముగిసింది') : c.pendingDays : c.conflict}</Body>)}
          {!!report.summary.conflicts && <Link href="/admin/calendar" style={{ color: p.action }}>{text('Resolve holiday / working-day configuration', 'సెలవు / పనిదినాల అమరికను పరిష్కరించండి')}</Link>}
          {field(text('Reason for finalization', 'ఖరారు చేయడానికి కారణం'), finalizeReason, setFinalizeReason)}
          <Action disabled={busy || !finalizeReason.trim() || !!report.summary.not_marked || !!report.summary.conflicts || !report.summary.marked_days || report.to_date >= report.school_today} onPress={() => run(async () => {
            await api.post(`/students/${student!.id}/attendance/finalize`, { academic_year_id: report.academic_year.id, from_date: report.from_date, to_date: report.to_date, snapshot_hash: report.snapshot_hash, reason: finalizeReason }, { silent: true });
            const response = await api.get<AttendanceCalendarData>(`/students/${student!.id}/attendance/report`, { academic_year_id: yearId, from_date: from, to_date: to }, { silent: true });
            if (live.current) { setReport(response); setFinalizeReason(''); setMessage(c.finalized); }
          })}>{text('Finalize reviewed period', 'సమీక్షించిన కాలాన్ని ఖరారు చేయండి')}</Action>
        </>}
      </Card>}
    </ScrollView>
  </ScreenLayout>;
}
