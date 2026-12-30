import { measurements } from './pilot';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { secureDeviceRecord } from '../../services/secureTokenStore';
import type { Draft, VoteRecord, VoteTarget, VoteReceipt } from './vote';
import type { TeachingContext } from './client';
import { ClassroomApi, ClassroomOwner, Confirmation, Period, Receipt, sameContext, sameUnit, Selection, statusOf, UnitPackage } from './classroom';

export const MAX_PACK_BYTES = 256 * 1024;
export const bytesOf = (data: unknown) => new TextEncoder().encode(JSON.stringify(data)).byteLength;
export const onAndroid = () => Platform.OS === 'android';
export type Delivery = {
  request: Confirmation; scope: TeachingContext; schoolDate: string; period: number;
  state: 'pending' | 'review' | 'synced'; receipt?: Receipt; reason?: string;
};
const hash = (data: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,data);
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]]));
  });
}
export class ClockError extends Error {
  constructor() { super('Check your device date and time, then refresh the unit.'); }
}
export async function verifyPackage(pack: UnitPackage, context: TeachingContext, now = Date.now()) {
  const {checksum,...payload} = pack;
  if (!(Math.abs(now-Date.parse(pack.downloadedAt))<=60000)) throw new ClockError();
  if (pack.schemaVersion !== 1 || !sameContext(context,pack.context) || !pack.content.pages.length ||
      !(Date.parse(pack.expiresAt)>now) || !Number.isFinite(Date.parse(pack.dayExpiresAt)) ||
      await hash(canonical(payload)) !== checksum || await hash(canonical(pack.content)) !== pack.digest) {
    throw new Error('Package verification failed. Download again.');
  }
}

export function currentPack(pack: UnitPackage, now = Date.now()): UnitPackage | undefined {
  if (!(now < Date.parse(pack.expiresAt)) || now < Date.parse(pack.downloadedAt)-60000) return;
  if (now < Date.parse(pack.dayExpiresAt)) return pack;
  return { ...pack, periods: [], roster: null };
}

// Serialize read/modify/write operations. Delivery receipts have independent storage so
// removing textbooks or changing a unit cannot discard unsent confirmations.
let operations = Promise.resolve();
function serialize<T>(fn: () => Promise<T>) {
  const task = operations.then(fn);
  operations = task.then(() => {}, () => {});
  return task;
}
type RecordKind='packs'|'events'|'votes'|'rescues'|'week';
async function record(owner: ClassroomOwner, kind: RecordKind) {
  if (!onAndroid() || owner.schoolId !== 1 || !owner.authUserId) throw new Error('Android account required.');
  const id = await hash(canonical(owner));
  return secureDeviceRecord('nexmaxx_v1_' + id + '_' + kind);
}
async function read<T>(owner: ClassroomOwner, kind: RecordKind): Promise<T[]> {
  const raw = await (await record(owner,kind)).read();
  const items = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(items)) throw new Error('Could not read secure classroom data.');
  return items;
}
async function write(owner: ClassroomOwner, kind: RecordKind, items: unknown[]) {
  const destination = await record(owner,kind);
  if (!items.length) await destination.remove();
  else await destination.write(JSON.stringify(items));
}

// Rescue snapshots and their outbox commit as one encrypted record, independently
// of downloads. Keep read/modify/write atomic without taking a lock during network I/O.
export function rescueRecords<T,R>(owner:ClassroomOwner,change:(rows:T[])=>{value:R;save?:T[]}) {
  return changeRecords(owner,'rescues',change);
}
export function changeRecords<T,R>(owner:ClassroomOwner,kind:'rescues'|'week',change:(rows:T[])=>{value:R;save?:T[]}) {
  return serialize(async()=>{
    const {value,save}=change(await read<T>(owner,kind));
    if (save) await write(owner,kind,save);
    return value;
  });
}

