import * as XLSX from 'xlsx';
import { TIMETABLE_DAYS, type Period } from '../../services/timetableService';
import { isBreakPeriod, type Group, type Layout, type Lesson } from './week';

const dayName = (day: string) => day.charAt(0).toUpperCase() + day.slice(1);
const time = (value: string) => value.slice(0, 5);
const excelTime = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return { t: 'n', v: (hours * 60 + minutes) / 1440, z: 'hh:mm' };
};

function tabName(label: string, used: Set<string>) {
  const base = label.replace(/[\\/?*:[\]\u0000-\u001f']/g, ' ').trim() || 'Schedule';
  let name = base.slice(0, 31).trim();
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    const suffix = ' (' + n + ')';
    name = base.slice(0, 31 - suffix.length).trim() + suffix;
  }
  used.add(name.toLowerCase());
  return name;
}

function weeklyGrid(group: Group, periods: Period[], layout: Layout, year: string) {
  const rows = [
    [group.label + '   |   ' + year + '   |   Weekly timetable'],
    ['Period', 'Time', ...TIMETABLE_DAYS.map(dayName)],
  ];
  const byPeriod = new Map<number, Lesson[]>();
  const schedule = new Map(periods.map((p) => [p.sort_order, p]));
  for (const lesson of group.lessons) {
    const key = lesson.period_number;
    if (!byPeriod.has(key)) byPeriod.set(key, []);
    byPeriod.get(key)!.push(lesson);
    // Preserve historical assignments even after the period structure changes.
    if (!schedule.has(key))
      schedule.set(key, {
        id: lesson.id,
        name: 'Period ' + key,
        sort_order: key,
        start_time: lesson.start_time,
        end_time: lesson.end_time,
      });
  }
  for (const p of [...schedule.values()].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    const lessons = byPeriod.get(p.sort_order) || [];
    const pause = p.is_break || isBreakPeriod(p.name);
    const cells = TIMETABLE_DAYS.map((day) => lessons.filter((l) => l.day_of_week === day));
    const lines = Math.max(1, ...cells.map((list) => list.length));
    for (let i = 0; i < lines; i++) {
      const entries = cells.map((list) => list[i]);
      rows.push([
        p.name,
        time(p.start_time) + '–' + time(p.end_time),
        ...entries.map((l) =>
          l ? l.subject_name || 'Subject' : i ? '' : pause ? 'Break' : layout === 'class' ? 'Open' : '—',
        ),
      ]);
      if (!pause || lessons.length) {
        rows.push([
          '',
          layout === 'class' ? 'Teacher' : 'Class',
          ...entries.map((l) => (!l ? '' : layout === 'class' ? l.teacherLabel : l.classLabel)),
        ]);
      }
      if (entries.some((l) => l?.room_no)) rows.push(['', 'Room', ...entries.map((l) => l?.room_no || '')]);
      if (entries.some((l) => l && (l.start_time !== p.start_time || l.end_time !== p.end_time))) {
        rows.push([
          '',
          'Slot time',
          ...entries.map((l) => (l ? time(l.start_time) + '–' + time(l.end_time) : '')),
        ]);
      }
    }
    rows.push([]);
  }
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!merges'] = [XLSX.utils.decode_range('A1:H1')];
  sheet['!cols'] = rows[1].map((_, col) => ({
    wch: Math.max(col < 2 ? 15 : 18, ...rows.slice(1).map((row) => (row[col]?.length || 0) + 3)),
  }));
  sheet['!rows'] = rows.map((row, i) => ({ hpt: !i ? 27 : row.length ? 18 : 6 }));
  return sheet;
}

export function buildWorkbook(groups: Group[], periods: Period[], layout: Layout, year: string) {
  if (!groups.length) throw new Error('Select at least one timetable.');
  const book = XLSX.utils.book_new();
  const used = new Set(['lessons', 'history']);
  const names = new Map(periods.map((p) => [p.sort_order, p.name]));
  const details = [
    ['Academic year', 'Class / section', 'Teacher', 'Day', 'Period', 'Start', 'End', 'Subject', 'Room'],
    ...groups.flatMap((group) =>
      [...group.lessons]
        .sort(
          (a, b) =>
            TIMETABLE_DAYS.indexOf(a.day_of_week) - TIMETABLE_DAYS.indexOf(b.day_of_week) ||
            a.start_time.localeCompare(b.start_time),
        )
        .map((l) => [
          year,
          l.classLabel,
          l.teacherLabel,
          dayName(l.day_of_week),
          names.get(l.period_number) || 'Period ' + l.period_number,
          excelTime(l.start_time),
          excelTime(l.end_time),
          l.subject_name || 'Subject',
          l.room_no || '',
        ]),
    ),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(details);
  sheet['!autofilter'] = { ref: 'A1:I' + details.length };
  sheet['!cols'] = details[0].map((_, i) => ({
    wch: details.reduce(
      (w, row) => Math.max(w, typeof row[i] === 'string' ? String(row[i]).length + 5 : 12),
      12,
    ),
  }));
  XLSX.utils.book_append_sheet(book, sheet, 'Lessons');
  for (const group of groups) {
    XLSX.utils.book_append_sheet(book, weeklyGrid(group, periods, layout, year), tabName(group.label, used));
  }
  return book;
}

export async function downloadWeek(groups: Group[], periods: Period[], layout: Layout, year: string) {
  const book = buildWorkbook(groups, periods, layout, year);
  const filename = 'Timetable-' + year.replace(/[^a-z0-9_-]/gi, '-') + '-by-' + layout + '.xlsx';
  const { Platform } = await import('react-native');
  if (Platform.OS === 'web') {
    XLSX.writeFile(book, filename, { compression: true });
    return;
  }
  const fs = await import('expo-file-system/legacy');
  const sharing = await import('expo-sharing');
  if (!fs.cacheDirectory || !(await sharing.isAvailableAsync()))
    throw new Error('File sharing is unavailable on this device.');
  const uri = fs.cacheDirectory + Date.now() + '-' + filename;
  try {
    await fs.writeAsStringAsync(
      uri,
      XLSX.write(book, { type: 'base64', bookType: 'xlsx', compression: true }),
      { encoding: fs.EncodingType.Base64 },
    );
    await sharing.shareAsync(uri, {
      dialogTitle: 'Save or share timetable',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  } finally {
    await fs.deleteAsync(uri, { idempotent: true });
  }
}
