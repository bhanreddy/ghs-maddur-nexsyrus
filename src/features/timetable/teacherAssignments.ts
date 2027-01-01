import type { ClassSection } from '../../services/classService';
import {
  TIMETABLE_DAYS,
  type DayOfWeek,
  type TeacherAssignments,
  type TimetableMode,
  type TimetableTeacher,
} from '../../services/timetableService';

export const personInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const teacherName = (teacher: TimetableTeacher) =>
  teacher.display_name?.trim() ||
  [teacher.first_name, teacher.last_name].filter(Boolean).join(' ').trim() ||
  teacher.staff_code ||
  'Teacher';

export function searchTeachers(staff: TimetableTeacher[], query: string) {
  const words = query.toLowerCase().trim().split(/\s+/);
  if (!words[0]) return staff;
  return staff.filter((t) => {
    const text = [t.display_name, t.first_name, t.last_name, t.staff_code].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

type Lesson = TeacherAssignments['slots'][number];
export type AssignedClass = {
  section: ClassSection;
  subjects: Map<string, string>;
  days: Partial<Record<DayOfWeek, Lesson[]>>;
};

export function groupTeacherAssignments(
  teacherId: string,
  mappings: ClassSection[],
  { slots, subjects }: TeacherAssignments,
  mode: TimetableMode,
) {
  const sections = new Map(mappings.map((section) => [section.id, section]));
  const groups = new Map<string, AssignedClass>();
  const getClass = (id: string) => {
    const section = sections.get(id);
    if (!section) throw new Error('A class has changed. Refresh the timetable to reload class assignments.');
    if (!groups.has(id)) groups.set(id, { section, subjects: new Map(), days: {} });
    return groups.get(id)!;
  };

  // A class teacher or subject teacher can be assigned before timings are set.
  for (const section of mappings) {
    if (section.class_teacher_id === teacherId) getClass(section.id);
  }
  for (const subject of subjects) {
    getClass(subject.class_section_id).subjects.set(subject.subject_id, subject.subject_name);
  }

  // Uniform schools store one Monday template. Past years can still have explicit weekdays.
  const uniform = mode === 'uniform' && !slots.some((s) => s.day_of_week && s.day_of_week !== 'monday');
  for (const slot of slots) {
    const group = getClass(slot.class_section_id);
    group.subjects.set(slot.subject_id, slot.subject_name || group.subjects.get(slot.subject_id) || 'Subject');
    const day = slot.day_of_week || 'monday';
    (group.days[day] ??= []).push(slot);
  }

  const classes = [...groups.values()].sort(
    (a, b) =>
      a.section.class_name.localeCompare(b.section.class_name, 'en', { numeric: true }) ||
      a.section.section_name.localeCompare(b.section.section_name, 'en', { numeric: true }),
  );
  return { classes, uniform, weeklyCount: slots.length * (uniform ? TIMETABLE_DAYS.length : 1) };
}
