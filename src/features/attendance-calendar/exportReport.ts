import { Platform } from 'react-native';
import type { AttendanceCalendarData } from './types';
import { attendanceReportHtml } from './reportHtml';

export async function exportAttendanceReport(report: AttendanceCalendarData, language: string, print = false) {
  const html = attendanceReportHtml(report, language);
  if (Platform.OS !== 'web') {
    const Print = await import('expo-print');
    if (print) { await Print.printAsync({ html }); return; }
    const output = await Print.printToFileAsync({ html });
    const { shareAsync } = await import('expo-sharing');
    await shareAsync(output.uri, { mimeType: 'application/pdf', UTI: '.pdf' });
    return;
  }
  if (print) {
    const { printHtmlOnWeb } = await import('../../utils/pdfGenerator');
    await printHtmlOnWeb(html); return;
  }
  const frame = document.createElement('iframe');
  frame.title = 'Attendance report export'; frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:820px;height:1200px;border:0;';
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error('Could not prepare the report document.');
    doc.open(); doc.write(html); doc.close();
    await doc.fonts.ready;
    const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pages = Array.from(doc.querySelectorAll<HTMLElement>('.attendance-report-page'));
    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: '#ffffff', logging: false });
      if (i) pdf.addPage();
      const height = canvas.height * 210 / canvas.width;
      const scale = Math.min(1, 297 / height);
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (210 - 210 * scale) / 2, 0, 210 * scale, height * scale);
    }
    pdf.save(`attendance-${report.from_date}-${report.to_date}.pdf`);
  } finally { frame.remove(); }
}
