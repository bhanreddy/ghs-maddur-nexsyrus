import {
  extractEnrollmentMeta,
  formatDirectoryCount,
  getUserCodeBadge,
  getUserContactLine,
  sortDirectoryUsers,
} from './manageUsersPresentation';

describe('manageUsersPresentation helpers', () => {
  it('extracts enrollment class, section, and roll safely', () => {
    expect(
      extractEnrollmentMeta({
        class_name: '10',
        section_name: 'A',
        roll_number: '1',
      }),
    ).toEqual({ classLabel: '10', section: 'A', roll: '1' });

    expect(extractEnrollmentMeta(null)).toEqual({
      classLabel: 'N/A',
      section: 'N/A',
      roll: 'N/A',
    });
  });

  it('extracts user code badges and contact lines for students and staff', () => {
    const student = { admission_no: '207', phone: '9876543210', village: 'Maddur' };
    const staff = { staff_code: 'STF-12', phone: '9000011111', email: 't@school.in' };

    expect(getUserCodeBadge(student, 'student')).toBe('207');
    expect(getUserContactLine(student, 'student')).toBe('9876543210 · Maddur');

    expect(getUserCodeBadge(staff, 'staff')).toBe('STF-12');
    expect(getUserContactLine(staff, 'staff')).toBe('9000011111 · t@school.in');
  });

  it('sorts directory users by name, code, and class accurately', () => {
    const users = [
      {
        id: '1',
        display_name: 'Zoya',
        admission_no: '10',
        current_enrollment: { class_name: '9', section_name: 'B', roll_number: '2' },
      },
      {
        id: '2',
        display_name: 'Aaron',
        admission_no: '2',
        current_enrollment: { class_name: '10', section_name: 'A', roll_number: '1' },
      },
      {
        id: '3',
        display_name: 'Meera',
        admission_no: '5',
        current_enrollment: { class_name: '5', section_name: 'A', roll_number: '3' },
      },
    ];

    expect(sortDirectoryUsers(users, 'student', 'name_asc').map((u) => u.id)).toEqual(['2', '3', '1']);
    expect(sortDirectoryUsers(users, 'student', 'code_asc').map((u) => u.id)).toEqual(['2', '3', '1']);
    expect(sortDirectoryUsers(users, 'student', 'class_asc').map((u) => u.id)).toEqual(['3', '1', '2']);
  });

  it('formats directory count labels properly', () => {
    expect(formatDirectoryCount(1, 'student')).toBe('1 student');
    expect(formatDirectoryCount(34, 'student')).toBe('34 students');
    expect(formatDirectoryCount(1, 'staff')).toBe('1 staff member');
    expect(formatDirectoryCount(8, 'staff')).toBe('8 staff members');
  });
});
