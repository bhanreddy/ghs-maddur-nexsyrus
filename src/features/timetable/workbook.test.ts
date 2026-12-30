import * as XLSX from 'xlsx';
import { groupWeek, loadWeek, type SectionWeek } from './week';
import { buildWorkbook } from './workbook';
import { TimetableService } from '../../services/timetableService';
import { ClassService } from '../../services/classService';

jest.mock('../../services/apiClient', () => ({ api: {} }));
jest.mock('../../services/classService', () => ({ ClassService: { getClassSections: jest.fn() } }));

const period = { id: 'p', name: 'Period 1', sort_order: 1, start_time: '09:00:00', end_time: '09:45:00' };
const periods = [
  period,
  {
    ...period,
    id: 'b',
    sort_order: 2,
    name: 'Assembly',
    is_break: true,
    start_time: '09:45:00',
    end_time: '10:00:00',
  },
];
const slot = {
  ...period,
  period_number: 1,
  subject_id: 's',
  subject_name: '=Math',
  teacher_id: 't1',
  teacher_name: 'Lee',
  room_no: '01',
};
const sections: SectionWeek[] = [
  { id: 'a', class_name: '10', section_name: 'A', slots: [{ ...slot, day_of_week: 'monday' }] },
  {
    id: 'b',
    class_name: '2',
    section_name: 'B',
    slots: [{ ...slot, day_of_week: 'saturday', teacher_id: 't2' }],
  },
];

test('complete uniform week survives Excel serialization, including filter, time values, room and break', () => {
  const groups = groupWeek(
    [sections[0], { ...sections[0], id: 'empty', section_name: 'C', slots: [] }],
    'uniform',
    [],
  );
  const data = XLSX.write(buildWorkbook(groups.class, periods, 'class', '2026'), {
    type: 'base64',
    bookType: 'xlsx',
    compression: true,
  });
  const book = XLSX.read(data, { type: 'base64' });
  expect(book.SheetNames).toEqual(['Lessons', '10 · A', '10 · C']);
  expect(book.Sheets.Lessons['!autofilter']?.ref).toBe('A1:I7');
  expect(book.Sheets.Lessons.F2.v).toBe(0.375);
  expect(book.Sheets.Lessons.D7.v).toBe('Saturday');
  expect(book.Sheets.Lessons.I7.v).toBe('01');
  expect(book.Sheets['10 · A'].H3).toMatchObject({ t: 's', v: '=Math' });
  expect(book.Sheets['10 · A'].C7.v).toBe('Break');
  expect(book.Sheets['10 · C'].C3.v).toBe('Open');
});

test('teacher IDs stay separate and only selected lessons are included', () => {
  const groups = groupWeek(sections, 'per_day', []);
  expect(groups.class.map((g) => g.id)).toEqual(['b', 'a']);
  expect(buildWorkbook(groups.teacher, periods, 'teacher', '2026').SheetNames).toEqual([
    'Lessons',
    'Lee · t1',
    'Lee · t2',
  ]);
  const book = buildWorkbook(
    groups.teacher.filter((g) => g.id === 't2'),
    periods,
    'teacher',
    '2026',
  );
  expect(book.Sheets.Lessons['!ref']).toBe('A1:I2');
  expect(book.Sheets['Lee · t2'].H4.v).toBe('2 · B');
  expect(book.Sheets['Lee · t2'].C3.v).toBe('—');
});

test('unassigned lessons and invalid Excel tab characters are handled', () => {
  const week = groupWeek(
    [{ ...sections[0], slots: [{ ...slot, teacher_id: undefined, teacher_name: undefined }] }],
    'uniform',
    [],
  );
  expect(week.teacher[0].label).toBe('Unassigned');
  const group = { ...week.class[0], label: '[]:/?*' + 'a'.repeat(40) };
  expect(buildWorkbook([group], periods, 'class', '2026').SheetNames[1]).toBe('a'.repeat(31));
});

test('one failed section prevents partial downloads', async () => {
  (ClassService.getClassSections as jest.Mock).mockResolvedValue(sections);
  jest.spyOn(TimetableService, 'getConfig').mockResolvedValue({ timetable_mode: 'per_day' });
  jest.spyOn(TimetableService, 'getPeriods').mockResolvedValue(periods);
  const get = jest
    .spyOn(TimetableService, 'getClassSlots')
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error('offline'));
  await expect(loadWeek('year', [], () => true, jest.fn())).rejects.toThrow('offline');
  expect(get).toHaveBeenCalledWith('b', 'year', { fresh: true });
});

test('a historical week with explicit days is not multiplied after a mode switch', () => {
  const week = groupWeek(sections, 'uniform', []);
  expect(week.class.flatMap((g) => g.lessons.map((l) => l.day_of_week))).toEqual(['saturday', 'monday']);
});

test('a teacher working across sections gets one sheet with both classes', () => {
  const weeks: SectionWeek[] = [
    sections[0],
    { ...sections[1], slots: [{ ...slot, day_of_week: 'saturday' }] },
  ];
  const { teacher } = groupWeek(weeks, 'per_day', []);
  const book = buildWorkbook(teacher, periods, 'teacher', '2026');
  expect(book.SheetNames).toEqual(['Lessons', 'Lee']);
  expect(book.Sheets.Lee.C4.v).toBe('10 · A');
  expect(book.Sheets.Lee.H4.v).toBe('2 · B');
  expect(book.Sheets.Lessons['!ref']).toBe('A1:I3');
});
