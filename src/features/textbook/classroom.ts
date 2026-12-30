import type { WeekTicket, WeekBody, WeekReceipt, DecisionBody, DecisionReceipt, Section } from './week';
import type { PilotReport } from './pilot';
import type { RescueCommand, RescueList, RescueReceipt } from './rescue';
import type { VoteKit, VoteRequest, VoteReceipt, Replay } from './vote';
import type { api } from '../../services/apiClient';
import type { PublishedPage, TeachingContext } from './client';

export type Unit = {
  unitId: string; bookId: string; versionId: string; title: string; bookTitle: string; edition: string; codes: string[];
};
export type Period = {
  grantId: string; slotId: string; period: number; startsAt: string; endsAt: string;
};
export type UnitPackage = {
  pilot?:boolean;
  vote?: VoteKit|null; schemaVersion: 1; context: TeachingContext;
  content: { unit: Unit; pages: PublishedPage[]; assignmentId: string; assignmentRevision: number };
  digest: string; checksum: string; schoolDate: string; timezone: string;
  downloadedAt: string; expiresAt: string; dayExpiresAt: string;
  periods: Period[]; preview: boolean;
  roster: { enrollmentId: string; rollNumber: string | number | null; displayName: string }[] | null;
};
export type Library = {
  pilotEnabled?:boolean; cardQaEnabled?:boolean;
  units: (Unit & {assignmentId:string; assignmentRevision:number})[];
  preview: boolean; rescueEnabled?:boolean; votesEnabled?:boolean; rosterAllowed: boolean; slots: Omit<Period,'grantId'>[]; schoolDate: string;
};

// Discard the saved copy if the school reassigned it or withdrew access to any day data.
export function stillAssigned(pack: UnitPackage, library: Library) {
  return !library.preview && library.units.some(u => sameUnit(u,pack.content.unit) &&
    u.versionId===pack.content.unit.versionId && u.assignmentId===pack.content.assignmentId &&
    u.assignmentRevision===pack.content.assignmentRevision) &&
    (!pack.roster || library.rosterAllowed) &&
    pack.periods.every(slot => library.schoolDate===pack.schoolDate && library.slots.some(current =>
      current.slotId===slot.slotId && current.period===slot.period && current.startsAt===slot.startsAt &&
      current.endsAt===slot.endsAt));
}
export type Selection = { code: string; activityId: string };
export type Confirmation = {
  grantId: string; eventId: string; confirmedAt: string; digest: string; activities: Selection[];
};
export type Receipt = { deliveryId: string; eventId: string; synchronizedAt: string; confirmedAt: string };
export type HistoryItem = Receipt & {
  schoolDate: string; period: number; activities: { page: PublishedPage['page']; activity: { title: string } }[];
};
export type ClassroomOwner = {
  schoolId: number; authUserId: string; contextId: string | null; role: string;
};

const rescues = '/curriculum/lesson-rescues';
const votes = '/curriculum/class-votes';
const packages = '/curriculum/published/page-links/packages';
const deliveries = '/curriculum/textbook-deliveries';
const query = ({class_section_id, subject_id}: TeachingContext) => ({ class_section_id, subject_id });
export const sameContext = (a: TeachingContext, b: TeachingContext) =>
  a.class_section_id === b.class_section_id && a.subject_id === b.subject_id;
export const sameUnit = (a: Unit, b: Unit) => a.bookId === b.bookId && a.unitId === b.unitId;
export const statusOf = (e: unknown) => (e as { statusCode?: number })?.statusCode;
export const revoked = (e: unknown) => [401,403,404].includes(statusOf(e) ?? 0);

type PendingMarks=()=>Promise<{section:string;day:string;session:string}[]>;
export function classroomApi(transport: Pick<typeof api,'get'|'post'>, owner: ClassroomOwner, pendingMarks?:PendingMarks) {
  const options = { silent: true, transportIdentity: {authUserId:owner.authUserId,contextId:owner.contextId} };
  return {
    owner,...(pendingMarks ? {pendingMarks}:{}),
    openWeek: (body:Section & {deliveryId:string}) => transport.post<WeekTicket>(votes+'/pilot/open',body,options),
    reviewWeek: (body:WeekBody) => transport.post<WeekReceipt>(votes+'/pilot/review',body,options),
    decidePilot: (body:DecisionBody) => transport.post<DecisionReceipt>(votes+'/pilot/decision',body,options),
    pilot: (context: TeachingContext) => transport.get<PilotReport>(votes+'/pilot',query(context),options),
    list: (context: TeachingContext) => transport.get<Library>(packages,query(context),options),
    download: (context: TeachingContext, unit: Unit) =>
      transport.get<UnitPackage>(`${packages}/${unit.unitId}`,{...query(context),book_id:unit.bookId},options),
    history: (context: TeachingContext, offset=0) =>
      transport.get<{items:HistoryItem[]; nextOffset:number|null; votesEnabled?:boolean}>(deliveries,{...query(context),offset},options),
    rescues: (context:TeachingContext) => transport.get<RescueList>(rescues,query(context),options),
    rescueAction: (body:RescueCommand) => transport.post<RescueReceipt>(rescues+'/actions',body,options),
    vote: (body:VoteRequest) => transport.post<VoteReceipt>(votes,body,options),
    replay: (deliveryId:string,detail=false) => transport.get<Replay>(votes,detail?{deliveryId,detail:'1'}:{deliveryId},options),
    confirm: (body: Confirmation) => transport.post<Receipt>(deliveries,body,options),
  };
}
export type ClassroomApi = ReturnType<typeof classroomApi>;
