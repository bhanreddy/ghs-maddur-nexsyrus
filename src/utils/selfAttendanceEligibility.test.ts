import { canAccessSelfAttendance } from './selfAttendanceEligibility';
const user = (role: string) => ({ userId: 'user-1', schoolId: 12, accountStatus: 'active', role: { code: role }, roles: [role] }) as any;
it.each(['staff', 'teacher', 'principal', 'admin', 'accountant', 'accounts', 'driver', 'librarian', 'gate_keeper', 'gatekeeper', 'applicant', 'registered_custom_role'])('allows validated role %s', role => expect(canAccessSelfAttendance(user(role))).toBe(true));
it.each(['student', 'students', 'parent', 'parents', ' STUDENT ', 'Parent', ''])('blocks %j', role => expect(canAccessSelfAttendance(user(role))).toBe(false));
it('requires an active validated identity and explicit employee context for mixed roles', () => {
  expect(canAccessSelfAttendance(null)).toBe(false);
  expect(canAccessSelfAttendance({ ...user('admin'), accountStatus: 'inactive' })).toBe(false);
  expect(canAccessSelfAttendance({ ...user('admin'), userId: '' })).toBe(false);
  expect(canAccessSelfAttendance({ ...user('staff'), roles: ['staff', 'parent'] })).toBe(false);
  expect(canAccessSelfAttendance({ ...user('staff'), roles: ['staff', 'parent'], portalContexts: { activeContext: { role_codes: ['staff'] } } })).toBe(true);
  expect(canAccessSelfAttendance({ ...user('staff'), portalContexts: { activeContext: { role_codes: ['Parent'] } } })).toBe(false);
});
