import React, { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import AdminHeader from '../../components/AdminHeader';
import { useAuth } from '../../hooks/useAuth';
import { useFeatures } from '../../hooks/useFeatures';
import { usePermissions } from '../../hooks/usePermissions';
import { useTheme } from '../../hooks/useTheme';
import { getStaffPortalSession, subscribeToStaffPortalSession } from '../../services/staffPortalSession';
import { StudentService } from '../../services/studentService';
import type { AcademicYear } from '../../services/classService';
import type { Student } from '../../types/models';
import { alertCompat } from '../../utils/crossPlatformAlert';

const routes = {
  W01: '/admin/student-portfolio',
  W02: '/admin/progress-report-generator',
  students: '/admin/students',
} as const;
type Action = 'W01' | 'W02';
type Screen = keyof typeof routes;
type Selection = {
  studentId: string;
  academicYearId?: string;
  classSectionId?: string;
  enrollmentId?: string;
  yearCode?: string;
};

const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

// The source stays mounted on the stack, retaining filters, page and scroll position.
// Only the opaque key and routing IDs travel. Never accept a caller-supplied return URL.
const returns = new Map<string, {
  scope: string; screen: Screen; action: Action; selection?: Selection; expires: number;
}>();

export function currentYear(years: AcademicYear[]) {
  const active = years.filter(year => year.is_current === true);
  return active.length === 1 && uuid(active[0].id) && active[0].code ? active[0] : null;
}

export function activeSelection(student?: Student | null): Selection | undefined {
  const e = student?.current_enrollment;
  if (student?.status !== 'active' || !uuid(student.id) || e?.status !== 'active'
    || !uuid(e.academic_year_id) || !uuid(e.id) || !e.academic_year) return;
  return {
    studentId: student.id, academicYearId: e.academic_year_id,
    classSectionId: e.class_section_id, enrollmentId: e.id, yearCode: e.academic_year,
  };
}

export function useStudentLinks(screen: Screen) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { session, user, role, loading, schoolId, portalContexts } = useAuth();
  const { hasPermission } = usePermissions();
  const { isRouteEnabled } = useFeatures();
  const delegated = useSyncExternalStore(subscribeToStaffPortalSession, getStaffPortalSession, getStaffPortalSession);
  const authUserId = session?.supabaseSession.user.id;
  const contexts = portalContexts ?? user?.portalContexts;
  const contextId = contexts?.activeContextId ?? null;
  const context = contexts?.activeContext;
  const scope = JSON.stringify([
    schoolId, user?.schoolId, user?.userId, authUserId, contextId, role, delegated.staffId, delegated.actorUserId,
  ]);
  const identity = useMemo(() => authUserId ? { authUserId, contextId } : undefined, [authUserId, contextId]);
  const allowed = !loading && !!identity && !!user?.userId && !!schoolId && user.schoolId === schoolId
    && (role === 'admin' || role === 'principal') && hasPermission('students.view')
    && !delegated.staffId && !delegated.actorUserId && !params.staffId && !params.viewAsActorId
    && (!context || (context.id === contextId && context.portal_type === 'admin'
      && context.school_id === schoolId && context.is_active !== false))
    && isRouteEnabled(routes.students);
  const flags = {
    W01: process.env.EXPO_PUBLIC_STUDENT_W01 !== 'false',
    W02: process.env.EXPO_PUBLIC_STUDENT_W02 !== 'false',
  };
  const enabled = {
    W01: allowed && flags.W01 && isRouteEnabled(routes.W01),
    W02: allowed && flags.W02 && hasPermission('academics.view') && isRouteEnabled(routes.W02),
  };

  const directory = screen === 'students';
  const { returnKey, academicYearId, classSectionId, studentId, focusId, from } = params;
  const action = directory ? from : screen;
  const known = action === 'W01' || action === 'W02';
  const id = directory ? focusId : studentId;
  const incoming = (directory ? focusId !== undefined || known : studentId !== undefined
    || academicYearId !== undefined || classSectionId !== undefined) || returnKey !== undefined;
  const contextual = incoming && !(known && !flags[action]);
  const origin = useRef<string | null>(null);
  if (contextual && !loading && origin.current === null) origin.current = scope;
  // Expiry limits new handoffs. It must not interrupt a report already in use.
  const prior = useMemo(() => {
    const entry = typeof returnKey === 'string' ? returns.get(returnKey) : undefined;
    return entry && entry.expires > Date.now() ? entry : undefined;
  }, [returnKey]);
  const badKey = returnKey !== undefined && (!prior || prior.scope !== scope
    || prior.action !== action || prior.screen !== screen || prior.selection?.studentId !== id
    || prior.selection?.academicYearId !== academicYearId || prior.selection?.classSectionId !== classSectionId);
  const invalid = contextual && (!known || !enabled[action] || origin.current !== scope || badKey
    || (params.schoolId !== undefined && params.schoolId !== String(schoolId))
    || (directory ? studentId !== undefined || params.view === 'archive' : focusId !== undefined)
    || (classSectionId !== undefined && !uuid(classSectionId))
    || (academicYearId !== undefined && !uuid(academicYearId))
    || (id === undefined ? !directory || !prior || !!academicYearId || !!classSectionId
      : !uuid(id) || (!academicYearId && !prior?.selection?.yearCode)));
  const selection = useMemo<Selection | undefined>(() =>
    !invalid && contextual && uuid(id) ? {
      ...prior?.selection, studentId: id,
      academicYearId: uuid(academicYearId) ? academicYearId : undefined,
      classSectionId: uuid(classSectionId) ? classSectionId : undefined,
    } : undefined, [contextual, invalid, id, academicYearId, classSectionId, prior]);

  const pending = useRef<string | null>(null);
  const reset = useCallback(() => {
    if (pending.current) returns.delete(pending.current);
    pending.current = null;
  }, []);
  useFocusEffect(reset);
  useEffect(() => reset, [reset, scope]);
  const push = (flow: Action, target?: Selection) => {
    if (!enabled[flow] || pending.current || (directory && !target)) return;
    const key = randomUUID();
    const destination = directory ? flow : 'students';
    pending.current = key;
    returns.set(key, { scope, screen: destination, action: flow, selection: target, expires: Date.now() + 5 * 60_000 });
    const query: Record<string, string> = { returnKey: key };
    if (!directory) query.from = flow;
    if (target) {
      query[directory ? 'studentId' : 'focusId'] = target.studentId;
      if (target.academicYearId) query.academicYearId = target.academicYearId;
      if (target.classSectionId) query.classSectionId = target.classSectionId;
    }
    router.push({ pathname: routes[destination], params: query });
  };
  return {
    enabled, identity, contextual, invalid, selection, push, loading,
    checkYear: (enabled.W01 || enabled.W02) && hasPermission('academics.view'),
    key: JSON.stringify([scope, contextual, id, academicYearId, classSectionId, returnKey]),
  };
}