async function validDownloads(owner: ClassroomOwner) {
  const saved = await read<UnitPackage>(owner,'packs');
  // A temporary clock rollback must not erase the last verified download.
  // Hide it from readers until the clock catches up, and still enforce revocations.
  const now = Date.now();
  const valid = saved.map(p => currentPack(p,Math.max(now,Date.parse(p.downloadedAt))))
    .filter((p): p is UnitPackage => !!p);
  // Expired roster and period data are physically removed on the next read.
  if (saved.length !== valid.length || saved.some(p => Date.now()>=Date.parse(p.dayExpiresAt) && (p.roster || p.periods.length))) {
    await write(owner,'packs',valid);
  }
  return valid;
}
export function downloads(owner: ClassroomOwner) {
  return serialize(async () => (await validDownloads(owner)).filter(p=>!!currentPack(p)));
}
export function retainDownloads(owner: ClassroomOwner, keep: (p: UnitPackage) => boolean) {
  return serialize(async () => {
    const current = await validDownloads(owner);
    const kept = current.filter(keep);
    if (kept.length !== current.length) await write(owner,'packs',kept);
    return kept.filter(p=>!!currentPack(p));
  });
}
export function saveDownload(owner: ClassroomOwner, pack: UnitPackage, scope: TeachingContext) {
  return serialize(async () => {
    await verifyPackage(pack,scope);
    if (pack.preview) throw new Error('Preview only.');
    const current = await validDownloads(owner);
    const updated = [...current.filter(p => !sameContext(p.context,scope) || !sameUnit(p.content.unit,pack.content.unit)),pack];
    if (bytesOf(updated)>MAX_PACK_BYTES) throw new Error('Offline library full. Remove a unit and retry.');
    await write(owner,'packs',updated);
    return updated;
  });
}
export const delivered = (owner: ClassroomOwner) => serialize(() => read<Delivery>(owner,'events'));

export function enqueueDelivery(owner: ClassroomOwner, pack: UnitPackage, slot: Period, activities: Selection[]) {
  return serialize(async () => {
    const now = Date.now();
    const active = currentPack(pack,now);
    if (now<Date.parse(pack.downloadedAt)) throw new ClockError();
    const granted = active?.periods.find(p => p.grantId===slot.grantId);
    const distinct = new Set(activities.map(ref=>ref.code+':'+ref.activityId));
    if (!active || active.preview || !granted || granted.period!==slot.period ||
        !(now>=Date.parse(granted.startsAt)) || !activities.length || activities.length>100 ||
        distinct.size!==activities.length || !activities.every(ref =>
          pack.content.pages.some(page => page.page.code===ref.code && page.activities.some(a => a.id===ref.activityId)))) {
      throw new Error('Check today’s period and selected activities.');
    }
    const events = await read<Delivery>(owner,'events');
    if (events.some(e => e.scope.class_section_id===pack.context.class_section_id &&
        e.schoolDate===pack.schoolDate && e.period===slot.period)) throw new Error('This period already has a confirmation.');
    const event: Delivery = {
      request: { grantId:slot.grantId, eventId:Crypto.randomUUID(), confirmedAt:new Date(now).toISOString(), digest:pack.digest,activities },
      scope:pack.context, schoolDate:pack.schoolDate, period:slot.period, state:'pending',
    };
    const updated = [...events,event];
    await write(owner,'events',updated);
    return updated;
  });
}

const syncing = new Map<string,Promise<Delivery[]>>();
export function syncDeliveries(api: ClassroomApi) {
  const id = canonical(api.owner);
  const running = syncing.get(id);
  if (running) return running;
  const task = flush(api).finally(() => syncing.delete(id));
  syncing.set(id,task);
  return task;
}
async function flush(api: ClassroomApi) {
  // No network operation holds a storage lock.
  const tried = new Set<string>();
  for (;;) {
    const events = await delivered(api.owner);
    const next = events.find(e => e.state==='pending' && !tried.has(e.request.eventId));
    if (!next) return events;
    tried.add(next.request.eventId);
    let update: Partial<Delivery>;
    try {
      const receipt = await api.confirm(next.request);
      if (receipt.eventId!==next.request.eventId || !receipt.deliveryId) throw new Error('Invalid receipt.');
      update = {state:'synced',receipt};
    } catch (error) {
      const status = statusOf(error);
      if (!status || ![400,403,404,409,422].includes(status)) return events;
      update = {state:'review',reason:status===403 ? 'Access changed' : 'Check the period, assignment and edition'};
    }
    await serialize(async () => {
      const latest = await read<Delivery>(api.owner,'events');
      const item = latest.find(e => e.request.eventId===next.request.eventId);
      if (item) Object.assign(item,update);
      await write(api.owner,'events',latest.filter(e => e.state!=='synced' || e.schoolDate===next.schoolDate));
    });
  }
}


