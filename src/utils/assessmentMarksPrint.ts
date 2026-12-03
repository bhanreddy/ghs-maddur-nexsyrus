import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { printHtmlOnWeb } from './pdfGenerator';

/** Print the isolated assessment document; web users can also select Save as PDF. */
export async function printAssessmentMarks(html: string): Promise<void> {
  if (Platform.OS === 'web') {
    await printHtmlOnWeb(html);
    return;
  }
  await Print.printAsync({ html, orientation: Print.Orientation.landscape });
}

export type MarksPdfOrientation = 'portrait' | 'landscape';

export async function downloadSpecialMarksPdf(html: string, filename: string, orientation: MarksPdfOrientation = 'landscape'): Promise<void> {
  const portrait = orientation === 'portrait';
  if (Platform.OS === 'web') {
    const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);
    const frame = document.createElement('iframe');
    frame.style.cssText = `position:fixed;left:-12000px;top:0;width:${portrait ? 794 : 1123}px;height:${portrait ? 1123 : 794}px;border:0;pointer-events:none`;
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    const loaded = new Promise<void>((resolve) => { frame.onload = () => resolve(); });
    frame.srcdoc = html;
    document.body.appendChild(frame);
    try {
      await loaded;
      await frame.contentDocument?.fonts?.ready;
      const pages = Array.from(frame.contentDocument?.querySelectorAll<HTMLElement>('.sheet') ?? []);
      if (pages.length === 0) throw new Error('The marks PDF has no pages.');
      const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
      for (const [index, page] of pages.entries()) {
        const canvas = await html2canvas(page, { scale: 2, backgroundColor: '#fff', logging: false });
        if (index > 0) pdf.addPage('a4', orientation);
        const width = pdf.internal.pageSize.getWidth();
        const height = pdf.internal.pageSize.getHeight();
        const scale = Math.min(width / canvas.width, height / canvas.height);
        pdf.addImage(canvas, 'PNG', 0, 0, canvas.width * scale, canvas.height * scale);
        canvas.width = 0;
        canvas.height = 0;
      }
      pdf.save(filename);
    } finally {
      frame.remove();
    }
    return;
  }

  const [fs, sharing] = await Promise.all([import('expo-file-system/legacy'), import('expo-sharing')]);
  if (!fs.cacheDirectory || !await sharing.isAvailableAsync()) throw new Error('PDF sharing is unavailable on this device.');
  const { uri } = await Print.printToFileAsync({ html, width: portrait ? 595 : 842, height: portrait ? 842 : 595, useMarkupFormatter: false });
  const target = `${fs.cacheDirectory}${filename}`;
  try {
    await fs.copyAsync({ from: uri, to: target });
    await sharing.shareAsync(target, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Save marks PDF' });
  } finally {
    await Promise.all([uri, target].map((file) => fs.deleteAsync(file, { idempotent: true })));
  }
}
