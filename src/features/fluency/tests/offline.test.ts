import {createLocalStore,hasOfflineLease,type Storage} from '../application/localStore';
import type {Scope,SavedResult} from '../application/contracts';
import {CONFIG} from '../core/config';
import {tapReport} from '../core/tap';
import {sourceDrills} from '../core/drills';
const scope:Scope={accountId:'a',authUserId:'auth-a',schoolId:1,childId:'child-a',contextId:'context-a'};
function fixture(){const data=new Map<string,string>();let current:Scope|null=scope;
  const storage:Storage={getItem:async key=>data.get(key)??null,setItem:async(key,value)=>{data.set(key,value);},removeItem:async key=>{data.delete(key);}};
  return {storage,data,current:()=>current,switch:(value:Scope|null)=>{current=value;}};
}
const result:SavedResult={clientSessionId:'s',mode:'tap',grade:'C3',configVersion:CONFIG.version,contentId:null,contentVersion:null,engineVersion:'parent',modelVersion:'none',capabilityProfile:'tap-1',consentId:null,startedAt:'2026-11-15T10:00:00Z',endedAt:'2026-11-15T10:01:00Z',metrics:tapReport({total:10,cursor:6,elapsedMs:30000,omissions:1,repetitions:2},CONFIG)};
test('Tap-along exposes parent-reported metrics only',()=>{expect(Object.keys(result.metrics).sort()).toEqual(['parentOmissions','parentProgress','parentRepetitions','readingElapsed']);expect(result.metrics.parentProgress.value).toBe(60);expect(Object.values(result.metrics).every(m=>m.quality==='tap')).toBe(true);});
test('source exercises preserve the source and parent provenance',()=>{expect(sourceDrills('The cat sleeps. The dog runs.',[1],CONFIG,'parent-marked')).toEqual([{index:1,word:'cat',sentence:'The cat sleeps',evidence:'parent-marked'}]);});
test('device persistence is scoped by account, school and child',async()=>{
  const f=fixture(),a=createLocalStore(f.storage,scope,f.current);await a.update(s=>({...s,history:[result]}));
  f.switch({...scope,childId:'other'});const b=createLocalStore(f.storage,{...scope,childId:'other'},f.current);
  expect((await b.read()).history).toEqual([]);await expect(a.read()).rejects.toThrow('changed');
});
test('account switch before sync transmits nothing',async()=>{
  const f=fixture(),store=createLocalStore(f.storage,scope,f.current);await store.enqueue({id:'q',kind:'session',payload:result});
  f.switch({...scope,accountId:'other'});const send=jest.fn();await expect(store.sync(send)).rejects.toThrow('changed');expect(send).not.toHaveBeenCalled();
});
test('restart preserves stable idempotency and failed uploads stay queued',async()=>{
  const f=fixture(),a=createLocalStore(f.storage,scope,f.current);await a.enqueue({id:'q',kind:'session',payload:result});
  const b=createLocalStore(f.storage,scope,f.current);await expect(b.sync(async()=>{throw new Error('offline');})).rejects.toThrow('offline');
  expect((await b.read()).queue[0].payload).toEqual(result);const send=jest.fn(async(_mutation:import('../application/contracts').Mutation)=>{});await b.sync(send);expect(send.mock.calls[0][0].payload).toMatchObject({clientSessionId:'s'});expect((await b.read()).queue).toEqual([]);
});
test('queued deletion replaces an unsent result and removes local history',async()=>{
  const f=fixture(),store=createLocalStore(f.storage,scope,f.current);await store.update(s=>({...s,history:[result]}));
  await store.enqueue({id:'q',kind:'session',payload:result});await store.enqueue({id:'delete',kind:'delete-session',payload:{id:'s'}});
  const state=await store.read();expect(state.history).toEqual([]);expect(state.queue.map(m=>m.kind)).toEqual(['delete-session']);
});
test('a switch during network send cannot consume the old account queue',async()=>{
  const f=fixture(),store=createLocalStore(f.storage,scope,f.current);await store.enqueue({id:'q',kind:'session',payload:result});
  await expect(store.sync(async()=>{f.switch(null);})).rejects.toThrow('changed');f.switch(scope);expect((await store.read()).queue).toHaveLength(1);
});
test('offline lease is bounded, expires and never opens without prior authorization',async()=>{
  const f=fixture(),store=createLocalStore(f.storage,scope,f.current),state=await store.read();expect(hasOfflineLease(state,1000)).toBe(false);
  const bootstrap={studentId:scope.childId,schoolId:1,grade:'C3' as const,configVersion:CONFIG.version,leaseExpiresAt:new Date(2000).toISOString(),chapters:[],microphoneConsentEligible:false};
  expect(hasOfflineLease({...state,bootstrap},1000)).toBe(true);expect(hasOfflineLease({...state,bootstrap},2000)).toBe(false);
  expect(hasOfflineLease({...state,bootstrap:{...bootstrap,configVersion:'retired-version'}},1000)).toBe(false);
  expect(hasOfflineLease({...state,bootstrap:{...bootstrap,configuration:{...CONFIG,band:10}}},1000)).toBe(false);
});
