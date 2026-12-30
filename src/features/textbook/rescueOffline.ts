import { ClassroomApi, ClassroomOwner, revoked, sameContext, statusOf } from './classroom';
import type { TeachingContext } from './client';
import { ClockError, onAndroid, rescueRecords, syncDeliveries, syncVotes } from './offline';
import { project, RescueCommand, RescueItem, RescueList } from './rescue';

type Saved={context:TeachingContext;board?:RescueList;pending:RescueCommand[];issue?:string};
const valid=(board:RescueList)=>Date.now()<Date.parse(board.dayExpiresAt) && Date.now()>=Date.parse(board.downloadedAt)-60000;
const update=<R,>(owner:ClassroomOwner,fn:(rows:Saved[])=>{value:R;save?:Saved[]})=>rescueRecords<Saved,R>(owner,fn);
const match=(context:TeachingContext)=>(row:Saved)=>sameContext(row.context,context);

export function rescueContexts(owner:ClassroomOwner,keep?:(context:TeachingContext)=>boolean) {
  return update(owner,rows=>{
    let changed=false;
    const save=rows.flatMap(row=>{
      if (row.board && (!valid(row.board) || (keep && !keep(row.context)))) {
        changed=true;
        return row.pending.length ? [{...row,board:undefined}] : [];
      }
      return [row];
    });
    return {value:save.filter(r=>r.board).map(r=>r.context),save:changed ? save:undefined};
  });
}
export function savedRescue(owner:ClassroomOwner,context:TeachingContext) {
  return update(owner,rows=>{
    const current=rows.find(match(context));
    if (current?.board && !valid(current.board)) {
      current.board=undefined;
      return {value:current,save:rows};
    }
    return {value:current};
  });
}

export function queueRescue(owner:ClassroomOwner,context:TeachingContext,request:RescueCommand) {
  return update(owner,rows=>{
    const row=rows.find(match(context));
    if (!row?.board || !valid(row.board)) throw new ClockError();
    if (context.class_section_id!==request.class_section_id || context.subject_id!==request.subject_id) {
      throw Error('Wrong class or subject.');
    }
    const index=row.board.items.findIndex(i=>i.id===request.caseId);
    if (index<0) throw Error('Refresh the case.');
    row.board.items[index]=project(row.board.items[index],request);
    row.pending.push(request);
    return {value:row,save:rows};
  });
}

export class PendingEvidence extends Error {}

// A live server cannot see a correction still on this phone. Do not submit
// attendance from Rescue. The teacher reconciles it in the attendance screen.
export async function checkLocalEvidence(api:ClassroomApi,context:TeachingContext,item:RescueItem) {
  const marks=await api.pendingMarks?.() ?? [];
  const sessions=item.returned ? [...item.sources,item.returned] : item.sources;
  if (marks.some(mark=>mark.section===context.class_section_id &&
      sessions.some(s=>s.day===mark.day && s.session===mark.session))) {
    throw new PendingEvidence('Sync this class’s attendance in Manage Students, then refresh follow-ups.');
  }
  if (onAndroid()) {
    const deliveries=await syncDeliveries(api);
    const votes=await syncVotes(api,deliveries);
    if (votes.some(v=>sameContext(v.scope,context) && (v.state==='pending' || v.state==='review') &&
        item.sources.some(s=>s.day===v.schoolDate && s.period===v.period))) {
      throw new PendingEvidence('Resolve the pending class vote before continuing.');
    }
  }
}

const staleMessage='Attendance or evidence changed. Stale work was rejected. Review the refreshed list.';
const incoming=new Map<string,Promise<Saved>>();
async function reconcile(api:ClassroomApi,context:TeachingContext):Promise<Saved> {
  const {owner}=api;
  const deliveries=await syncDeliveries(api);
  const votes=await syncVotes(api,deliveries);
  if (deliveries.some(d=>sameContext(d.scope,context) && d.state==='pending') ||
      votes.some(v=>sameContext(v.scope,context) && (v.state==='pending' || v.state==='review'))) {
    throw new PendingEvidence('Resolve pending classroom evidence before reviewing follow-ups.');
  }
  const before=await savedRescue(owner,context);
  const rejected=new Set<string>();
  // Retain the original UUIDs until the server list is refreshed. A lost response,
  // process exit or failed secure write can safely replay the exact same events.
  try {
    for (const request of before?.pending ?? []) {
      if (!request.caseId || !['check','edit'].includes(request.action)) throw Error('Invalid offline action.');
      if (rejected.has(request.caseId)) continue;
      try {
        const receipt=await api.rescueAction(request);
        if (receipt.eventId!==request.eventId || receipt.caseId!==request.caseId ||
          receipt.revision!==request.revision+1) throw Error('Missing receipt.');
      } catch (e) {
        if (![400,409,422].includes(statusOf(e) ?? 0)) throw e;
        rejected.add(request.caseId);
      }
    }
    const board=await api.rescues(context);
    if (!valid(board) || Math.abs(Date.now()-Date.parse(board.downloadedAt))>60000) throw new ClockError();
    return await update(owner,rows=>{
      const latest=rows.find(match(context));
      if (latest?.pending.length!==(before?.pending.length) && latest?.pending.length) {
        throw Error('New offline work is waiting. Retry sync.');
      }
      const row:Saved={context,board,pending:[],issue:rejected.size ? staleMessage:latest?.issue};
      return {value:row,save:[...rows.filter(r=>!match(context)(r)),row]};
    });
  } catch (e) {
    if (revoked(e)) await rescueContexts(owner,c=>!sameContext(c,context));
    throw e;
  }
}
export async function refreshRescues(api:ClassroomApi,context:TeachingContext,offline:boolean):Promise<Saved> {
  if (!onAndroid()) {
    if (offline) throw Error('Reconnect to open follow-ups.');
    return {context,board:await api.rescues(context),pending:[]};
  }
  if (offline) return (await savedRescue(api.owner,context)) ?? {context,pending:[]};
  const key=JSON.stringify([api.owner,context.class_section_id,context.subject_id]);
  const task=incoming.get(key) ?? reconcile(api,context).finally(()=>incoming.delete(key));
  incoming.set(key,task);
  return task;
}
export function acknowledgeIssue(owner:ClassroomOwner,context:TeachingContext) {
  return update(owner,rows=>{
    const row=rows.find(match(context));
    if (row) row.issue=undefined;
    return {value:undefined,save:rows};
  });
}
export async function syncPendingRescues(api:ClassroomApi) {
  const pending=await update(api.owner,rows=>({value:rows.filter(row=>row.pending.length).map(row=>row.context)}));
  // One revoked class must not strand a different section's outbox.
  const results=await Promise.allSettled(pending.map(context=>refreshRescues(api,context,false)));
  if (results.some(result=>result.status==='rejected')) throw Error('Some follow-ups could not sync.');
}
