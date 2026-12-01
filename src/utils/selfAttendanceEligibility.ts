import type { ValidatedUser } from '../types/auth';

export function normalizeAttendanceRole(role: string): string {
  const normalized = role.trim().toLowerCase();
  return normalized === 'accountant' ? 'accounts' : normalized;
}

// Role names here come only from a validated school session, not URL parameters.
export function canAccessSelfAttendance(user: ValidatedUser | null | undefined): boolean {
  if (!user?.userId || !user.schoolId || user.accountStatus !== 'active' || !user.role?.code) return false;
  const roles = user.portalContexts?.activeContext?.role_codes || user.roles || [user.role.code];
  const normalized = roles.map(normalizeAttendanceRole);
  return normalized.length > 0 && normalized.every(role => role.length > 0 && !['student', 'students', 'parent', 'parents'].includes(role));
}
