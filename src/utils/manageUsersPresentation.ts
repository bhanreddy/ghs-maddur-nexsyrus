import { personListDisplayName, safeField, staffRoleCodeLine } from './displayHelpers';

export type DirectoryTab = 'student' | 'staff';
export type DirectorySort = 'name_asc' | 'code_asc' | 'class_asc';

export interface StudentEnrollmentMeta {
  classLabel: string;
  section: string;
  roll: string;
}

export function extractEnrollmentMeta(enrollment: unknown): StudentEnrollmentMeta {
  if (!enrollment || typeof enrollment !== 'object') {
    return { classLabel: 'N/A', section: 'N/A', roll: 'N/A' };
  }
  const e = enrollment as Record<string, unknown>;
  return {
    classLabel: safeField(
      e.class_name ?? e.class_code ?? (e.class as Record<string, unknown> | undefined)?.name ?? e.class_id,
    ),
    section: safeField(e.section_name ?? e.section),
    roll: safeField(e.roll_number ?? e.roll_no ?? e.roll),
  };
}

export function resolveUserPhotoUrl(row: Record<string, unknown>): string | null {
  if (typeof row.photo_url === 'string' && row.photo_url.trim()) return row.photo_url;
  const person = row.person;
  if (person && typeof person === 'object' && !Array.isArray(person)) {
    const url = (person as Record<string, unknown>).photo_url;
    if (typeof url === 'string' && url.trim()) return url;
  }
  return null;
}

export function getUserCodeBadge(row: Record<string, unknown>, tab: DirectoryTab): string | null {
  const raw = tab === 'student' ? (row.admission_no ?? row.admissionNo) : (row.staff_code ?? row.staffCode);
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return null;
}

export function getUserContactLine(row: Record<string, unknown>, tab: DirectoryTab): string | null {
  const phone = typeof row.phone === 'string' && row.phone.trim() ? row.phone.trim() : null;
  if (tab === 'student') {
    const village = typeof row.village === 'string' && row.village.trim() ? row.village.trim() : null;
    const parts = [phone, village].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : null;
  }
  const email = typeof row.email === 'string' && row.email.trim() ? row.email.trim() : null;
  const parts = [phone, email].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function getStaffSubtitle(row: Record<string, unknown>): string {
  return staffRoleCodeLine(row);
}

export function sortDirectoryUsers<T extends Record<string, unknown>>(
  users: T[],
  tab: DirectoryTab,
  sortBy: DirectorySort,
): T[] {
  const copy = [...users];
  copy.sort((a, b) => {
    if (sortBy === 'code_asc') {
      const codeA = getUserCodeBadge(a, tab) || '';
      const codeB = getUserCodeBadge(b, tab) || '';
      const cmp = codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
      if (cmp !== 0) return cmp;
    } else if (sortBy === 'class_asc' && tab === 'student') {
      const metaA = extractEnrollmentMeta(a.current_enrollment);
      const metaB = extractEnrollmentMeta(b.current_enrollment);
      const clsCmp = metaA.classLabel.localeCompare(metaB.classLabel, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      if (clsCmp !== 0) return clsCmp;
      const secCmp = metaA.section.localeCompare(metaB.section, undefined, { sensitivity: 'base' });
      if (secCmp !== 0) return secCmp;
    }
    return personListDisplayName(a).localeCompare(personListDisplayName(b), undefined, {
      sensitivity: 'base',
    });
  });
  return copy;
}

export function formatDirectoryCount(count: number, tab: DirectoryTab): string {
  const noun =
    tab === 'student'
      ? count === 1
        ? 'student'
        : 'students'
      : count === 1
        ? 'staff member'
        : 'staff members';
  return `${count} ${noun}`;
}
