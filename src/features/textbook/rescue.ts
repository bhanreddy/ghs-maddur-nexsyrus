import * as Crypto from 'expo-crypto';
import type { TeachingContext } from './client';

type Session='morning'|'afternoon';
export type RescueState='candidate'|'conflict'|'checking'|'draft'|'approved'|'practised'|'review'|
  'passed'|'declined'|'dismissed'|'recovered'|'support';
type Independent={kind:'independent';tens:number;ones:number};
type Answer=Independent|{kind:'assisted';tens:number;ones:number}|{kind:'unanswered'|'skipped'};
type Question='pv52-v1'|'pv74-v1';
export type RescueItem={
  enrollmentId:string;displayName:string;rollNumber:number|string|null;
  id?:string;revision:number;token:string;state:RescueState;reason?:string|null;
  sources:{deliveryId:string;day:string;session:Session;period:number;pages?:string[]}[];
  returned?:{day:string;session:Session;manual:boolean};canConfirmReturn?:boolean;
  assessment?:Answer & {question:Question;correct:boolean|null}|null;practice?:string|null;
};
export type RescueResult=Pick<RescueItem,'displayName'|'rollNumber'|'enrollmentId'> & {
  id:string;state:'passed'|'recovered'|'support';assessedAt:string;recheckedAt:string|null;
};
export type RescueList={
  results?:RescueResult[];
  schoolDate:string;dayExpiresAt:string;downloadedAt:string;warning:string|null;items:RescueItem[];
};
export type Decision=
  | {action:'confirm'|'skip';deliveryIds:string[]}
  | {action:'return'|'decline'|'complete'|'dismiss'}
  | {action:'check';question:Question;answer:Answer}
  | {action:'edit'|'approve';practice:string}
  | {action:'recheck';answer:Independent};
export type RescueCommand=Decision & {
  class_section_id:string;subject_id:string;enrollmentId:string;token:string;revision:number;eventId:string;caseId?:string;
};
export type RescueReceipt={caseId:string;revision:number;eventId:string;state:RescueState};
export function command(context:TeachingContext,item:RescueItem,decision:Decision):RescueCommand {
  return {class_section_id:context.class_section_id,subject_id:context.subject_id,enrollmentId:item.enrollmentId,
    token:item.token,revision:item.revision,eventId:Crypto.randomUUID(),...(item.id ? {caseId:item.id}:{}),...decision};
}
export const questionNumbers={'pv52-v1':52,'pv74-v1':74};

// Provisional only. The server independently scores the versioned prompt before any approval.
export function project(item:RescueItem,request:RescueCommand):RescueItem {
  if (!item.id || item.id!==request.caseId || item.revision!==request.revision || item.token!==request.token ||
    item.enrollmentId!==request.enrollmentId) throw Error('Refresh the case before continuing.');
  const updated={...item,revision:item.revision+1};
  if (request.action==='edit' && item.state==='draft' && request.practice.trim() && request.practice.length<=500) {
    return {...updated,practice:request.practice.trim()};
  }
  if (request.action!=='check' || item.state!=='checking' || !item.returned) throw Error('This action requires a connection.');
  const {answer,question}=request;
  const number=questionNumbers[question];
  const correct=answer.kind==='independent' ? answer.tens===Math.floor(number/10)-1 && answer.ones===number%10+10 : null;
  const assessment={...answer,question,correct};
  if (correct===null) return {...updated,assessment};
  if (correct) return {...updated,assessment,state:'passed'};
  return {...updated,assessment,state:'draft',practice:'Use bundles to build '+number+
    '. Exchange one ten for ten ones. Ask the pupil to explain why the total stays the same.'};
}
