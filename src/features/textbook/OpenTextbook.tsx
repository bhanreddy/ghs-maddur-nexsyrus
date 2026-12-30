import React, { useMemo, useSyncExternalStore } from 'react';
import { classroomApi } from './classroom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { getStaffPortalSession, subscribeToStaffPortalSession } from '../../services/staffPortalSession';
import { attendanceOfflineQueue } from '../../services/attendanceOfflineQueue';
import { api } from '../../services/apiClient';
import { createTextbookClient } from './client';
import { TextbookLookup } from './TextbookLookup';

const client = createTextbookClient(api.get);

export function OpenTextbook({ section, subject }: { section?: string; subject?: string }) {
  const { user, schoolId, role, session } = useAuth();
  const {staffId}=useSyncExternalStore(subscribeToStaffPortalSession,getStaffPortalSession,getStaffPortalSession);
  const { isDark } = useTheme();
  const authUserId = session?.supabaseSession?.user?.id ?? user?.userId ?? user?.id;
  const contextId = user?.portalContexts?.activeContextId ?? null;
  // The attendance queue is keyed by the signed-in staff identity, which
  // can differ from the Supabase identity used to protect textbook storage.
  const attendanceOwner=user?.id || 'staff';
  const classroom = useMemo(() => !staffId && schoolId && authUserId && role
    ? classroomApi(api, {schoolId,authUserId,contextId,role},async()=> {
      const queue=await attendanceOfflineQueue.readQueue(attendanceOwner);
      return queue.map(({payload})=>({section:payload.class_section_id,day:payload.date,session:payload.session}));
    }) : undefined, [schoolId,authUserId,contextId,role,staffId,attendanceOwner]);
  if (schoolId !== 1 || !user || !authUserId || Number(user.schoolId) !== schoolId) return null;
  return <TextbookLookup key={`${schoolId}:${authUserId}:${role}:${staffId}:${contextId}:${section}:${subject}`}
    client={client} classroom={classroom} dark={isDark} preferredSection={section} preferredSubject={subject} />;
}
