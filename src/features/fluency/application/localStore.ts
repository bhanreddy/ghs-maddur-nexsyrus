import {CONFIG} from '../core/config';
import type { LocalState, Mutation, Scope } from './contracts';
import { sameScope } from './contracts';
export interface Storage { getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>;removeItem(key:string):Promise<void> }
const empty=():LocalState=>({bootstrap:null,passages:{},history:[],queue:[],texts:[],draft:null});
export function createLocalStore(storage:Storage,scope:Scope,current:()=>Scope|null) {
  if(!scope.accountId||!scope.authUserId||!scope.childId||!Number.isSafeInteger(scope.schoolId)||scope.schoolId<=0)throw new Error('A verified account, school and child are required');
  const key=`maxx-fluency-1:${scope.schoolId}:${scope.accountId}:${scope.childId}`;
  let pending:Promise<unknown>=Promise.resolve();
  function assertScope() {if(!sameScope(current(),scope))throw new Error('Account or child changed; reopen fluency practice');}
  async function read():Promise<LocalState> {
    assertScope();const raw=await storage.getItem(key);assertScope();
    if(!raw)return empty();
    const value=JSON.parse(raw);
    if(!Array.isArray(value.queue)||!Array.isArray(value.history)||!Array.isArray(value.texts)||!value.passages)throw new Error('Local fluency data is damaged; clear it before continuing');
    if(value.bootstrap&&(value.bootstrap.schoolId!==scope.schoolId||value.bootstrap.studentId!==scope.childId))throw new Error('Cached fluency identity does not match this child');
    return value;
  }
  const update=(fn:(value:LocalState)=>LocalState)=>{
    const job=pending.catch(()=>{}).then(async()=>{const value=fn(await read());assertScope();await storage.setItem(key,JSON.stringify(value));assertScope();return value;});
    pending=job;return job;
  };
  return {
    read,update,
    async clear() {await pending.catch(()=>{});assertScope();await storage.removeItem(key);},
    async enqueue(mutation:Mutation) {
      return update(state=>{
        const target='clientSessionId' in mutation.payload?mutation.payload.clientSessionId:mutation.payload.id;
        const group=mutation.kind.includes('session')?'session':'text';
        const queue=state.queue.filter(item=>(item.kind.includes('session')?'session':'text')!==group||('clientSessionId' in item.payload?item.payload.clientSessionId:item.payload.id)!==target);
        if(mutation.kind==='delete-session')state.history=state.history.filter(r=>r.clientSessionId!==target);
        if(mutation.kind==='delete-text') {state.texts=state.texts.filter(t=>t.id!==target);if(state.draft?.textId===target)state.draft=null;}
        return {...state,queue:[...queue,mutation]};
      });
    },
    async sync(send:(mutation:Mutation)=>Promise<void>) {
      // Serialize the entire batch with local writes; a delete queued during a send runs immediately after it.
      const job=pending.catch(()=>{}).then(async()=>{
        const state=await read();
        for(const mutation of [...state.queue]) {
          assertScope();await send(mutation);assertScope();
          state.queue=state.queue.filter(m=>m.id!==mutation.id);await storage.setItem(key,JSON.stringify(state));
        }
        return state;
      });pending=job;return job;
    },
  };
}
export function hasOfflineLease(state:LocalState,now:number) {
  const expires=Date.parse(state.bootstrap?.leaseExpiresAt??'');
  if(state.bootstrap?.configVersion!==CONFIG.version||(state.bootstrap.configuration&&JSON.stringify(state.bootstrap.configuration)!==JSON.stringify(CONFIG)))return false;
  return Number.isFinite(expires)&&expires>now&&expires-now<=24*60*60*1000;
}
