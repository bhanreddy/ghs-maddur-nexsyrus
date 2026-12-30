import AsyncStorage from '@react-native-async-storage/async-storage';
import { decode } from 'fast-png';
import { toByteArray } from 'base64-js';
import { readOmrPixels } from '../features/omr/omrPixels';
import { evaluateAnswers } from '../features/omr/omrScoring';
import { decodeOmrQrPayload } from '../utils/omrQr';
import { omrService, type OfflinePack, type QueueIdentity } from './omrService';
import { ownerKey, type PendingSheet } from './omrOfflineQueue';

const prefix = (who: QueueIdentity) => '@omr:pack:' + ownerKey(who) + ':';

export async function cachedPapers() {
  const start = prefix(await omrService.queueIdentity());
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(start));
  return (await AsyncStorage.multiGet(keys)).flatMap(([, value]) =>
    value ? [(JSON.parse(value) as OfflinePack).exam] : [],
  );
}

export async function loadPack(id: string, online: boolean, who: QueueIdentity) {
  const key = prefix(who) + id;
  if (online) {
    try {
      const pack = await omrService.getOfflinePack(id, who);
      if (pack?.exam?.id !== id || !pack.key?.id || !pack.questions?.length)
        throw new Error('Incomplete paper download.');
      await AsyncStorage.setItem(key, JSON.stringify(pack));
      return pack;
    } catch (err: any) {
      if (err.statusCode >= 400 && err.statusCode < 500) {
        await AsyncStorage.removeItem(key);
        throw err;
      }
    }
  }
  const saved = await AsyncStorage.getItem(key);
  return saved ? (JSON.parse(saved) as OfflinePack) : null;
}

export function gradeLocal(png: string, pack: OfflinePack) {
  const { width, height, data, channels, depth } = decode(toByteArray(png));
  if (depth !== 8 || width * height > 8000000) throw new Error('Unsupported camera image.');
  const pixels = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < pixels.length; i++, j += channels) {
    pixels[i] =
      channels < 3 ? data[j] : Math.round(0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]);
  }
  const threshold = Number(pack.exam.confidence_threshold ?? 70);
  const vision = readOmrPixels(pixels, width, height, pack.geometry, {
    templateCode: pack.exam.template_code,
    confidenceThreshold: threshold,
  });
  if (vision.scanStatus === 'REJECTED') throw new Error(vision.quality.guidance);
  const qr = decodeOmrQrPayload(vision.qrPayload);
  const student = pack.roster.find((s) => s.sheet_id === qr?.sheetId);
  if (!qr || qr.examId !== pack.exam.id || qr.templateId !== pack.exam.template_id || !student)
    throw new Error('Use the named sheet for this exam. Check the QR and roster.');
  const score = evaluateAnswers({
    detectedAnswers: vision.answers,
    answerKeyQuestions: pack.questions,
    markingConfig: pack.exam,
  });
  const flags: number[] = [];
  const readings = vision.answers.map((answer: any) => {
    if (answer.isMultiple || answer.isAmbiguous || answer.confidence < threshold)
      flags.push(answer.questionNumber);
    return {
      questionNumber: answer.questionNumber,
      detectedOption: answer.detectedOption,
      allOptions: answer.allOptions,
    };
  });
  return {
    sheetId: qr.sheetId,
    keyId: pack.key.id,
    keyVersion: pack.key.version,
    roll: student.roll_number,
    section: student.section_name,
    score: score.totalScore,
    maximum: score.maxPossibleScore,
    flags,
    readings,
  };
}

function safeCell(value: unknown) {
  const raw = String(value ?? '');
  return /^[\s]*[=+@-]/.test(raw) ? "'" + raw : raw;
}

export function pendingExport(rows: PendingSheet[], format: 'pdf' | 'csv') {
  const cells = [
    ['Capture', 'Roll', 'Section', 'Key', 'Score', 'Max', 'Review questions', 'Status'],
    ...rows.map((r) => [
      r.clientScanId,
      r.roll,
      r.section,
      r.keyVersion,
      r.score,
      r.maximum,
      r.flags?.join(' '),
      r.error || r.note || 'Provisional',
    ]),
  ].map((row) => row.map(safeCell));
  if (format === 'csv')
    return cells.map((row) => row.map((c) => '"' + c.replace(/"/g, '""') + '"').join(',')).join('\r\n');
  return (
    '<html><head><meta charset="UTF-8"><style>body{font:12px sans-serif}td{padding:6px;border-bottom:1px solid #bbb;overflow-wrap:anywhere}table{width:100%;table-layout:fixed}</style></head><body><h2>Pending scans · provisional only</h2><p>Exam ' +
    rows[0].omrExamId.replace(/[^a-z0-9-]/gi, '') +
    '</p><table>' +
    cells
      .map(
        (row) =>
          '<tr>' +
          row.map((c) => '<td>' + c.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</table></body></html>'
  );
}