// Names and roll numbers live only in the day-limited unit. Persist IDs, answers
// and review metadata separately, so a unit refresh cannot lose an approved batch.
async function readVotes(owner:ClassroomOwner) {
  const rows=await read<VoteRecord>(owner,'votes');
  const kept=rows.filter(row=>row.state==='pending' || row.state==='review' || Date.parse(row.expiresAt)>Date.now());
  if (rows.length!==kept.length) await write(owner,'votes',kept);
  return kept;
}
export const savedVotes=(owner:ClassroomOwner)=>serialize(()=>readVotes(owner));

export function saveVote(owner:ClassroomOwner,target:VoteTarget,draft:Draft,confirm=false) {
  return serialize(async()=>{
    const {deliveryEventId,scope,period,schoolDate,expiresAt}=target;
    const rows=await readVotes(owner);
    const current=rows.find(r=>r.deliveryEventId===deliveryEventId);
    const ids=new Set(draft.responses.map(r=>r.enrollmentId));
    const now=Date.now();
    if (now>=Date.parse(expiresAt) || now<Date.parse(target.confirmedAt) ||
        target.kit.digest!==draft.itemDigest || target.roster.length!==draft.responses.length ||
        !target.roster.every(p=>ids.has(p.enrollmentId)) || current?.state==='pending' ||
        (current?.state==='synced' && current.receipt.revision>draft.baseRevision) ||
        (current?.state==='draft' && current.draft.baseRevision>draft.baseRevision)) {
      throw Error('Reopen the vote and check the roster, period and revision.');
    }
    const meta={deliveryEventId,scope,period,schoolDate,expiresAt};
    let next:VoteRecord={...meta,state:'draft',draft};
    if (confirm) {
      if (draft.step!=='review' || !draft.discussion) throw Error('Review both rounds first.');
      if (draft.trial && (!target.pilot || draft.baseRevision)) throw Error('Pilot unavailable.');
      next={...meta,state:'pending',request:{deliveryEventId,eventId:Crypto.randomUUID(),
        ...(draft.trial ? {pilot:measurements(draft.trial)} : {}),
        baseRevision:draft.baseRevision,reviewed:true,reviewedAt:new Date(now).toISOString(),
        discussion:draft.discussion,itemDigest:draft.itemDigest,responses:draft.responses}};
    }
    const updated=[...rows.filter(r=>r.deliveryEventId!==deliveryEventId),next];
    await write(owner,'votes',updated);
    return updated;
  });
}

const uploading=new Map<string,Promise<VoteRecord[]>>();
export function syncVotes(api:ClassroomApi,deliveries:Delivery[]) {
  const id=canonical(api.owner);
  const running=uploading.get(id);
  if (running) return running;
  const task=flushVotes(api,deliveries).finally(()=>uploading.delete(id));
  uploading.set(id,task);
  return task;
}
async function flushVotes(api:ClassroomApi,deliveries:Delivery[]) {
  for (const entry of await savedVotes(api.owner)) {
    if (entry.state!=='pending') continue;
    const {deliveryEventId,request}=entry;
    const parent=deliveries.find(e=>e.request.eventId===deliveryEventId);
    if (parent?.state==='pending') continue;
    let receipt:VoteReceipt|undefined;
    if (parent?.state!=='review') {
      try {
        const result=await api.vote(request);
        if (result.eventId!==request.eventId || !result.deliveryId ||
            (parent?.receipt && parent.receipt.deliveryId!==result.deliveryId) ||
            result.revision!==request.baseRevision+1) continue;
        receipt=result;
      } catch (error) {
        // Network, authentication recovery and transient outages retain the original UUID.
        if (![400,403,409,422].includes(statusOf(error) ?? 0)) continue;
      }
    }
    await serialize(async()=>{
      const rows=await readVotes(api.owner);
      const index=rows.findIndex(row=>row.state==='pending' && row.request.eventId===request.eventId);
      if (index<0) return;
      const {scope,schoolDate,period,expiresAt}=entry;
      rows[index]=receipt ? {state:'synced',deliveryEventId,scope,schoolDate,period,expiresAt,receipt}
        : {...entry,state:'review'};
      await write(api.owner,'votes',rows);
    });
  }
  return savedVotes(api.owner);
}
