import { appLanguage, localEnglishName, isLocal, dateLanguage, regionalField } from '../../config/language';
import type { AttendanceCalendarData } from './types';
import { attendanceCopy } from './copy';
import { formatDay, rate } from './model';

export const escapeReportText = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const chunks = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
function paginateRows<T>(items: T[], cost: (item: T) => number, capacity: number) {
  const pages: T[][] = []; let page: T[] = []; let used = 0;
  for (const item of items) {
    const units = cost(item);
    if (page.length && (used + units > capacity || page.length >= 10)) { pages.push(page); page = []; used = 0; }
    page.push(item); used += units;
  }
  if (page.length) pages.push(page);
  return pages;
}
/** Pure renderer: the UI and exports consume the identical server snapshot, with no recalculation. */
export function attendanceReportPages(report: AttendanceCalendarData, language: string) {
  const c = attendanceCopy(language); const locale = dateLanguage(language); const esc = escapeReportText;
  const s = report.summary;
  const classes = [...new Set(report.days.map(d => [d.class_name, d.section_name].filter(Boolean).join(' / ')).filter(Boolean))].join(', ');
  const activityText = (day: AttendanceCalendarData['days'][number]) => [regionalField(day.holiday_name_te) && isLocal(language) ? regionalField(day.holiday_name_te) : day.holiday_name,
    ...day.events.map(e => isLocal(language) && regionalField(e.title_te) ? regionalField(e.title_te) : e.title)].filter(Boolean).join(' · ');
  const metrics = `<table><thead><tr>${[c.percentage, c.markedDays, c.present, c.absent, c.half_day, c.late, c.pendingDays, c.holidays].map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody><tr>${[rate(s.attendance_percentage), s.marked_days, s.present, s.absent, s.half_day, s.late, s.not_marked, s.holidays].map(x => `<td>${esc(x)}</td>`).join('')}</tr></tbody></table>`;
  const policyRanges: { start: string; end: string; weight: number }[] = [];
  for (const day of report.days) {
    const last = policyRanges.at(-1);
    if (last && last.weight === day.half_day_weight) last.end = day.date;
    else policyRanges.push({ start: day.date, end: day.date, weight: day.half_day_weight });
  }
  const policies = policyRanges.map(p => `${p.start} — ${p.end}: ${c.half_day} × ${p.weight}`).join('; ');
  const monthly = chunks(report.months, 6).map(rows => `<h2>${esc(c.months)}</h2><table><thead><tr>${[c.thisMonth, c.scheduled, c.markedDays, c.present, c.absent, c.half_day, c.late, c.pendingDays, c.holidays, c.percentage, c.status].map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(m => `<tr>${[formatDay(`${m.month}-01`, locale, { month: 'long', year: 'numeric' }), m.scheduled_working_days, m.marked_days, m.present, m.absent, m.half_day, m.late, m.not_marked, m.holidays, rate(m.attendance_percentage), c[m.report_status]].map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  const capacity = Math.max(8, 30 - Math.ceil(report.student.school_name.length / 50) - Math.ceil(report.student.student_name.length / 90) - Math.ceil(classes.length / 90));
  // Continue long activity descriptions in additional rows rather than dropping
  // source details from the exported snapshot.
  const detailRows = report.days.flatMap(day => {
    const text = [...activityText(day)];
    return text.length ? chunks(text, 200).map(part => ({ day, activities: part.join('') })) : [{ day, activities: '' }];
  });
  const rowPages = paginateRows(detailRows, ({ day: d, activities }) => Math.max(1, Math.ceil(activities.length / 25),
    Math.ceil(c[d.attendance_display_status].length / 20), Math.ceil(`${d.class_name || ''} ${d.section_name || ''}`.length / 25)) + 1, capacity);
  const daily = rowPages.map(rows => `<h2>${esc(c.days)}</h2><table><thead><tr>${[c.range, c.class, c.status, c.activities].map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(({ day: d, activities }) => {
    return `<tr>${[formatDay(d.date, locale, { day: 'numeric', month: 'short', year: 'numeric' }), [d.class_name, d.section_name].filter(Boolean).join(' / '), c[d.attendance_display_status], activities].map(x => `<td>${esc(x)}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table>`);
  const contents = [`<h2>${esc(c.summary)}</h2>${metrics}<p>${esc(c.scheduled)}: ${s.scheduled_working_days} · ${esc(c.elapsed)}: ${s.elapsed_working_days} · ${esc(c.remaining)}: ${s.remaining_working_days}</p><p>${esc(c[s.report_status])}: ${esc(s.report_status === 'FINALIZED' ? c.finalized : c.provisional)}</p><p>${esc(c.formula)}</p><p>${esc(c.policy)}: ${esc(report.calculation.formula)}<br>${esc(policies)}</p>`, ...monthly, ...daily];
  return contents.map((body, i) => `<section class="attendance-report-page" lang="${appLanguage(language)}"><header><h1>${esc(report.student.school_name)}</h1><h2>${esc(c.report)}</h2><p>${esc(c.student)}: ${esc(report.student.student_name)} · ${esc(c.admission)}: ${esc(report.student.admission_no)}</p><p>${esc(c.class)}: ${esc(classes)}</p><p>${esc(c.academicYear)}: ${esc(report.academic_year.code)} · ${esc(report.from_date)} — ${esc(report.to_date)}</p></header>${body}<footer>${esc(c.generated)}: ${esc(new Date(report.generated_at).toLocaleString(locale, { timeZone: report.timezone }))} (${esc(report.timezone)}) · ${esc(report.calculation.version)} · ${esc(c.page)} ${i + 1} ${esc(c.of)} ${contents.length}</footer></section>`);
}
export const reportStyles = `@page{size:A4 portrait;margin:0}*{box-sizing:border-box}.attendance-report-page{font-family:Arial,'Noto Sans ${localEnglishName}',sans-serif;width:794px;min-height:1123px;padding:44px 36px 52px;background:white;color:#1e293b;position:relative;break-after:page;font-size:12px;line-height:1.6}.attendance-report-page:last-child{break-after:auto}.attendance-report-page header{border-bottom:2px solid #4f46e5;margin-bottom:20px;padding-bottom:12px}.attendance-report-page h1{font-size:21px;margin:0;overflow-wrap:anywhere}.attendance-report-page h2{font-size:17px;margin:10px 0}.attendance-report-page p{margin:8px 0;overflow-wrap:anywhere}.attendance-report-page table{width:100%;border-collapse:collapse;table-layout:fixed}.attendance-report-page th,.attendance-report-page td{padding:7px 5px;border:1px solid #cbd5e1;overflow-wrap:anywhere;vertical-align:top;font-size:11px}.attendance-report-page th{background:#eef2ff;text-align:left}.attendance-report-page tr{break-inside:avoid}.attendance-report-page footer{position:absolute;bottom:20px;left:36px;right:36px;font-size:10px;border-top:1px solid #cbd5e1;padding-top:8px}`;
export const attendanceReportHtml = (report: AttendanceCalendarData, language: string) => `<!doctype html><html><head><meta charset="utf-8"><title>${escapeReportText(attendanceCopy(language).report)}</title><style>${reportStyles}</style></head><body>${attendanceReportPages(report, language).join('')}</body></html>`;
