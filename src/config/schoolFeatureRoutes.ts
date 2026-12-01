// Legacy screens still use their existing role permissions and feature guards.
const ROUTES: Record<string, string> = {
  '/staff/academics': 'curriculum_v2',
  '/admin/curriculum-command-center': 'curriculum_v2',
  '/learning/question-bank': 'curriculum_v2',
  '/learning/assessment': 'curriculum_v2',
  '/learning/scan': 'secure_media',
  '/admin/attendance-profiles': 'attendance_self_service',
  '/staff/paper-templates': 'paperforge_banks',
  '/admin/copilot': 'school_copilot',
  '/Screen/fluency': 'fluency_improver',
};
export function schoolFeaturesForRoute(route: string): string[] {
  const path = String(route || '').split('?')[0].replace('/(tabs)', '');
  return [...new Set(Object.entries(ROUTES)
    .filter(([prefix]) => { const p = prefix.replace('/(tabs)', ''); return path === p || path.startsWith(p + '/'); })
    .map(([, key]) => key))];
}
