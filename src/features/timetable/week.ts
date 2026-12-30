import { ClassService, type ClassSection } from '../../services/classService';
import { TIMETABLE_DAYS, TimetableService } from '../../services/timetableService';
import type {
  DayOfWeek,
  Period,
  TimetableMode,
  TimetableSlot,
  TimetableTeacher,
} from '../../services/timetableService';

export const isBreakPeriod = (name: string) => /break|lunch|recess|interval/i.test(name || '');
export type Layout = 'class' | 'teacher';
export type SectionWeek = Pick<ClassSection, 'id' | 'class_name' | 'section_name'> & {
  slots: TimetableSlot[];
};
export type Lesson = TimetableSlot & {
  day_of_week: DayOfWeek;
  classLabel: string;
  teacherLabel: string;
};
export type Group = { id: string; label: string; lessons: Lesson[] };

export function groupWeek(sections: SectionWeek[], mode: TimetableMode, staff: TimetableTeacher[]) {
  const classes: Group[] = [];
  const teachers = new Map<string, Group>();
  const directory = new Map(staff.map((person) => [person.id, person]));
  // Mode switches migrate the current year only. Preserve older explicit weekdays.
  const template =
    mode === 'uniform' &&
    !sections.some((section) =>
      section.slots.some((slot) => slot.day_of_week && slot.day_of_week !== 'monday'),
    );
  for (const section of sections) {
    const label = [section.class_name, section.section_name].filter(Boolean).join(' · ');
    const group: Group = { id: section.id, label, lessons: [] };
    classes.push(group);
    for (const slot of section.slots) {
      const id = slot.teacher_id || 'unassigned';
      const person = directory.get(id);
      const name =
        slot.teacher_name ||
        person?.display_name ||
        [person?.first_name, person?.last_name].filter(Boolean).join(' ') ||
        (slot.teacher_id ? 'Teacher ' + id.slice(-6) : 'Unassigned');
      const teacherLabel = person?.staff_code ? name + ' · ' + person.staff_code : name;
      if (!teachers.has(id)) teachers.set(id, { id, label: teacherLabel, lessons: [] });
      const days = template ? TIMETABLE_DAYS : [slot.day_of_week];
      for (const day of days) {
        if (!day || !TIMETABLE_DAYS.includes(day)) throw new Error('A lesson has an invalid weekday.');
        const lesson = { ...slot, classLabel: label, teacherLabel, day_of_week: day };
        group.lessons.push(lesson);
        teachers.get(id)!.lessons.push(lesson);
      }
    }
  }
  const labels = new Set<string>();
  const duplicates = new Set<string>();
  for (const teacher of teachers.values()) {
    if (labels.has(teacher.label)) duplicates.add(teacher.label);
    labels.add(teacher.label);
  }
  for (const teacher of teachers.values()) {
    if (!duplicates.has(teacher.label)) continue;
    teacher.label += ' · ' + teacher.id.slice(-6);
    for (const lesson of teacher.lessons) lesson.teacherLabel = teacher.label;
  }
  const sort = (a: Group, b: Group) => a.label.localeCompare(b.label, 'en', { numeric: true });
  return { class: classes.sort(sort), teacher: Array.from(teachers.values()).sort(sort) };
}

export async function loadWeek(
  yearId: string,
  staff: TimetableTeacher[],
  active: () => boolean,
  report: (message: string) => void,
) {
  const [sections, periods, config] = await Promise.all([
    ClassService.getClassSections(yearId),
    TimetableService.getPeriods(),
    TimetableService.getConfig(),
  ]);
  if (!sections.length) throw new Error('No class sections are linked to this academic year.');
  const weeks: SectionWeek[] = [];
  // Limit requests on mobile. Never return a partial school after a failed read.
  for (let i = 0; i < sections.length; i += 4) {
    if (!active()) return;
    report(`Loading sections · ${i} of ${sections.length}`);
    const batch = await Promise.all(
      sections.slice(i, i + 4).map(async (section) => ({
        ...section,
        slots: await TimetableService.getClassSlots(section.id, yearId, { fresh: true }),
      })),
    );
    weeks.push(...batch);
  }
  if (!active()) return;
  return { groups: groupWeek(weeks, config.timetable_mode, staff), periods };
}

export type Week = { groups: Record<Layout, Group[]>; periods: Period[] };
