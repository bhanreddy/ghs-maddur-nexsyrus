import { Link, type Href } from 'expo-router';
import { cardCopy, translate } from './copy';
import React, { memo, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import type { Reply } from './client';

const moduleLabels = {
  library: 'Library',
  accounts: 'Expenses',
  attendance: 'Attendance', fees: 'Fees', attendance_and_fees: 'Attendance and fees',
  dashboard: 'School overview', transport: 'Transport', admissions: 'Admissions',
  staff: 'Staff attendance', exams: 'Exams', administration: 'Approvals', documents: 'Event documents', students: 'Student record', timetable: 'Timetable', academics: 'Academic planner', notifications: 'Your notifications',
};

const operationsSourceRoutes: Record<string, string> = {
  'notices.status': '/admin/notices',
  'certificates.issued': '/admin/certificate-generator',
  'diary.coverage': '/admin/diary/viewer',
  'calendar.upcoming': '/admin/calendar',
  'exams.missing_marks': '/admin/exams',
  'academics.syllabus_coverage': '/admin/syllabus',
  'academics.assignment_completion': '/admin/curriculum-command-center',
  'students.intervention_status': '/admin/attendance-risk',
};

export const AnswerCard = memo(function AnswerCard({ reply, onSuggestion }: {
  reply: Reply;
  onSuggestion: (text: string) => void;
}) {
  const { theme } = useTheme();
  const [showSource, setShowSource] = useState(false);
  const [shareError, setShareError] = useState(false);
  const { colors, typography, spacing, shape } = theme;
  const label = { color: colors.textSecondary, fontSize: typography.fontSizeSM };
  const value = { color: colors.textStrong, fontSize: typography.fontSizeLG, fontWeight: '700' as const };
  const copy = cardCopy[reply.locale];
  const number = new Intl.NumberFormat(reply.locale, { maximumFractionDigits: 2 });
  const sourceLink = reply.status === 'answer' ? operationsSourceRoutes[reply.intent] : undefined;
  const chart = reply.status === 'answer' ? reply.visualization : null;
  const absentChart = chart?.metric === 'absent';
  const scale = absentChart ? Math.max(1, ...chart.values.map(point => point.value ?? 0)) : 100;
  const showWindow = (source: Extract<Reply, { status: 'answer' }>['source']) => (
    <Text style={label}>{source.date_range.from} – {source.date_range.to} · {number.format(source.record_count)} source records
      {' · '}{source.calculation.replace(/_/g, ' ')} v{source.calculation_version}
      {source.limitations?.length ? ` · ${source.limitations.join(' ')}` : ''}
      {source.tables?.length ? ` · ${source.tables.join(', ')}` : ''}
      {' · Retrieved '}{new Date(source.retrieved_at).toLocaleString(reply.locale)}</Text>
  );
  return (
    <View style={{
      backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth,
      borderRadius: shape.borderRadiusXL, padding: spacing.lg, gap: spacing.sm,
    }}>
      <Text accessibilityLiveRegion="polite" style={[value, { fontSize: typography.fontSizeMD }]}>{reply.text}</Text>
      {reply.status === 'clarification' ? (
        reply.suggestion ? <Pressable accessibilityRole="button" onPress={() => onSuggestion(reply.suggestion!)}
          style={styles.target}><Text style={label}>{reply.suggestion}</Text></Pressable> : null
      ) : (
        <>
          <Text style={label}>Reporting period: {reply.source.date_range.from} – {reply.source.date_range.to}</Text>
          <Text style={label}>Applied class filters: {reply.source.filters?.length
            ? reply.source.filters.map(filter => `Class ${filter.grade}${filter.section ? ` / ${filter.section}` : ''}`).join(', ') : 'None'}</Text>
          {'scope' in reply.answer && <Text style={label}>Record access: {reply.answer.scope}</Text>}
          {'incomplete' in reply.answer && reply.answer.incomplete && <Text accessibilityRole="alert" style={label}>Only part of the matching detail is shown. The totals cover all matching accessible records.</Text>}
          {reply.answer.format === 'operations_report' && <>
            {reply.answer.entries.map((row, index) => (
              <View key={`${row.label}-${row.date ?? ''}-${index}`} style={styles.line}>
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text style={label}>{row.label}{row.date ? ` · ${row.date}` : ''}</Text>
                  {row.detail && <Text style={label}>{row.detail}</Text>}
                </View>
                {row.value !== undefined && <Text style={value}>{number.format(row.value)}</Text>}
              </View>
            ))}
            {sourceLink && <Link href={sourceLink as Href} style={[label, styles.target]}>
              {translate('Open report screen', reply.locale)}
            </Link>}
          </>}
          {reply.answer.format === 'class_fee_defaulters' && <>
            <Text style={label}>School fees only, all installments including future due dates; transport and legacy arrears excluded. “Defaulters” here means students with a positive outstanding balance.</Text>
            {reply.answer.classes.map(row => <View key={row.class_name} style={styles.line}>
              <Text style={label}>{row.class_name} · {row.defaulters_count} students</Text><Text style={value}>INR {row.outstanding_amount}</Text>
            </View>)}
          </>}
          {reply.answer.format === 'admission_enquiries' && <>
            <Text style={label}>All academic years · {reply.answer.new_enquiries} new · {reply.answer.converted_enquiries} converted</Text>
            {reply.answer.stages.map(row => <Text key={row.stage} style={label}>{row.stage}: {row.count}</Text>)}
          </>}
          {reply.answer.format === 'staff_pending_leave' && reply.answer.leaves.map((row, index) =>
            <Text key={index} style={label}>{row.applicant_name} · {row.leave_type} · {row.start_date} – {row.end_date}{row.half_day ? ' · Half day' : ''}</Text>)}
          {reply.answer.format === 'pending_complaints' && <>
            <Text style={label}>Support tickets use the complaints register. No separate helpdesk is included.</Text>
            {reply.answer.complaints.map((row, index) => <Text key={index} style={label}>{row.ticket_no} · {row.title} · {row.priority} · {row.status}</Text>)}
          </>}
          {reply.answer.format === 'attention_items' && <>
            {reply.answer.pending_leaves.map((row, index) => <Text key={`leave-${index}`} style={label}>{row.applicant_name} · {row.start_date} – {row.end_date}</Text>)}
            {reply.answer.urgent_complaints.map((row, index) => <Text key={`ticket-${index}`} style={label}>{row.ticket_no} · {row.title} · {row.priority}</Text>)}
            {reply.answer.pending_approvals.map(row => <Text key={row.type} style={label}>{row.type}: {row.count}</Text>)}
          </>}
          {reply.intent === 'admissions.document_review' && <Text style={label}>All academic years. Counts applications with UPLOADED or UNDER_REVIEW documents; missing documents are excluded.</Text>}
          {(['attendance', 'fees', 'admissions', 'staff', 'administration'] as string[]).includes(reply.source.module) && !sourceLink && (
            <Link href={(reply.source.module === 'admissions' ? '/admin/admissions'
              : reply.intent === 'complaints.pending_summary' ? '/admin/complaints'
              : reply.intent === 'staff.pending_leave' ? '/admin/leaves'
              : reply.source.module === 'administration' ? '/admin/approvals'
              : reply.source.module === 'attendance' || reply.source.module === 'staff' ? '/admin/attendance'
              : '/admin/reports') as Href} style={[label, styles.target]}>Open report screen</Link>
          )}
          {reply.source.record_count > 0 && 'absent' in reply.answer && 'label' in reply.answer && (
            <View style={styles.line}>
              <Text style={label}>{reply.answer.label || 'School'}</Text>
              <Text style={value}>{number.format(reply.answer.absent)}</Text>
            </View>
          )}
          {reply.answer.format === 'daily_attendance' && (
            <View style={{ gap: spacing.xs }}>
              {!!reply.answer.scope_label && <Text style={label}>{reply.answer.scope_label}</Text>}
              {reply.answer.days.map(day => (
                <View key={day.date} style={styles.line}>
                  <Text style={label}>{day.date} · {number.format(day.records)} marks</Text>
                  <Text style={value}>{day.attendance_percentage === null ? 'No marks' : `${number.format(day.attendance_percentage)}%`}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'fee_payment_methods' && reply.answer.methods.map(method => (
            <View key={`${'ledger' in method ? method.ledger : ''}/${method.method}`} style={styles.line}>
              <Text style={label}>{'ledger' in method ? `${method.ledger} · ` : ''}{method.method.replace('_', ' ')} · {number.format(method.transaction_count)} entries</Text>
              <Text style={value}>INR {method.total_collected}</Text>
            </View>
          ))}
          {reply.answer.format === 'attendance_trend' && (
            <View style={{ gap: spacing.sm }}>
              {!!reply.answer.scope_label && <Text style={label}>{reply.answer.scope_label}</Text>}
              {reply.answer.periods.map(period => (
                <View key={period.from} style={{ gap: spacing.xs }}>
                  <View style={styles.line}>
                    <Text style={label}>{period.from} – {period.to}</Text>
                    <Text style={value}>{period.attendance_percentage === null ? 'No marks' : `${number.format(period.attendance_percentage)}%`}</Text>
                  </View>
                  {period.attendance_percentage !== null && (
                    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                      style={{ height: spacing.sm, borderRadius: shape.borderRadiusFull, backgroundColor: colors.borderLight }}>
                      <View style={{ width: `${period.attendance_percentage}%`, height: '100%',
                        backgroundColor: colors.primary, borderRadius: shape.borderRadiusFull }} />
                    </View>
                  )}
                  <Text style={label}>{number.format(period.records)} recorded marks</Text>
                </View>
              ))}
              {reply.answer.change_pp !== null && <Text style={label}>Change {number.format(reply.answer.change_pp)} percentage points</Text>}
            </View>
          )}
          {reply.answer.format === 'fee_trend' && (
            <View style={{ gap: spacing.sm }}>
              {[reply.answer.previous, reply.answer.current].map(period => (
                <View key={period.from} style={styles.line}>
                  <Text style={label}>{period.from} – {period.to}</Text>
                  <Text style={value}>INR {period.total_collected}</Text>
                </View>
              ))}
              <Text style={label}>Change INR {reply.answer.change}</Text>
            </View>
          )}
          {reply.answer.format === 'student_attendance' && (
            <View style={styles.line}>
              <Text style={label}>{reply.answer.student_name}</Text>
              <Text style={label}>{number.format(reply.answer.present)} present · {number.format(reply.answer.absent)} absent · {number.format(reply.answer.late)} late · {number.format(reply.answer.half_day)} half-days</Text>
            </View>
          )}
          {reply.answer.format === 'class_attendance' && reply.answer.classes.map((row, index) => (
            <View key={index} style={styles.line}>
              <Text style={label}>{row.class_name} · {number.format(row.absent)} absent · {number.format(row.records)} marks</Text>
              <Text style={value}>{row.attendance_percentage === null ? 'No marks' : `${number.format(row.attendance_percentage)}%`}</Text>
            </View>
          ))}
          {reply.answer.format === 'financial_summary' && (
            <View style={{ gap: spacing.sm }}>
              <Text style={value}>INR {reply.answer.total_collected}</Text>
              {reply.answer.comparison && <View style={styles.line}>
                <Text style={label}>{reply.answer.comparison.from} – {reply.answer.comparison.to}</Text>
                <Text style={value}>INR {reply.answer.comparison.total_collected}</Text>
              </View>}
              {reply.answer.ledgers.map(ledger => (
                <View key={ledger.ledger} style={styles.line}>
                  <Text style={label}>{ledger.ledger}</Text>
                  <Text style={label}>INR {ledger.total_collected}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'overdue_library_loans' && (
            <View style={{ gap: spacing.sm }}>
              <Text style={label}>{copy.librarySnapshot} · {reply.answer.as_of}</Text>
              <Text style={label}>{copy.libraryBorrowers} · {number.format(reply.answer.borrower_count)}</Text>
              {reply.answer.incomplete && <Text style={label}>{reply.answer.loans.length} / {reply.answer.loan_count}</Text>}
              {reply.answer.loans.map(loan => (
                <View key={loan.accession_no} style={{ gap: spacing.xs }}>
                  <Text style={value}>{loan.title} · {loan.accession_no}</Text>
                  <Text style={label}>{loan.borrower} · {loan.due_date} · {number.format(loan.overdue_days)} {copy.overdueDays}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'school_fee_dues' && (
            <View style={{ gap: spacing.sm }}>
              <Text style={label}>Balances as of {reply.answer.as_of}</Text>
              {reply.answer.minimum_due && reply.answer.minimum_due !== '0.00' && <Text style={label}>{copy.above} INR {reply.answer.minimum_due}</Text>}
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.students.length} of {reply.answer.student_count} students</Text>}
              {reply.answer.students.map((student, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{student.name}</Text>
                  <Text style={label}>INR {student.due}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'module_summary' && reply.answer.metrics.map(metric => (
            <View key={metric.key} style={styles.line}>
              <Text style={label}>{metric.label}</Text>
              <Text style={value}>{metric.value === null ? '–' : number.format(metric.value)}</Text>
            </View>
          ))}
          {reply.answer.format === 'document_matches' && reply.answer.documents.map(document => (
            <View key={document.id} style={{ gap: spacing.xs }}>
              <Text style={value}>{document.title}</Text>
              <Text style={label}>{document.event_title} · Version {document.version}
                {document.page ? ` · ${document.location_kind === 'page' ? 'Page' : 'Section'} ${document.page}` : ''}
              </Text>
              <Text style={label}>{document.excerpt ?? (document.indexed ? 'Title match' : 'Title match · text unavailable')}</Text>
            </View>
          ))}
          {reply.answer.format === 'student_profile' && (
            <View style={{ gap: spacing.xs }}>
              <Text style={label}>Admission number {reply.answer.student.admission_no}</Text>
              {reply.answer.student.admission_date && <Text style={label}>Admitted {reply.answer.student.admission_date}</Text>}
              {reply.answer.student.class_name && <Text style={label}>{reply.answer.student.class_name} · {reply.answer.student.section_name}</Text>}
            </View>
          )}
          {reply.answer.format === 'timetable' && (
            <View style={{ gap: spacing.xs }}>
              <Text style={value}>{reply.answer.label}</Text>
              {reply.answer.reason && <Text style={label}>{reply.answer.reason}</Text>}
              {reply.answer.incomplete && <Text style={label}>Showing the first {reply.answer.slots.length} periods</Text>}
              {reply.answer.slots.map(slot => (
                <View key={slot.period} style={styles.line}>
                  <Text style={label}>{slot.period}. {slot.subject}{slot.teacher ? ` · ${slot.teacher}` : ''}</Text>
                  <Text style={label}>{slot.starts_at.slice(0, 5)}–{slot.ends_at.slice(0, 5)}{slot.room ? ` · ${slot.room}` : ''}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'exam_performance' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.incomplete && <Text style={label}>Showing the first {reply.answer.subjects.length} subjects</Text>}
              {reply.answer.subjects.map((subject, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{subject.subject} · {subject.graded} graded</Text>
                  <Text style={label}>{subject.average_percentage === null ? 'No graded marks' : `${number.format(subject.average_percentage)}%`}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'enrollment_comparison' && (
            <View style={{ gap: spacing.sm }}>
              {[reply.answer.current, reply.answer.previous].map(period => (
                <View key={period.from} style={styles.line}>
                  <Text style={label}>{period.from} – {period.to}</Text><Text style={value}>{number.format(period.count)}</Text>
                </View>
              ))}
              {showSource && showWindow(reply.answer.current_source)}
              {showSource && showWindow(reply.answer.previous_source)}
            </View>
          )}
          {reply.answer.format === 'application_growth' && (
            <View style={{ gap: spacing.xs }}>
              {[reply.answer.previous, reply.answer.current].map(period => {
                const bar = chart?.metric === 'submitted_applications' ? chart.values.find(point => point.label === period.from) : undefined;
                const chartMax = chart?.metric === 'submitted_applications' ? Math.max(1, ...chart.values.map(point => point.value)) : 1;
                return (
                  <View key={period.from} style={{ gap: spacing.xs }}>
                    <View style={styles.line}>
                      <Text style={label}>{period.from} – {period.to}</Text>
                      <Text style={value}>{number.format(period.count)}</Text>
                    </View>
                    {bar && <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                      style={{ height: spacing.sm, borderRadius: shape.borderRadiusFull, backgroundColor: colors.borderLight }}>
                      <View style={{ width: `${bar.value / chartMax * 100}%`, height: '100%', borderRadius: shape.borderRadiusFull, backgroundColor: colors.primary }} />
                    </View>}
                  </View>
                );
              })}
              <Text style={label}>{reply.answer.growth_percentage === null
                ? 'Growth rate unavailable because the preceding period had zero applications'
                : `Growth ${number.format(reply.answer.growth_percentage)}%`}</Text>
            </View>
          )}
          {reply.answer.format === 'teacher_workload' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.scheduled_days !== undefined && <Text style={label}>{copy.schedule} · {reply.answer.scheduled_days} / {reply.answer.calendar_days}</Text>}
              {reply.answer.reason && <Text style={label}>{reply.answer.reason}</Text>}
              {reply.answer.incomplete && <Text style={label}>Showing the first {reply.answer.teachers.length} teachers</Text>}
              {reply.answer.teachers.map((teacher, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{teacher.teacher}</Text>
                  <Text style={label}>{number.format(teacher.periods)}</Text>
                </View>
              ))}
            </View>
          )}
          {'rows' in reply.answer && reply.answer.rows.map((row, index) => {
            const bar = chart?.values[index];
            const result = absentChart ? (row.records ? row.absent : null) : row.attendance_percentage;
            return (
              <View key={`${index}-${row.label}`} style={{ gap: spacing.xs }}>
                <View style={styles.line}>
                  <Text style={label}>{row.label || 'School'}</Text>
                  <Text style={value}>{result == null ? 'No marks' : `${number.format(result)}${absentChart ? '' : '%'}`}</Text>
                </View>
                {bar?.value != null && (
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                    style={{ height: spacing.sm, borderRadius: shape.borderRadiusFull, backgroundColor: colors.borderLight }}>
                    <View style={{ width: `${bar.value / scale * 100}%`, height: '100%', borderRadius: shape.borderRadiusFull, backgroundColor: colors.primary }} />
                  </View>
                )}
                {row.records > 0 && <Text style={label}>{number.format(row.absent)} absent · {number.format(row.records)} recorded</Text>}
              </View>
            );
          })}
          {reply.answer.format === 'table' && reply.answer.students.map((student, index) => (
            <View key={index} style={[styles.line, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingVertical: spacing.xs }]}>
              <Text style={[label, { color: colors.textPrimary, flex: 1 }]}>{student.name}</Text>
              <Text style={label}>{student.class_name} / {student.section_name}</Text>
            </View>
          ))}
          {reply.answer.format === 'unmarked_classes' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.classes.length} of {reply.answer.class_count} classes</Text>}
              {reply.answer.classes.map((cls, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{cls.class_name} · {cls.section_name} · {number.format(cls.enrolled_count)} enrolled</Text>
                  <Text style={value}>{cls.marked_count ? copy.partial : copy.unmarked}{cls.missing_count === undefined ? '' : ` · ${number.format(cls.missing_count)} ${copy.missing}`}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'staff_leave_list' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.staff.length} of {reply.answer.staff_count} leave entries</Text>}
              {reply.answer.staff.map((member, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{member.name}</Text>
                  <Text style={value}>{member.leave_type}{member.half_day ? ' (Half Day)' : ''}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'admission_stages' && (
            <View style={{ gap: spacing.xs }}>
              <Text style={label}>Total applications: {number.format(reply.answer.total_applications)} · All academic years</Text>
              {reply.answer.stages.reduce((sum, stage) => sum + stage.count, 0) < reply.answer.total_applications
                && <Text style={label}>Only the largest status groups are shown; the total includes all applications.</Text>}
              {reply.answer.stages.map((stage, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{stage.stage.replace(/_/g, ' ')}</Text>
                  <Text style={value}>{number.format(stage.count)}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'route_capacity' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.routes.length} of {reply.answer.route_count} routes</Text>}
              {reply.answer.routes.map((route, index) => (
                <View key={index} style={{ gap: spacing.xs, borderTopWidth: index > 0 ? StyleSheet.hairlineWidth : 0, borderColor: colors.border, paddingTop: index > 0 ? spacing.xs : 0 }}>
                  <View style={styles.line}>
                    <Text style={value}>{route.route_name}{route.bus_no ? ` (${route.bus_no})` : ''}</Text>
                    <Text style={[value, route.is_over_capacity ? { color: colors.danger } : {}]}>
                      {number.format(route.assigned_students)} assigned{route.capacity === null ? '' : ` / ${number.format(route.capacity)} seats`}
                    </Text>
                  </View>
                  {route.is_over_capacity === null && <Text style={label}>Assigned vehicle capacity unavailable</Text>}
                  {route.is_over_capacity && <Text style={[label, { color: colors.danger }]}>Over capacity</Text>}
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'approvals_breakdown' && (
            <View style={{ gap: spacing.xs }}>
              <Text style={label}>Pending approvals: {number.format(reply.answer.pending_count)}</Text>
              {reply.answer.types.map((item, index) => (
                <View key={index} style={styles.line}>
                  <Text style={label}>{item.type.replace(/_/g, ' ')}</Text>
                  <Text style={value}>{number.format(item.count)}</Text>
                  <Text style={label}>{item.under_one_day} under 24h · {item.one_to_six_days} 1–6 days · {item.seven_days_or_more} 7+ days
                    {!!item.unknown_age && ` · ${item.unknown_age} unknown age`}</Text>
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'parent_meeting_brief' && (
            <View style={{ gap: spacing.sm }}>
              <View style={{ gap: spacing.xs }}>
                <Text style={value}>{reply.answer.student.name} · {reply.answer.student.admission_no}</Text>
                {reply.answer.student.class_name && <Text style={label}>{reply.answer.student.class_name}{reply.answer.student.section_name ? ` · Section ${reply.answer.student.section_name}` : ''}</Text>}
              </View>
              <View style={{ gap: spacing.xs }}>
                <Text style={label}>{reply.answer.period_name} · {reply.source.date_range.from} – {reply.source.date_range.to}</Text>
                <Text style={[label, { fontWeight: '700' }]}>Recorded attendance</Text>
                <View style={styles.line}>
                  <Text style={label}>Rate ({number.format(reply.answer.attendance.records)} days)</Text>
                  <Text style={value}>{reply.answer.attendance.attendance_percentage === null ? 'No marks' : `${number.format(reply.answer.attendance.attendance_percentage)}%`}</Text>
                </View>
                <Text style={label}>{number.format(reply.answer.attendance.present)} present · {number.format(reply.answer.attendance.absent)} absent · {number.format(reply.answer.attendance.late)} late · {number.format(reply.answer.attendance.half_day)} half-day</Text>
              </View>
              <View style={{ gap: spacing.xs }}>
                <Text style={[label, { fontWeight: '700' }]}>Published results</Text>
                {reply.answer.exams ? (
                  <>
                    <Text style={label}>{reply.answer.exams.exam_papers_graded} graded papers · {reply.answer.exams.average_exam_percentage === null
                      ? 'No graded marks' : `${number.format(reply.answer.exams.average_exam_percentage)}% mean paper percentage`}</Text>
                    {reply.answer.exams.papers.map((paper, index) => (
                      <Text key={index} style={label}>{paper.exam} · {paper.subject} · {paper.marks_obtained}/{paper.max_marks} · Published {paper.published_on}</Text>
                    ))}
                    {reply.answer.exams.papers.length < reply.answer.exams.exam_papers_graded
                      && <Text style={label}>Showing {reply.answer.exams.papers.length} graded papers</Text>}
                    {showSource && showWindow(reply.answer.exams.source)}
                  </>
                ) : <Text style={label}>Requires results access</Text>}
              </View>
              <View style={{ gap: spacing.xs }}>
                <Text style={[label, { fontWeight: '700' }]}>Recorded interventions</Text>
                {!reply.answer.interventions.record_count && <Text style={label}>No interventions started in this period.</Text>}
                {reply.answer.interventions.interventions.map((entry, index) => (
                  <Text key={index} style={label}>{entry.start_date} · {entry.action_type.replace(/_/g, ' ')} · {entry.status.replace(/_/g, ' ')}</Text>
                ))}
                {reply.answer.interventions.interventions.length < reply.answer.interventions.record_count
                  && <Text style={label}>Showing {reply.answer.interventions.interventions.length} of {reply.answer.interventions.record_count} interventions</Text>}
                {showSource && showWindow(reply.answer.interventions.source)}
              </View>
              {showSource && showWindow(reply.answer.attendance.source)}
            </View>
          )}
          {reply.answer.format === 'uncovered_periods' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.reason && <Text style={label}>{reply.answer.reason}</Text>}
              <Text style={label}>{reply.answer.scheduled_count ? `${reply.answer.scheduled_count} scheduled teaching periods checked` : 'No eligible timetable slots found'}</Text>
              {!!reply.answer.uncertain_count && <Text style={label}>{reply.answer.uncertain_count} periods with an unknown half-day leave session</Text>}
              {reply.answer.slots.map((slot, index) => (
                <Text key={index} style={label}>{slot.period}. {slot.class_name} / {slot.section_name} · {slot.subject} · {slot.starts_at.slice(0, 5)}–{slot.ends_at.slice(0, 5)}
                  {slot.coverage === 'half_day_unknown' ? ' · Half-day session unknown' : ' · Cover needed'}</Text>
              ))}
              {reply.answer.incomplete && <Text style={label}>Showing the first {reply.answer.slots.length} affected periods</Text>}
            </View>
          )}
          {reply.answer.format === 'plans_behind' && (
            <View style={{ gap: spacing.sm }}>
              <Text style={label}>{reply.answer.scope_label || 'School'} · {reply.answer.tracked_count} of {reply.answer.plan_count} approved or active plans have progress records</Text>
              {reply.answer.plans.map((plan, index) => (
                <View key={index} style={{ gap: spacing.xs }}>
                  <Text style={value}>{plan.subject} · {plan.class_name} / {plan.section_name}</Text>
                  <Text style={label}>{number.format(plan.actual_progress)}% actual · {number.format(plan.expected_progress)}% expected · {number.format(plan.gap_pp)} percentage points behind</Text>
                  <Text style={label}>Projected delay {number.format(plan.projected_delay_days)} days · Calculated {new Date(plan.calculated_at).toLocaleString(reply.locale)}</Text>
                </View>
              ))}
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.plans.length} of {reply.answer.behind_count} plans behind schedule</Text>}
            </View>
          )}
          {reply.answer.format === 'approved_expenses' && (
            <View style={{ gap: spacing.xs }}>
              {reply.answer.record_count === 0 && <Text style={label}>No approved or paid expenses recorded for these dates.</Text>}
              {reply.answer.categories.map(category => (
                <View key={category.category} style={styles.line}>
                  <Text style={label}>{category.category} · {category.approved_count} approved · {category.paid_count} paid</Text>
                  <Text style={value}>INR {category.amount}</Text>
                </View>
              ))}
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.categories.length} of {reply.answer.category_count} categories</Text>}
            </View>
          )}
          {reply.answer.format === 'management_report' && (
            <View style={{ gap: spacing.sm }}>
              {[reply.answer.current, reply.answer.previous].flatMap(period => period ? [period] : []).map(period => (
                <View key={period.attendance.source.date_range.from} style={{ gap: spacing.xs }}>
                  <Text style={value}>{period.attendance.source.date_range.from} – {period.attendance.source.date_range.to}</Text>
                  <Text style={label}>{period.attendance.attendance_percentage === null ? 'No student attendance marks'
                    : `${number.format(period.attendance.attendance_percentage)}% recorded attendance · ${number.format(period.attendance.records)} marks`}</Text>
                  <Text style={label}>Net posted fees INR {period.fees.total_collected} · {number.format(period.fees.transaction_count)} entries</Text>
                  {period.fees.ledgers.map(ledger => <Text key={ledger.ledger} style={label}>{ledger.ledger} · INR {ledger.total_collected}</Text>)}
                  <Text style={label}>{number.format(period.admissions.submitted)} submitted admission applications</Text>
                  {showSource && [period.attendance.source, period.fees.source, period.admissions.source].map(source => (
                    <React.Fragment key={source.module}>{showWindow(source)}</React.Fragment>
                  ))}
                </View>
              ))}
              <Text style={value}>Academic progress snapshot · {reply.answer.academics.source.date_range.to}</Text>
              {reply.answer.academics.metrics.map(metric => <Text key={metric.key} style={label}>{metric.label} · {metric.value ?? 'Unavailable'}</Text>)}
              {showSource && showWindow(reply.answer.academics.source)}
              {Platform.OS !== 'web' && (
                <Pressable accessibilityRole="button" style={styles.target} onPress={() => {
                  if (reply.answer.format !== 'management_report') return;
                  setShareError(false);
                  const describeSource = (source: typeof reply.source) => `${source.calculation} v${source.calculation_version}, ${source.record_count} records, retrieved ${source.retrieved_at}`;
                  const { current, previous, academics } = reply.answer;
                  const periods = [current, ...(previous ? [previous] : [])].flatMap(period => [
                    `${period.attendance.source.date_range.from} – ${period.attendance.source.date_range.to}`,
                    `Recorded attendance ${period.attendance.attendance_percentage === null ? 'unavailable' : `${period.attendance.attendance_percentage}%`} (${describeSource(period.attendance.source)})`,
                    `Net posted fees INR ${period.fees.total_collected} (${describeSource(period.fees.source)})`,
                    ...period.fees.ledgers.map(ledger => `${ledger.ledger} INR ${ledger.total_collected}`),
                    `Submitted admission applications ${period.admissions.submitted} (${describeSource(period.admissions.source)})`,
                  ]);
                  const message = [reply.text, ...periods, `Academic progress snapshot ${academics.source.date_range.to} (${describeSource(academics.source)})`,
                    ...academics.metrics.map(metric => `${metric.label} · ${metric.value ?? 'Unavailable'}`)].join('\n');
                  void Share.share({ title: reply.text, message }).catch(() => setShareError(true));
                }}><Text style={label}>Share management report</Text></Pressable>
              )}
              {shareError && <Text accessibilityRole="alert" style={label}>Could not open sharing.</Text>}
            </View>
          )}
          {reply.answer.format === 'exam_cohort_comparison' && (
            <View style={{ gap: spacing.sm }}>
              <Text style={value}>{reply.answer.subject} · {reply.answer.exam}</Text>
              <Text style={label}>Results published {reply.answer.publication_date}</Text>
              {reply.answer.cohorts.map(cohort => (
                <View key={cohort.label} style={{ gap: spacing.xs }}>
                  <View style={styles.line}>
                    <Text style={value}>{cohort.label}</Text>
                    <Text style={value}>{cohort.average_percentage === null ? 'No graded marks' : `${number.format(cohort.average_percentage)}% average`}</Text>
                  </View>
                  {cohort.average_marks !== null && <Text style={label}>{number.format(cohort.average_marks)} / {number.format(cohort.maximum_marks)} mean marks
                    {cohort.pass_percentage !== null && ` · ${number.format(cohort.pass_percentage)}% of graded marks passed`}</Text>}
                  <Text style={label}>{cohort.graded} graded · {cohort.absent} recorded absent
                    {' · '}{cohort.missing === null ? 'Missing count unavailable' : `${cohort.missing} missing of ${cohort.expected} expected`}</Text>
                  {cohort.paper_date && <Text style={label}>Paper date {cohort.paper_date}</Text>}
                </View>
              ))}
            </View>
          )}
          {reply.answer.format === 'repeated_absences' && (
            <View style={{ gap: spacing.xs }}>
              <Text style={label}>{reply.answer.scope_label || 'School'} · {reply.answer.minimum}+ recorded absent working days</Text>
              <Text style={label}>{reply.answer.days_with_marks} of {reply.answer.working_days} working days have attendance marks for this group</Text>
              {reply.answer.students.map((student, index) => (
                <View key={index} style={{ gap: spacing.xs }}>
                  <Text style={label}>{student.name} · {student.absent_days} absent days</Text>
                  <Text style={label}>{student.dates.join(', ')}</Text>
                </View>
              ))}
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.students.length} of {reply.answer.student_count} students</Text>}
            </View>
          )}
          {reply.answer.format === 'scheduled_exams' && (
            <View style={{ gap: spacing.xs }}>
              {!reply.answer.paper_count && <Text style={label}>No published exam timetable papers found.</Text>}
              {reply.answer.papers.map((paper, index) => (
                <Text key={index} style={label}>{paper.date} {paper.starts_at?.slice(0, 5) ?? 'Time unavailable'}
                  {' · '}{paper.exam} · {paper.subject} · {paper.class_name}{paper.section_name ? ` / ${paper.section_name}` : ''}</Text>
              ))}
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.papers.length} of {reply.answer.paper_count} papers</Text>}
            </View>
          )}
          {reply.answer.format === 'morning_trip_exceptions' && (
            <View style={{ gap: spacing.xs }}>
              <Text style={label}>{number.format(reply.answer.recorded_route_count)} of {number.format(reply.answer.route_count)} active morning routes have a trip record</Text>
              {reply.answer.routes.map((route, index) => (
                <Text key={index} style={label}>{route.route_name} · {route.status === 'unrecorded' ? 'No trip record' : route.status}
                  {route.last_updated_at ? ` · Updated ${new Date(route.last_updated_at).toLocaleString(reply.locale)}` : ''}</Text>
              ))}
              {reply.answer.incomplete && <Text style={label}>Showing {reply.answer.routes.length} of {reply.answer.exception_count} routes requiring review</Text>}
            </View>
          )}
          {reply.answer.format === 'morning_briefing' && (
            <View style={{ gap: spacing.sm }}>
              {[
                { title: 'Student attendance', section: reply.answer.student_attendance,
                  detail: reply.answer.student_attendance && (reply.answer.student_attendance.records
                    ? `${number.format(reply.answer.student_attendance.present)} present · ${number.format(reply.answer.student_attendance.absent)} absent · ${number.format(reply.answer.student_attendance.late)} late · ${number.format(reply.answer.student_attendance.half_day)} half-day`
                    : 'No student marks recorded') },
                { title: 'Staff attendance', section: reply.answer.staff_attendance,
                  detail: reply.answer.staff_attendance && (reply.answer.staff_attendance.source.record_count
                    ? reply.answer.staff_attendance.metrics.map(metric => `${metric.label} ${metric.value}`).join(' · ') : 'No staff marks recorded') },
                { title: 'Unmarked class registers', section: reply.answer.registers,
                  detail: reply.answer.registers && (reply.answer.registers.registers_expected
                    ? `${reply.answer.registers.class_count} unmarked` : 'Attendance registers are not expected on this date') },
                { title: 'Published exam schedule', section: reply.answer.exams,
                  detail: reply.answer.exams && `${reply.answer.exams.paper_count} published timetable papers` },
                { title: 'Morning bus departures', section: reply.answer.transport,
                  detail: reply.answer.transport && `${reply.answer.transport.exception_count} routes requiring review · ${reply.answer.transport.recorded_route_count} of ${reply.answer.transport.route_count} routes with a trip record` },
                { title: 'Pending approvals', section: reply.answer.approvals,
                  detail: reply.answer.approvals && `${reply.answer.approvals.pending_count} requests you can review`,
                  unavailable: reply.answer.historical_approvals_unavailable ? 'Historical queue unavailable' : undefined },
              ].map(({ title, detail, section, unavailable }) => (
                <View key={title} style={{ gap: spacing.xs }}>
                  <Text style={[label, { fontWeight: '700' }]}>{title}</Text>
                  <Text style={label}>{detail ?? unavailable ?? 'Requires module access'}</Text>
                  {showSource && section && showWindow(section.source)}
                </View>
              ))}
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSource }} style={styles.target}
            onPress={() => setShowSource(current => !current)}>
            <Text style={label}>{showSource ? copy.hideSource : copy.viewSource} · {moduleLabels[reply.source.module]}</Text>
          </Pressable>
          {showSource && (
            <View style={{ gap: spacing.xs }}>
              <Text style={label}>{reply.source.date_range.from} – {reply.source.date_range.to}</Text>
              <Text style={label}>{number.format(reply.source.record_count)} {reply.answer.format === 'enrollment_comparison' ? 'converted students' : reply.answer.format === 'overdue_library_loans' ? copy.libraryLoans : reply.answer.format === 'school_fee_dues' || reply.answer.format === 'attendance_warnings' ? 'students' : reply.answer.format === 'module_summary' ? 'source records' : reply.answer.format === 'document_matches' ? 'documents shown' : reply.answer.format === 'application_growth' ? 'submitted applications' : reply.answer.format === 'exam_performance' ? 'graded marks' : reply.answer.format === 'teacher_workload' ? 'assigned periods' : reply.answer.format === 'timetable' ? 'periods shown' : reply.answer.format === 'student_profile' ? 'student record' : reply.answer.format === 'unmarked_classes' ? 'registers needing review' : reply.answer.format === 'staff_leave_list' ? 'staff on leave' : reply.answer.format === 'admission_stages' ? 'applications' : reply.answer.format === 'route_capacity' ? 'transport routes' : reply.answer.format === 'approvals_breakdown' ? 'pending approvals' : reply.answer.format === 'parent_meeting_brief' ? 'brief sections' : reply.answer.format === 'morning_briefing' ? 'briefing sections'
                : reply.answer.format === 'management_report' ? 'reported sections'
                : reply.answer.format === 'plans_behind' ? 'plans with progress records'
                : reply.answer.format === 'uncovered_periods' ? 'affected periods'
                : reply.answer.format === 'approved_expenses' ? 'expense records'
                : reply.answer.format === 'exam_cohort_comparison' ? 'graded or recorded absent marks'
                : reply.answer.format === 'scheduled_exams' ? 'scheduled papers'
                : reply.answer.format === 'morning_trip_exceptions' ? 'routes with trip records' : reply.source.module === 'fees' ? 'ledger entries' : 'recorded marks'}</Text>
              <Text style={label}>{copy.retrieved} {new Date(reply.source.retrieved_at).toLocaleString(reply.locale)}</Text>
              {reply.source.limitations?.map(limitation => <Text key={limitation} style={label}>{limitation}</Text>)}
              {!!reply.source.tables?.length && <Text style={label}>{reply.source.tables.join(', ')}</Text>}
              <Text style={label}>{reply.answer.format === 'attendance_warnings'
                ? `School rule. Warning below ${reply.answer.rule.warning_threshold}%, critical below ${reply.answer.rule.critical_threshold}%, minimum ${reply.answer.rule.min_total_days} marks`
                : reply.answer.format === 'school_fee_dues'
                ? 'Open school fee installments past their due date, after discounts and payments'
                : reply.source.calculation === 'posted_fee_collections'
                ? 'Posted tuition, transport and arrears entries under the existing collection rules'
                : reply.answer.format === 'document_matches' ? 'Authorized event document titles and indexed text'
                : reply.answer.format === 'student_profile' ? 'Student registry and current enrollment'
                : reply.answer.format === 'timetable' || reply.answer.format === 'teacher_workload' ? 'Timetable slots, school calendar and active substitutions'
                : reply.answer.format === 'application_growth' ? 'Submitted applications during two complete calendar periods'
                : reply.answer.format === 'exam_performance' ? 'Published subject averages based on graded entries'
                : ['enrollment_comparison', 'overdue_library_loans', 'scheduled_exams', 'morning_trip_exceptions', 'morning_briefing', 'uncovered_periods', 'plans_behind', 'approved_expenses', 'route_capacity', 'management_report', 'parent_meeting_brief', 'exam_cohort_comparison', 'repeated_absences', 'approvals_breakdown'].includes(reply.answer.format)
                  ? `${reply.source.calculation.replace(/_/g, ' ')} v${reply.source.calculation_version}`
                : reply.answer.format === 'module_summary' ? 'Counts from school records'
                : reply.source.calculation === 'recorded_attendance'
                  ? 'Present + half of half-day marks, divided by all recorded marks' : 'Daily marks with absent status'}</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8 },
  target: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
