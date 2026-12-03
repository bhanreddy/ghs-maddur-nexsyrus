import { SCHOOL_LOGO, SCHOOL_NAME } from '../../constants/school';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import type { IssuedLoginQr, LoginQrSchool, LoginQrStudent } from './types';

export type QrStatusTone = 'ready' | 'idle' | 'warn';
export type QrStatusFilter = 'all' | QrStatusTone;

export interface QrStatusMeta {
  label: string;
  helper: string;
  tone: QrStatusTone;
}

export interface QrPageCounts {
  onPage: number;
  ready: number;
  idle: number;
  warn: number;
}

export interface PickerOption {
  value: string;
  label: string;
}

/**
 * Deduplicate option rows by `value` preserving first-seen order.
 */
export function uniqPickerOptions(rows: PickerOption[]): PickerOption[] {
  return [...new Map(rows.map((row) => [row.value, row])).values()];
}

/**
 * Detect generic placeholder school names so branding falls back cleanly.
 */
export function isPlaceholderSchoolName(value?: string | null): boolean {
  const name = value?.trim() || '';
  return !name || /^(default\s+school(\s+name)?|school|school\s+name|my\s+school|unnamed\s+school)$/i.test(name);
}

/**
 * Merge server school branding with configured school identity defaults.
 */
export function brandedLoginQrSchool(school?: LoginQrSchool | null): LoginQrSchool {
  const name = school?.name?.trim() || '';
  const fallbackName = !isPlaceholderSchoolName(SCHOOL_NAME) ? SCHOOL_NAME : SCHOOL_CONFIG.name;
  return {
    id: school?.id ?? 0,
    name: isPlaceholderSchoolName(name) ? fallbackName : name,
    logo_url: school?.logo_url || SCHOOL_LOGO || null,
  };
}

/**
 * Format an ISO expiry timestamp into a short readable calendar date.
 */
export function formatQrExpiry(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Derive user-facing status badge and helper text for a student's QR credential.
 */
export function loginQrStatus(
  student: LoginQrStudent,
  issued: Map<string, IssuedLoginQr>,
): QrStatusMeta {
  if (!student.login_configured) {
    return {
      label: 'Needs login',
      helper: 'Set student password first',
      tone: 'warn',
    };
  }
  const latestIssued = issued.get(student.id);
  const expiryText = formatQrExpiry(latestIssued?.expiresAt || student.qr_expires_at);
  if (student.qr_ready || latestIssued) {
    return {
      label: 'QR issued',
      helper: expiryText ? `Valid till ${expiryText}` : 'Active card ready',
      tone: 'ready',
    };
  }
  return {
    label: 'Login set up',
    helper: 'Ready to issue QR',
    tone: 'idle',
  };
}

/**
 * Summarize status breakdown for the loaded student page.
 */
export function computeQrPageCounts(
  students: LoginQrStudent[],
  issued: Map<string, IssuedLoginQr>,
): QrPageCounts {
  let ready = 0;
  let idle = 0;
  let warn = 0;
  for (const student of students) {
    const { tone } = loginQrStatus(student, issued);
    if (tone === 'ready') ready += 1;
    else if (tone === 'idle') idle += 1;
    else warn += 1;
  }
  return {
    onPage: students.length,
    ready,
    idle,
    warn,
  };
}

/**
 * Filter loaded students by QR readiness tone.
 */
export function filterStudentsByStatus(
  students: LoginQrStudent[],
  issued: Map<string, IssuedLoginQr>,
  statusFilter: QrStatusFilter,
): LoginQrStudent[] {
  if (statusFilter === 'all') return students;
  return students.filter((student) => loginQrStatus(student, issued).tone === statusFilter);
}

/**
 * Extract 1–2 uppercase initials for clean avatar tiles.
 */
export function getStudentInitials(name?: string | null): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}
