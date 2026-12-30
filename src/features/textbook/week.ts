import type { TeachingContext } from './client';
import type { Pupil } from './vote';

export type Section=Pick<TeachingContext,'class_section_id'|'subject_id'>;
export type WeekValue=number|'absent'|'unread'|'unanswered'|'assisted';
export type WeekOutcome={value:WeekValue;unseen:boolean;correct:boolean|null};
export const weekLabels={unanswered:'No answer',unread:'Unread',assisted:'With help',absent:'Absent'};
export function weekFeedback(outcome:WeekOutcome) {
  const {value,unseen,correct}=outcome;
  if (!unseen) return 'Week check · Previously seen or unverified. Repeat with a new question.';
  if (typeof value!=='number') return 'Week check · '+weekLabels[value]+' · Collect independent evidence';
  return 'Week check · '+value+(correct?' · Correct independently':' · Revisit regrouping');
}
export type WeekAnswer={enrollmentId:string;value:WeekValue};
export type WeekTicket={deliveryId:string;checkId:string;due:string;issuedAt:string;expiresAt:string;
  question:string;version:number;roster:Pupil[];baseRevision:number;responses:WeekAnswer[]|null;unseen:boolean|null};
export type WeekBody=Section & {deliveryId:string;checkId:string;baseRevision:number;eventId:string;reviewed:true;
  reviewedAt:string;unseen:boolean;responses:WeekAnswer[]};
export type WeekSummary={matched:number;firstCorrect:number;freshCorrect:number;weekCorrect:number;remainingWrong:number;
  stillWrong:number;newErrors:number;recovered:number;independent:number;wrong:number;absent:number;unanswered:number;
  unread:number;assisted:number;outsideRoster:number;missing:number;unseen:boolean;itemVersion:number};
export type WeekReceipt={eventId:string;checkId:string;revision:number;summary:WeekSummary};
export type WeekResult={status:'scheduled'|'due'|'missed'|'confirmed'|'incomplete'|'changed';due:string;
  revision:number;summary:WeekSummary|null;deliveryId?:string};
export const checks={
  field:'Both sections ran in a real classroom',
  records:'No duplicate attempts or stale catch-up messages',
  access:'Other schools and unassigned staff were denied access',
  privacy:'No classroom images were stored or sent',
  phone:'Restart, account switching and attendance edits passed on the pilot phone',
};
export const outcomes={expand:'Expand',repeat:'Repeat',stop:'Stop'};
export type Decision={eventId:string;outcome:keyof typeof outcomes;checks:Record<keyof typeof checks,boolean>};
export type DecisionBody=Decision & Section & {group:string;evidence:string;baseRevision:number};
export type DecisionReceipt=Decision & {revision:number;decidedAt:string};
export type DecisionReview={group:string;evidence:string;canDecide:boolean;revision:number;latest:DecisionReceipt|null;
  validSections:number;timingIssues:number;stale:boolean};
export const section=({class_section_id,subject_id}:TeachingContext)=>({class_section_id,subject_id});
