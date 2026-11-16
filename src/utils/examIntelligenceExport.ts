import { Platform } from 'react-native';
import { SCHOOL_NAME } from '../constants/school';
import { SchoolService } from '../services/schoolService';
import type { Report, StudentProfile, SupportAction } from '../services/examIntelligenceService';
const html = (v: unknown) => String(v ?? '—').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export async function saveIntelligenceCsv(filename: string, csv: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], {
      type: 'text/csv;charset=utf-8'
    }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }
  const fs = await import('expo-file-system/legacy'),
    sharing = await import('expo-sharing');
  const uri = `${fs.cacheDirectory}${filename}`;
  await fs.writeAsStringAsync(uri, csv, {
    encoding: fs.EncodingType.UTF8
  });
  try {
    if (await sharing.isAvailableAsync()) await sharing.shareAsync(uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export exam evidence'
    });else throw new Error('Sharing is unavailable on this device.');
  } finally {
    await fs.deleteAsync(uri, {
      idempotent: true
    });
  }
}
export function intelligenceReportHtml(report: Report, schoolName = SCHOOL_NAME, address = '', extras: {
  student?: StudentProfile;
  actions?: SupportAction[];
} = {}) {
  const rows = report.subjects.map(s => `<tr>${[`${s.class_name}-${s.section_name}`, s.subject_name, s.max_marks, s.passing_marks, s.statistics.n, s.statistics.mean, s.statistics.median, s.statistics.minimum, s.statistics.maximum, `${s.pass.numerator}/${s.pass.denominator}`, s.states.absent, s.states.pending, s.states.invalid].map(v => `<td>${html(typeof v === 'number' ? Number(v.toFixed(2)) : v)}</td>`).join('')}</tr>`).join('');
  const studentSection = extras.student ? `<h2>Student Performance · ${html(extras.student.student.display_name)}</h2><p>Admission ${html(extras.student.student.admission_no)} · Complete overall ${html(extras.student.student.percentage)}% · Rank ${html(extras.student.student.rank)}</p><table><thead><tr>${['Subject', 'State', 'Obtained / max', 'Percentage', 'Class mean', 'Median', 'Deviation pp', 'Previous change pp'].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${extras.student.subjects.map(s => `<tr>${[s.subject_name, s.state, `${s.score ?? '—'}/${s.max_marks}`, s.percentage, s.benchmark?.mean, s.benchmark?.median, s.deviation_pp, s.change_pp].map(v => `<td>${html(v)}</td>`).join('')}</tr>`).join('')}</tbody></table><p>Individual history: ${extras.student.timeline.map(t => `${html(t.exam_name)}: ${html(t.percentage)}%`).join(' · ')}</p>` : '';
  const supportSection = extras.actions?.length ? `<h2>Academic support plans · current scope (up to 50)</h2>${extras.actions.map(a => `<h3>${html(a.display_name)} · ${html(a.title)}</h3><p>Status ${html(a.status)} · Owner ${html(a.owner_name)} · Target ${html(a.target_date)}<br>Action: ${html(a.description)}<br>Objective: ${html(a.measurable_objective)}<br>Evidence captured ${html(a.academic_context.data_as_of)} · ${html(JSON.stringify(a.academic_context.filters))}</p>${a.academic_progress_notes.map(n => `<p>${html(n.at)} · ${html(n.note)}</p>`).join('')}<p>${html(JSON.stringify(a.outcome_metric || {}))}</p>`).join('')}` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:14mm}body{font:12px Arial;color:#172554}header{border-bottom:3px solid #172554;padding-bottom:12px}h1{font-size:22px}h2{font-size:17px}table{width:100%;border-collapse:collapse;margin:15px 0;font-size:10px}th,td{padding:7px;border:1px solid #cbd5e1;text-align:left}th{background:#eef2ff}p{line-height:1.6}footer{margin-top:16px;font-size:10px}tr{break-inside:avoid}thead{display:table-header-group}</style></head><body><header><h1>${html(schoolName)}</h1><p>${html(address)}</p><h2>Exam Intelligence · ${html(report.exam.name)}</h2></header><p>Publication: ${html(report.provenance.publication)} · As of ${html(report.provenance.data_as_of)}<br>Filters: ${html(JSON.stringify(report.provenance.filters))}</p><table><thead><tr>${['Class', 'Subject', 'Maximum', 'Pass mark', 'Assessed n', 'Mean %', 'Median %', 'Min %', 'Max %', 'Pass n/N', 'Absent', 'Pending', 'Invalid'].map(v => `<th>${v}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><p>${html(report.provenance.achievement_definition)}<br>${html(report.provenance.cohort_definition)}<br>${html(report.provenance.participation_definition)}</p><p>Exclusions: ${html(JSON.stringify(report.provenance.exclusions))}<br>${html(report.provenance.limitations.join(' '))}</p>${report.comparisons.map(c => `<p>${html(c.subject_name)}: ${html(c.comparison.status)}, matched n=${c.comparison.matched_n}, coverage=${html(c.comparison.coverage_percentage)}%, observed change=${html(c.comparison.mean_delta_pp)} pp. ${html([...c.comparison.reasons, ...c.comparison.limitations].join(' '))}</p>`).join('')}${studentSection}${supportSection}<footer>${html(report.provenance.calculation_version)} · ${html(report.provenance.quartiles)} · ${html(report.provenance.standard_deviation)}</footer></body></html>`;
}
export async function printIntelligenceReport(report: Report, schoolName?: string, extras: {
  student?: StudentProfile;
  actions?: SupportAction[];
} = {}) {
  const branding = await SchoolService.getProfile();
  const markup = intelligenceReportHtml(report, schoolName || branding.name || SCHOOL_NAME, branding.address || '', extras);
  if (Platform.OS === 'web') {
    const {
      printHtmlOnWeb
    } = await import('./pdfGenerator');
    await printHtmlOnWeb(markup);
    return;
  }
  const print = await import('expo-print'),
    sharing = await import('expo-sharing'),
    fs = await import('expo-file-system/legacy');
  const file = await print.printToFileAsync({
    html: markup
  });
  try {
    if (await sharing.isAvailableAsync()) await sharing.shareAsync(file.uri, {
      mimeType: 'application/pdf'
    });else throw new Error('Sharing is unavailable on this device.');
  } finally {
    await fs.deleteAsync(file.uri, {
      idempotent: true
    });
  }
}
export async function saveIntelligenceWorkbook(filename: string, base64: string) {
  if (Platform.OS === 'web') {
    const raw = atob(base64),
      bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }
  const fs = await import('expo-file-system/legacy'),
    sharing = await import('expo-sharing'),
    uri = `${fs.cacheDirectory}${filename}`;
  await fs.writeAsStringAsync(uri, base64, {
    encoding: fs.EncodingType.Base64
  });
  try {
    if (await sharing.isAvailableAsync()) await sharing.shareAsync(uri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });else throw new Error('Sharing is unavailable on this device.');
  } finally {
    await fs.deleteAsync(uri, {
      idempotent: true
    });
  }
}
