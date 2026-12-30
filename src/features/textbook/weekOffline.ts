import * as Crypto from 'expo-crypto';
import { ClassroomApi, ClassroomOwner, statusOf } from './classroom';
import type { TeachingContext } from './client';
import { changeRecords } from './offline';
import { section, WeekAnswer, WeekBody, WeekTicket } from './week';

export type WeekDraft={context:TeachingContext;ticket:WeekTicket;answers:WeekAnswer[];unseen:boolean|null};
export type WeekRecord={state:'draft';draft:WeekDraft} |
  {state:'pending'|'review';context:TeachingContext;due:string;request:WeekBody};
export const weekContext=(r:WeekRecord)=>r.state==='draft'?r.draft.context:r.context;
export const weekId=(r:WeekRecord)=>r.state==='draft'?r.draft.ticket.deliveryId:r.request.deliveryId;
export function startWeek(context:TeachingContext,ticket:WeekTicket):WeekDraft {
  return {context,ticket,answers:ticket.responses ?? ticket.roster.map(({enrollmentId})=>({enrollmentId,value:'unanswered'})),
    unseen:ticket.unseen};
}
function checkTime(ticket:WeekTicket) {
  if (Date.now()<Date.parse(ticket.issuedAt)-60000 || Date.now()>=Date.parse(ticket.expiresAt)) throw Error('Expired check');
}
export function weekRequest(draft:WeekDraft):WeekBody {
  const {ticket,context,answers,unseen}=draft;
  checkTime(ticket);
  if (unseen===null) throw Error('Verify the question before confirming');
  return {...section(context),deliveryId:ticket.deliveryId,checkId:ticket.checkId,baseRevision:ticket.baseRevision,
    reviewed:true,eventId:Crypto.randomUUID(),reviewedAt:new Date().toISOString(),unseen,responses:answers};
}

// Keep the roster only in a day-limited draft. A confirmed upload needs IDs and values only.
export function weekRecords(owner:ClassroomOwner,allowed?:(context:TeachingContext)=>boolean) {
  return changeRecords<WeekRecord,WeekRecord[]>(owner,'week',rows=>{
    const kept=rows.filter(r=>r.state==='pending' || ((!allowed || allowed(weekContext(r))) &&
      (r.state!=='draft' || Date.parse(r.draft.ticket.expiresAt)>Date.now())));
    return {value:kept.filter(r=>r.state!=='draft' || Date.parse(r.draft.ticket.issuedAt)<=Date.now()+60000),
      save:kept.length===rows.length?undefined:kept};
  });
}
export function saveWeek(owner:ClassroomOwner,draft:WeekDraft,confirm=false) {
  const {ticket,context}=draft;
  return changeRecords<WeekRecord,WeekRecord[]>(owner,'week',rows=>{
    checkTime(ticket);
    const existing=rows.find(r=>weekId(r)===ticket.deliveryId);
    if (existing?.state==='pending' || (existing?.state==='draft' &&
        existing.draft.ticket.baseRevision>ticket.baseRevision)) throw Error('Review in progress');
    const record:WeekRecord=confirm ? {state:'pending',context,due:ticket.due,request:weekRequest(draft)}:{state:'draft',draft};
    const save=[...rows.filter(r=>weekId(r)!==ticket.deliveryId),record];
    return {value:save,save};
  });
}
const uploading=new Map<string,Promise<WeekRecord[]>>();
export function syncWeeks(api:ClassroomApi) {
  const key=JSON.stringify(api.owner);
  const running=uploading.get(key);
  if (running) return running;
  const task=flush(api).finally(()=>uploading.delete(key));
  uploading.set(key,task);
  return task;
}
async function flush(api:ClassroomApi) {
  for (const row of await weekRecords(api.owner)) {
    if (row.state!=='pending') continue;
    const {request}=row;
    let rejected=false;
    try {
      const receipt=await api.reviewWeek(request);
      if (receipt.eventId!==request.eventId || receipt.checkId!==request.checkId ||
          receipt.revision!==request.baseRevision+1) continue;
    } catch (e) {
      if (![400,403,409,422].includes(statusOf(e) ?? 0)) continue;
      rejected=true;
    }
    await changeRecords<WeekRecord,void>(api.owner,'week',rows=>{
      const save=rows.filter(r=>r.state!=='pending' || r.request.eventId!==request.eventId);
      if (rejected && save.length<rows.length) save.push({...row,state:'review'});
      return {value:undefined,save};
    });
  }
  return weekRecords(api.owner);
}
