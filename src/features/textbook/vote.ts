import type { WeekOutcome } from './week';
import type { Metrics, PilotInput, Trial } from './pilot';
import type { TeachingContext } from './client';
import type { UnitPackage } from './classroom';
import type { Delivery } from './offline';

export const letters=['A','B','C','D'] as const;
export type Choice = typeof letters[number];
export type Round = 'first'|'fresh';
export type Step = Round|'discussion'|'review';
export type Discussion = 'exchange'|'compare'|'teacher';
export type Item = {
  id:string; version:number; code:string; pageNumber:string; edition:string; activityId:string;
  activityRevision:number; skillId:string; skillTitle:string; question:string; options:number[];
};
export type VoteKit = Record<Round,Item> & {digest:string; prompts:Record<Discussion,string>};
export type Pupil = NonNullable<UnitPackage['roster']>[number];
export type Cell = {
  value:Choice|'unanswered'|'unread'|'absent'; help:'independent'|'assisted'|null; capturedAt:string;
};
export type VoteRow = {enrollmentId:string;first:Cell;fresh:Cell};
type Tally=Record<Choice,number> & {answered:number; correct:number; assisted:number; unread:number; unanswered:number};
export type VoteSummary={
  pilot?:Metrics;
  enrolled:number;present:number;absent:number;incomplete:number;first:Tally;fresh:Tally;
  matched:number;firstCorrect:number;freshCorrect:number;bothRight:number;improved:number;regressed:number;
  bothWrong:number;independentPairs:number;independentFirstCorrect:number;independentFreshCorrect:number;
  missedFresh:number;skillId:string;skillTitle:string;
};
export type VoteRequest={
  pilot?:PilotInput;
  deliveryEventId:string;eventId:string;baseRevision:number;itemDigest:string;reviewed:true;
  reviewedAt:string;discussion:Discussion;responses:VoteRow[];
};
export type VoteReceipt={
  deliveryId:string;eventId:string;revision:number;reviewedAt:string;synchronizedAt:string;summary:VoteSummary;
};
export type Replay={
  review:(VoteReceipt & {items:VoteKit;discussion:Discussion})|null;canEdit?:boolean;
  detail?:{week?:Record<string,WeekOutcome>;roster:Pupil[];outcomes:Record<string,Record<Round,boolean|null>>;responses:VoteRow[];deliveryEventId:string;confirmedAt:string;syncUntil:string};
};
export type Draft = {
  trial?:Trial;
  baseRevision:number;itemDigest:string;step:Step;discussion?:Discussion;responses:VoteRow[];
};
export type VoteTarget = {
  pilot?:boolean;
  deliveryEventId:string;scope:TeachingContext;period:number;schoolDate:string;
  confirmedAt:string;expiresAt:string;kit:VoteKit;roster:Pupil[];
};
export type VoteRecord = Pick<VoteTarget,'deliveryEventId'|'scope'|'period'|'schoolDate'|'expiresAt'> & (
  {state:'draft';draft:Draft} | {state:'pending'|'review';request:VoteRequest} | {state:'synced';receipt:VoteReceipt}
);

export function voteTarget(pack:UnitPackage, delivery:Delivery):VoteTarget|undefined {
  const kit=pack.vote;
  if (!kit || pack.preview || !pack.roster?.length || delivery.state==='review' ||
      delivery.request.digest!==pack.digest || delivery.schoolDate!==pack.schoolDate ||
      delivery.scope.class_section_id!==pack.context.class_section_id || delivery.scope.subject_id!==pack.context.subject_id ||
      !pack.periods.some(p=>p.grantId===delivery.request.grantId) || Date.now()>=Date.parse(pack.dayExpiresAt) ||
      ![kit.first,kit.fresh].every(item=>delivery.request.activities.some(ref=>
        ref.activityId===item.activityId && ref.code===item.code))) return;
  return {kit,pilot:pack.pilot,roster:pack.roster,scope:pack.context,deliveryEventId:delivery.request.eventId,
    period:delivery.period,schoolDate:delivery.schoolDate,confirmedAt:delivery.request.confirmedAt,expiresAt:pack.dayExpiresAt};
}
function cell(value:Cell['value'],capturedAt:string):Cell {
  return {value,help:value.length===1?'independent':null,capturedAt};
}
export function startVote(target:VoteTarget):Draft {
  const time=new Date().toISOString();
  return {baseRevision:0,itemDigest:target.kit.digest,step:'first',responses:target.roster.map(({enrollmentId})=>
    ({enrollmentId,first:cell('unanswered',time),fresh:cell('unanswered',time)}))};
}
// Join by enrollment, never by the roll number or the position in the list.
export function refreshDraft(target:VoteTarget,prior:Draft):Draft {
  if (prior.itemDigest!==target.kit.digest || prior.baseRevision!==0) throw Error('Review the original questions.');
  const previous=new Map(prior.responses.map(row=>[row.enrollmentId,row]));
  const blank=startVote(target);
  const ids=new Set(target.roster.map(row=>row.enrollmentId));
  const trial=prior.trial && {...prior.trial,interrupted:true,since:null,
    observations:prior.trial.observations.filter(o=>ids.has(o.enrollmentId))};
  return {...blank,trial,responses:blank.responses.map(row=>previous.get(row.enrollmentId) ?? row)};
}

export function mark(row:VoteRow,round:Round,value:Cell['value']|'help'):VoteRow {
  const time=new Date().toISOString();
  if (value==='help') {
    const old=row[round];
    if (!old.help) return row;
    return {...row,[round]:{...old,help:old.help==='assisted'?'independent':'assisted',capturedAt:time}};
  }
  if (value==='absent' || row.first.value==='absent') {
    const status=row.first.value==='absent'?'unanswered':'absent';
    return {...row,first:cell(status,time),fresh:cell(status,time)};
  }
  const changed=cell(value,time);
  if (changed.help && row[round].help==='assisted') changed.help='assisted';
  return {...row,[round]:changed};
}

export function tally(rows:VoteRow[],round:Round) {
  const counts={answered:0,assisted:0,unread:0,unanswered:0,absent:0,A:0,B:0,C:0,D:0};
  for (const row of rows) {
    const current=row[round];
    counts[current.value]++;
    if (current.help) counts.answered++;
    if (current.help==='assisted') counts.assisted++;
  }
  return counts;
}

export function followUp(row:VoteRow,kit:VoteKit,outcome?:Record<Round,boolean|null>) {
  if (row.first.value==='absent') return 'Absent from lesson';
  const status=(round:Round)=>{
    const answer=row[round];
    if (!answer.help) return answer.value==='unread'?'unread':'no response';
    const value=kit[round].options[letters.indexOf(answer.value as Choice)];
    const score=outcome?.[round];
    const verdict=score===true?' correct':score===false?' incorrect':'';
    return `${value}${verdict}${answer.help==='assisted'?' with help':''}`;
  };
  const detail=`${status('first')} → ${status('fresh')}`;
  if (!row.fresh.help || !row.first.help) return detail+' · Collect missing evidence';
  if (outcome?.fresh==null) return detail+' · Verify evidence';
  if (outcome.fresh===false) return detail+' · Check regrouping';
  if (row.fresh.help==='assisted') return detail+' · Recheck independently';
  return detail+' · Recheck later';
}