export type StudentLinks = ReturnType<typeof useStudentLinks>;

// The list response omits class_section_id. Resolve it under students.view, and
// do not let a newer enrolment silently replace the one the user chose.
export async function readSelection(target: Selection, identity: StudentLinks['identity']) {
  const student = await StudentService.getById(target.studentId, { silent: true, transportIdentity: identity });
  const active = activeSelection(student);
  if (!active || active.studentId !== target.studentId || !uuid(active.classSectionId)
    || (target.academicYearId && active.academicYearId !== target.academicYearId)
    || (target.yearCode && active.yearCode !== target.yearCode)
    || (target.enrollmentId && active.enrollmentId !== target.enrollmentId)
    || (target.classSectionId && active.classSectionId !== target.classSectionId)) {
    throw new Error('Student or enrolment unavailable.');
  }
  return student;
}

export function UnavailableStudentLink() {
  const { theme } = useTheme();
  return <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <AdminHeader title="Student unavailable" showBackButton />
    <Text style={{ margin: 20, color: theme.colors.textSecondary }} accessibilityRole="alert">
      This selection is unavailable. Go back and select a student in the current school and year.
    </Text>
  </View>;
}

export function StudentsBanner({ links, action, target, dirty }: {
  links: StudentLinks; action: Action; target?: Selection; dirty: boolean;
}) {
  const { theme, isDark } = useTheme();
  if (links.contextual || !links.enabled[action]) return null;
  const open = () => links.push(action, target);
  const onPress = () => {
    if (!dirty) return open();
    alertCompat('Open Students?', 'Your current choices will stay here when you go back.', [
      { text: 'Stay', style: 'cancel' }, { text: 'Open Students', onPress: open },
    ]);
  };
  return <View style={[styles.banner, { backgroundColor: isDark ? '#1D2346' : '#EEF2FF' }]}>
    <Text style={[styles.message, { color: theme.colors.textSecondary }]}>
      {action === 'W01' ? 'You can also open a portfolio from Students → View portfolio. The roster stays here.'
        : 'Individual reports are also available in Students → Progress report. Class reports stay here.'}
    </Text>
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6}>
      <Text style={[styles.button, { color: isDark ? '#C7D2FE' : '#4338CA' }]}>Open Students</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, marginBottom: 10 },
  message: { flexGrow: 1, flexBasis: 190, fontSize: 13, lineHeight: 18 },
  button: { fontSize: 14, fontWeight: '700', paddingVertical: 6 },
});
