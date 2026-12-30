import { WeekEditor } from './WeekEditor';
import { PilotDecision, WeekResults } from './PilotDecision';
import { startWeek, saveWeek, syncWeeks, weekRecords } from './weekOffline';
import { checks, DecisionReview, WeekTicket } from './week';
import { checkpoint, measurements, newTrial, resume, validPrep } from './pilot';
import { PilotPanel } from './PilotPanel';
import { createHash, randomUUID } from 'crypto';
import React from 'react';
import { Alert, Platform, Text, TextInput } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import * as SecureStore from 'expo-secure-store';
import { ClassroomApi, Library, stillAssigned, UnitPackage } from './classroom';
import { delivered, downloads, enqueueDelivery, retainDownloads, saveDownload, syncDeliveries, saveVote, savedVotes, syncVotes } from './offline';
import { Draft, mark, refreshDraft, startVote, tally, VoteKit, voteTarget } from './vote';
import { VoteEditor } from './VoteEditor';
import { VotePanel } from './PageReplay';
import type { ClassroomState } from './useClassroom';
import { LessonRescue } from './LessonRescue';
import { command, project, RescueCommand, RescueItem, RescueList } from './rescue';
import { checkLocalEvidence, queueRescue, refreshRescues, rescueContexts, savedRescue, syncPendingRescues } from './rescueOffline';
import { TextbookLookup } from './TextbookLookup';

jest.mock('expo-crypto', () => {
  const crypto=jest.requireActual<typeof import('crypto')>('crypto');
  return {
    CryptoDigestAlgorithm:{SHA256:'SHA-256'}, randomUUID:crypto.randomUUID,
    digestStringAsync:async (_alg:string,value:string)=>crypto.createHash('sha256').update(value).digest('hex'),
  };
});
const mockStore=new Map<string,string>();
jest.mock('expo-secure-store',()=>({
  getItemAsync:async (k:string)=>mockStore.get(k) ?? null,
  setItemAsync:jest.fn(async (k:string,v:string)=>{mockStore.set(k,v);}),
  deleteItemAsync:async (k:string)=>{mockStore.delete(k);},
}));
jest.mock('@react-native-community/netinfo',()=>({
  fetch:async()=>({isConnected:false}),
  addEventListener:(fn:(state:{isConnected:boolean})=>void)=>{fn({isConnected:false});return ()=>{};},
}));
jest.mock('./camera',()=>({...jest.requireActual('./camera'),cameraAvailable:()=>true}));
jest.mock('expo-camera',()=>({CameraView:'Camera',useCameraPermissions:()=>[{granted:true}]}));

const owner={schoolId:1,authUserId:'teacher',role:'teacher',contextId:'primary'};
const context={class_section_id:'A',subject_id:'math',class_name:'Grade 3',section_name:'A',subject_name:'Maths'};
const selections=[{activityId:'a',code:'NX3M42'},{activityId:'b',code:'NX3M43'}];
const sha=(input:unknown)=>createHash('sha256').update(JSON.stringify(input,(_key,v)=>
  v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex');
const time=(ms=0)=>new Date(Date.now()+ms).toISOString();
function unit(title='Numbers'):UnitPackage {
  const content={
    assignmentId:'assignment',assignmentRevision:1,
    unit:{unitId:'numbers',title,bookId:'book',bookTitle:'Maths',versionId:'v1',edition:'Pilot',codes:selections.map(p=>p.code)},
    pages:selections.map(({code,activityId},i)=>({
      versionId:'v1',book:{id:'book',stableId:'s',revision:1,title:'Maths',edition:'Pilot'},
      page:{code,id:code,displayNumber:String(42+i),chapterId:'c',layoutRevision:1},lesson:{id:'l',title:'Subtraction'},
      skills:[{code:'S',title:'Regrouping',prerequisites:[],competencyId:'skill'}],
      activities:[{id:activityId,skillCodes:['S'],title:'Task '+activityId,instructions:'Model an exchange',blockId:'one',
        revision:1,interactive:{version:1 as const,type:'subtract-tens-ones' as const,minuend:52,subtrahend:28}}],
    })),
  };
  const payload={schemaVersion:1 as const,context,content,schoolDate:time().slice(0,10),timezone:'UTC',
    downloadedAt:time(-1000),dayExpiresAt:time(3600000),expiresAt:time(604800000),
    periods:[{grantId:'grant',slotId:'s',period:1,startsAt:time(-60000),endsAt:time(60000)}],preview:false,
    roster:[{displayName:'Fictional student',rollNumber:1,enrollmentId:'e'}],digest:sha(content)};
  return {...payload,checksum:sha(payload)};
}
function service(confirm=jest.fn()):ClassroomApi {
  return {owner,confirm,openWeek:jest.fn(),reviewWeek:jest.fn(),decidePilot:jest.fn(),pilot:jest.fn(),rescues:jest.fn(),rescueAction:jest.fn(),vote:jest.fn(),replay:jest.fn(),list:jest.fn(),download:jest.fn(),history:jest.fn()};
}
const initial=Platform.OS;
beforeEach(()=>{
  mockStore.clear();
  Object.defineProperty(Platform,'OS',{configurable:true,value:'android'});
});
afterEach(()=>{jest.restoreAllMocks();});
afterAll(()=>{Object.defineProperty(Platform,'OS',{configurable:true,value:initial});});

test('secure library survives failed refresh, oversize, tampering and incorrect device time',async()=>{
  const pack=unit();
  await saveDownload(owner,pack,context);
  expect(mockStore.size).toBeGreaterThan(2);
  (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(Error('disk full'));
  await expect(saveDownload(owner,unit('New'),context)).rejects.toThrow('disk full');
  await expect(saveDownload(owner,unit('X'.repeat(270000)),context)).rejects.toThrow('library full');
  await expect(saveDownload(owner,{...pack,roster:[]},context)).rejects.toThrow('verification');
  await expect(saveDownload(owner,pack,{...context,subject_id:'art'})).rejects.toThrow('verification');
  const clock=jest.spyOn(Date,'now').mockReturnValue(Date.parse(pack.downloadedAt)-70000);
  await expect(saveDownload(owner,pack,context)).rejects.toThrow('device date');
  expect(await downloads(owner)).toEqual([]);
  await expect(enqueueDelivery(owner,pack,pack.periods[0],selections)).rejects.toThrow('device date');
  clock.mockRestore();
  expect(await downloads(owner)).toEqual([pack]);
  const chunk=[...mockStore.keys()].find(k=>k.endsWith('_0'))!;
  mockStore.delete(chunk);
  await expect(downloads(owner)).rejects.toThrow('Incomplete');
});

test('isolates portal, user, role and school, strips day-only data, expires the content separately',async()=>{
  const pack=unit();
  await saveDownload(owner,pack,context);
  for(const other of [{authUserId:'other'},{role:'admin'},{contextId:'second'}]) {
    expect(await downloads({...owner,...other})).toEqual([]);
  }
  await expect(downloads({...owner,schoolId:2})).rejects.toThrow();
  const clock=jest.spyOn(Date,'now').mockReturnValue(Date.parse(pack.dayExpiresAt));
  expect(await downloads(owner)).toEqual([{...pack,roster:null,periods:[]}]);
  await expect(enqueueDelivery(owner,pack,pack.periods[0],selections)).rejects.toThrow();
  clock.mockReturnValue(Date.parse(pack.dayExpiresAt)-1);
  expect((await downloads(owner))[0].roster).toBeNull();
  clock.mockReturnValue(Date.parse(pack.expiresAt));
  expect(await downloads(owner)).toEqual([]);
  expect(mockStore.size).toBe(0);
});

test('a change in roster permission, teacher slot, assignment or preview invalidates a cached grant',()=>{
  const p=unit();
  const library:Library={rosterAllowed:true,slots:p.periods,schoolDate:p.schoolDate,preview:false,
    units:[{...p.content.unit,assignmentId:'assignment',assignmentRevision:1}]};
  expect(stillAssigned(p,library)).toBe(true);
  for(const change of [{rosterAllowed:false},{slots:[]},{preview:true},{units:[{...library.units[0],assignmentRevision:2}]}]){
    expect(stillAssigned(p,{...library,...change})).toBe(false);
  }
});

test('write before send, serialize double taps, keep events on removal and retry a lost receipt with the original UUID',async()=>{
  const pack=unit();
  await saveDownload(owner,pack,context);
  const add=()=>enqueueDelivery(owner,pack,pack.periods[0],selections);
  (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(Error('write failed'));
  await expect(add()).rejects.toThrow('write failed');
  expect(await delivered(owner)).toEqual([]);
  const [a,b]=await Promise.allSettled([add(),add()]);
  expect([a.status,b.status]).toEqual(['fulfilled','rejected']);
  await retainDownloads(owner,()=>false);
  const [event]=await delivered(owner);
  expect(event.state).toBe('pending');
  expect(await delivered({...owner,authUserId:'other'})).toEqual([]);
  const api=service(jest.fn().mockRejectedValueOnce(Error('timeout'))
    .mockResolvedValueOnce({eventId:event.request.eventId,deliveryId:randomUUID()}));
  const first=syncDeliveries(api);
  expect(syncDeliveries(api)).toBe(first);
  expect((await first)[0].state).toBe('pending');
  expect((await syncDeliveries(api))[0].state).toBe('synced');
  await syncDeliveries(api);
  expect((api.confirm as jest.Mock).mock.calls).toEqual([[event.request],[event.request]]);
});

test.each([403,409])('HTTP %i requires review and never retries automatically',async statusCode=>{
  const p=unit(), api=service(jest.fn().mockRejectedValue({statusCode}));
  await enqueueDelivery(owner,p,p.periods[0],selections);
  expect((await syncDeliveries(api))[0].state).toBe('review');
  await syncDeliveries(api);
  expect(api.confirm).toHaveBeenCalledTimes(1);
});

test('cold-start scan and manual lookup share saved content, only explicit confirmation writes an event',async()=>{
  const p=unit(), api=service(), client={contexts:jest.fn(),resolve:jest.fn()};
  await saveDownload(owner,p,context);
  let tree!:ReactTestRenderer;
  const labels=()=>tree.root.findAllByType(Text).map(el=>React.Children.toArray(el.props.children).join(''));
  async function press(label:string){
    const button=tree.root.findAll(el=>typeof el.props.onPress==='function' && el.findAllByType(Text)
      .some(t=>React.Children.toArray(t.props.children).join('')===label))[0];
    if(!button || button.props.disabled) throw Error('Missing or disabled '+label);
    await act(async()=>{await button.props.onPress();});
  }
  try {
    await act(async()=>{tree=create(<TextbookLookup classroom={api} client={client} dark={false}/>);});
    await press('Open Textbook');
    await press('Scan textbook QR');
    await act(async()=>{tree.root.findByProps({facing:'back'}).props.onBarcodeScanned({data:'NEXMAXX:PAGE:1:NX3M42'});});
    expect(labels()).toContain('Page 42 · Subtraction');
    await press('Open Live Blackboard');
    await press('Close board');
    await press('Review lesson');
    await press('p. 42 · Task a');
    await press('Skip lesson');
    expect(await delivered(owner)).toEqual([]);
    await act(async()=>{tree.root.findByType(TextInput).props.onChangeText(' nx3m43 ');});
    await press('Find page');
    expect(labels()).toContain('Page 43 · Subtraction');
    await press('Review lesson');
    await press('p. 42 · Task a');
    await press('p. 43 · Task b');
    await press('Confirm taught');
    const events=await delivered(owner);
    expect(events).toHaveLength(1);
    expect(events[0].request.activities).toEqual(selections);
    expect(labels().join(' ')).toContain('Pending sync');
    for(const fn of [client.contexts,client.resolve,api.list,api.confirm]) expect(fn).not.toHaveBeenCalled();
  } finally {await act(async()=>{tree?.unmount();});}
});

test('cannot queue an unstarted or unknown grant, a duplicate choice or another page’s activity', async()=>{
  const pack=unit(), slot={...pack.periods[0]};
  pack.periods[0].startsAt=time(60000);
  await expect(enqueueDelivery(owner,pack,slot,selections)).rejects.toThrow();
  pack.periods[0].startsAt=slot.startsAt;
  await expect(enqueueDelivery(owner,pack,{...slot,grantId:'other'},selections)).rejects.toThrow();
  await expect(enqueueDelivery(owner,pack,slot,[selections[0],selections[0]])).rejects.toThrow();
  await expect(enqueueDelivery(owner,pack,slot,[{...selections[0],code:'NX3M43'}])).rejects.toThrow();
  expect(await delivered(owner)).toEqual([]);
});

function voteUnit() {
  const pack=unit();
  const shared={version:1,edition:'Pilot',skillId:'s',skillTitle:'Regrouping',activityRevision:1};
  const kit:VoteKit={
    digest:'v1',prompts:{exchange:'Exchange one ten.',compare:'Compare strategies.',teacher:'Discuss aloud.'},
    first:{...shared,...selections[0],id:'first',pageNumber:'42',question:'52 − 28',options:[24,36,34,26]},
    fresh:{...shared,...selections[1],id:'fresh',pageNumber:'43',question:'63 − 37',options:[34,36,26,24]},
  };
  pack.vote=kit;
  pack.roster=Array.from({length:4},(_,i)=>({enrollmentId:'e'+i,displayName:'Pupil '+(i+1),rollNumber:i+1}));
  return pack;
}
async function voting() {
  const pack=voteUnit();
  const [event]=await enqueueDelivery(owner,pack,pack.periods[0],selections);
  const target=voteTarget(pack,event)!;
  const draft:Draft={...startVote(target),discussion:'exchange',step:'review'};
  return {pack,event,target,draft};
}

test('both taught activities and the same grant, digest and authorized roster are required to start a vote',async()=>{
  const {pack,event}=await voting();
  expect(voteTarget(pack,event)).toBeDefined();
  for(const change of [{preview:true},{digest:'wrong'},{periods:[]},{dayExpiresAt:time(-1)},{roster:null},{vote:null}]) {
    expect(voteTarget({...pack,...change},event)).toBeUndefined();
  }
  expect(voteTarget(pack,{...event,request:{...event.request,activities:selections.slice(0,1)}})).toBeUndefined();
  expect(voteTarget(pack,{...event,state:'review'})).toBeUndefined();
});
test('attendance in a vote applies to both questions and undo restores unknown, with no fabricated score',async()=>{
  const {draft}=await voting();
  let row=mark(draft.responses[0],'first','B');
  row=mark(row,'first','help');
  expect(row.first.help).toBe('assisted');
  row=mark(row,'fresh','unread');
  expect(tally([row],'fresh')).toMatchObject({answered:0,unread:1,absent:0});
  row=mark(row,'fresh','absent');
  expect(row.first).toMatchObject({value:'absent',help:null});
  expect(row.fresh.value).toBe('absent');
  row=mark(row,'first','absent');
  expect(row.first.value).toBe('unanswered');
  expect(row.fresh.value).toBe('unanswered');
});
test('draft and delayed vote survive restart without roster names, never upload before delivery and retry the same event',async()=>{
  const {target,event,draft}=await voting();
  const api=service();
  await saveVote(owner,target,draft);
  const saved=await syncVotes(api,[]);
  expect(saved[0].state).toBe('draft');
  expect(JSON.stringify(saved)).not.toContain('Pupil');
  expect(await savedVotes({...owner,authUserId:'different'})).toEqual([]);
  expect(await savedVotes({...owner,contextId:'other'})).toEqual([]);
  expect(await savedVotes({...owner,role:'admin'})).toEqual([]);
  await expect(saveVote(owner,target,{...draft,discussion:undefined},true)).rejects.toThrow();
  await expect(saveVote(owner,target,{...draft,responses:[]},true)).rejects.toThrow();
  (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(Error('full'));
  await expect(saveVote(owner,target,draft,true)).rejects.toThrow('full');
  expect((await savedVotes(owner))[0].state).toBe('draft');
  const [queued]=await saveVote(owner,target,draft,true);
  if (queued.state!=='pending') throw Error('No vote queued');
  await expect(saveVote(owner,target,draft,true)).rejects.toThrow();
  await syncVotes(api,[event]);
  expect(api.vote).not.toHaveBeenCalled();
  const parent={...event,state:'synced' as const};
  (api.vote as jest.Mock).mockRejectedValueOnce({statusCode:503})
    .mockResolvedValueOnce({deliveryId:'d',eventId:'mismatched',revision:1})
    .mockResolvedValueOnce({deliveryId:'d',eventId:queued.request.eventId,revision:1});
  for(let attempt=0;attempt<2;attempt++) expect((await syncVotes(api,[parent]))[0].state).toBe('pending');
  const attempt=syncVotes(api,[parent]);
  expect(syncVotes(api,[parent])).toBe(attempt);
  expect((await attempt)[0].state).toBe('synced');
  await syncVotes(api,[parent]);
  expect((api.vote as jest.Mock).mock.calls).toEqual(Array(3).fill([queued.request]));
  expect(JSON.stringify(await savedVotes(owner))).not.toContain('responses');
});
test('expired drafts are removed, confirmed votes survive day expiry and conflicting writes stop retrying',async()=>{
  const {draft,target,event}=await voting();
  await saveVote(owner,target,draft);
  const clock=jest.spyOn(Date,'now').mockReturnValue(Date.parse(target.expiresAt));
  expect(await savedVotes(owner)).toEqual([]);
  clock.mockRestore();
  await saveVote(owner,target,draft,true);
  jest.spyOn(Date,'now').mockReturnValue(Date.parse(target.expiresAt));
  const api=service();
  (api.vote as jest.Mock).mockRejectedValue({statusCode:409});
  expect((await syncVotes(api,[{...event,state:'synced'}]))[0].state).toBe('review');
  await syncVotes(api,[]);
  expect(api.vote).toHaveBeenCalledTimes(1);
});

function voteControls(tree:ReactTestRenderer) {
  const labels=()=>tree.root.findAllByType(Text).map(el=>React.Children.toArray(el.props.children).join('')).join('\n');
  function button(label:string) {
    return tree.root.findAll(el=>el.props.accessibilityLabel===label && typeof el.props.onPress==='function')[0];
  }
  async function press(label:string) {
    const node=button(label);
    if (!node || node.props.disabled) throw Error('Missing or disabled '+label);
    await act(async()=>{await node.props.onPress(); await savedVotes(owner);});
  }
  return {labels,button,press};
}
test('two private rounds, anonymous projection, teacher prompt override and explicit review',async()=>{
  const {target}=await voting();
  const api=service(),close=jest.fn(),sync=jest.fn();
  const state={api,sync,setVotes:jest.fn()} as unknown as ClassroomState;
  let tree!:ReactTestRenderer;
  try {
    await act(async()=>{tree=create(<VoteEditor state={state} target={target} close={close}/>);});
    const {press,button,labels}=voteControls(tree);
    for (let i=1;i<=3;i++) await press(`${i} · Pupil ${i} · B · 36`);
    const warning=jest.spyOn(Alert,'alert').mockImplementation(()=>{});
    await press('1 · Pupil 1 · Absent');
    expect(warning).toHaveBeenCalledWith('Mark absent for this lesson?',expect.any(String),expect.any(Array));
    await press('4 · Pupil 4 · Absent');
    await press('Show class');
    expect(labels()).toContain('52 − 28');
    expect(labels()).not.toMatch(/Pupil|absent|answers|correct|Grade 3/i);
    await press('Return to teacher');
    await press('Discuss answers');
    expect(labels()).toContain('3 chose 36');
    expect(button('Start fresh question').props.disabled).toBe(true);
    await press('Compare strategies.');
    await press('Show approved prompt');
    expect(labels()).toContain('Compare strategies.');
    expect(labels()).not.toMatch(/Pupil|36/);
    await press('Return to teacher');
    await press('Start fresh question');
    expect(labels()).toContain('63 − 37');
    await press('1 · Pupil 1 · C · 26');
    await press('1 · Pupil 1 · Independent');
    await press('2 · Pupil 2 · Unread');
    await press('Review votes');
    expect(labels()).toContain('1 matched pairs');
    expect((await savedVotes(owner))[0].state).toBe('draft');
    expect(api.vote).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
    await press('Confirm reviewed votes');
    expect(close).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledTimes(1);
    const [queued]=await savedVotes(owner);
    if (queued.state!=='pending') throw Error('Expected pending');
    expect(queued.request.discussion).toBe('compare');
    expect(queued.request.responses[0].fresh).toMatchObject({value:'C',help:'assisted'});
    expect(queued.request.responses[1].fresh.value).toBe('unread');
    expect(queued.request.responses[3].first.value).toBe('absent');
  } finally {await act(async()=>{tree?.unmount();});}
});
test('management sees only matched results. A teacher retrieves details explicitly and revises the correct review',async()=>{
  const {draft,target}=await voting();
  const api=service();
  const review={revision:3,items:target.kit,discussion:'exchange',summary:{enrolled:32,present:30,absent:2,matched:26,
    firstCorrect:17,freshCorrect:22,first:{answered:28},fresh:{answered:26},incomplete:4,missedFresh:4,skillTitle:'Regrouping'}};
  (api.replay as jest.Mock).mockResolvedValueOnce({review,canEdit:false}).mockResolvedValueOnce({review,canEdit:true})
    .mockResolvedValueOnce({review,canEdit:true,detail:{roster:target.roster,responses:draft.responses,outcomes:{},
      week:{e0:{value:32,unseen:true,correct:false},e1:{value:'absent',unseen:true,correct:null}},
      confirmedAt:target.confirmedAt,deliveryEventId:target.deliveryEventId,syncUntil:target.expiresAt}});
  const state={api,setVotes:jest.fn(),sync:jest.fn(),events:[],votes:[],available:[],preview:true} as unknown as ClassroomState;
  const history={deliveryId:'d',period:1,schoolDate:target.schoolDate};
  let tree!:ReactTestRenderer;
  try {
    await act(async()=>{tree=create(<VotePanel state={state} context={context} history={history}/>);});
    const {press,labels}=voteControls(tree);
    await press('Page Replay');
    expect(labels()).toContain('17/26 → 22/26');
    expect(labels()).not.toMatch(/Pupil|Show pupil responses|Correct responses/);
    await press('Close replay');
    await act(async()=>{tree.update(<VotePanel state={{...state,preview:false}} context={context} history={history}/>);});
    await press('Page Replay');
    expect(labels()).not.toContain('Pupil 1');
    await press('Show pupil responses');
    expect(labels()).toContain('Pupil 1');
    expect(labels()).toContain('Week check · 32 · Revisit regrouping');
    expect(labels()).toContain('Week check · Absent · Collect independent evidence');
    await press('Correct responses');
    await press('Edit fresh vote');
    await press('1 · Pupil 1 · C · 26');
    await press('Review votes');
    await press('Confirm correction');
    const [change]=await savedVotes(owner);
    expect(change).toMatchObject({state:'pending',request:{baseRevision:3,deliveryEventId:target.deliveryEventId}});
  } finally { await act(async()=>{tree?.unmount();}); }
});

test('changed roster matches by enrollment only, clears discussion approval and requires another review',async()=>{
  const {target,draft}=await voting();
  draft.responses[0]=mark(draft.responses[0],'first','A');
  const changed={...target,roster:[{...target.roster[0],enrollmentId:'new'},target.roster[0]]};
  const next=refreshDraft(changed,draft);
  expect(next.step).toBe('first');
  expect(next.discussion).toBeUndefined();
  expect(next.responses.map(r=>[r.enrollmentId,r.first.value])).toEqual([['new','unanswered'],['e0','A']]);
  expect(()=>refreshDraft(changed,{...draft,itemDigest:'other'})).toThrow();
  await expect(saveVote(owner,changed,next,true)).rejects.toThrow();
});

function rescueBoard():RescueList {
  return {downloadedAt:time(),dayExpiresAt:time(3600000),schoolDate:'2026-12-17',warning:null,items:[{
    id:'case',revision:1,enrollmentId:'pupil',rollNumber:3,displayName:'Fictional pupil',token:'evidence',state:'checking',
    sources:[{deliveryId:'delivery',period:1,day:'2026-12-16',session:'morning',pages:['NX3M42']}],
    returned:{day:'2026-12-17',session:'morning',manual:false},
  }]};
}
function rescueService(board=rescueBoard()) {
  const api=service();
  api.rescues=jest.fn(async()=>board);
  api.rescueAction=jest.fn(async (request:RescueCommand)=>({eventId:request.eventId,caseId:'case',
    revision:request.revision+1,state:'draft' as const}));
  return api;
}
const miss={action:'check',question:'pv52-v1',answer:{kind:'independent',tens:5,ones:2}} as const;

test('offline rescue permits independent answers and draft edits only, retains UUIDs across retry and reload',async()=>{
  const board=rescueBoard(), api=rescueService(board),item=board.items[0];
  await refreshRescues(api,context,false);
  const check=command(context,item,miss);
  const stored=await queueRescue(owner,context,check);
  const draft=stored.board!.items[0];
  expect(draft).toMatchObject({revision:2,state:'draft'});
  expect(draft.practice).toContain('52');
  const edit=command(context,draft,{action:'edit',practice:'Exchange bundles.'});
  await queueRescue(owner,context,edit);
  await expect(queueRescue(owner,context,edit)).rejects.toThrow();
  const current=(await refreshRescues(api,context,true)).board!.items[0];
  expect(current.practice).toBe('Exchange bundles.');
  for (const action of ['approve','complete','dismiss','decline'] as const) {
    await expect(queueRescue(owner,context,command(context,current,{action,practice:'Exchange bundles.'}))).rejects.toThrow();
  }
  expect(api.rescueAction).not.toHaveBeenCalled();
  (api.rescueAction as jest.Mock).mockRejectedValueOnce({statusCode:503});
  await expect(syncPendingRescues(api)).rejects.toThrow('could not sync');
  expect((await savedRescue(owner,context))?.pending).toEqual([check,edit]);
  await Promise.all([syncPendingRescues(api),syncPendingRescues(api)]);
  expect((api.rescueAction as jest.Mock).mock.calls.map(c=>c[0])).toEqual([check,check,edit]);
  expect((await savedRescue(owner,context))?.pending).toEqual([]);
});

test('offline list and outbox are private, expired names are removed and changed marks reject dependent edits',async()=>{
  const board=rescueBoard(),api=rescueService(board);
  await refreshRescues(api,context,false);
  const check=command(context,board.items[0],miss);
  const row=await queueRescue(owner,context,check);
  await queueRescue(owner,context,command(context,row.board!.items[0],{action:'edit',practice:'Retry.'}));
  for (const change of [{role:'admin'},{authUserId:'other'},{contextId:'alternate'}]) {
    expect(await savedRescue({...owner,...change},context)).toBeUndefined();
  }
  expect(await savedRescue(owner,{...context,subject_id:'english'})).toBeUndefined();
  const now=Date.now();
  const clock=jest.spyOn(Date,'now').mockReturnValue(now+86400000);
  expect(await rescueContexts(owner)).toEqual([]);
  const expired=await savedRescue(owner,context);
  expect(expired?.board).toBeUndefined();
  expect(JSON.stringify(expired)).not.toContain('Fictional pupil');
  expect(expired?.pending.length).toBe(2);
  clock.mockRestore();
  (api.rescueAction as jest.Mock).mockRejectedValueOnce({statusCode:409});
  board.items=[];
  const synced=await refreshRescues(api,context,false);
  expect(synced.issue).toContain('Stale work');
  expect(synced.pending).toHaveLength(0);
  expect(synced.board?.items).toHaveLength(0);
  expect(api.rescueAction).toHaveBeenCalledTimes(1);
});

test('correct, skipped or assisted responses never generate a local task, a revoked view is purged',async()=>{
  const board=rescueBoard(),api=rescueService(board),item=board.items[0];
  for (const answer of [{kind:'skipped'},{kind:'unanswered'},{kind:'assisted',tens:2,ones:2},
    {kind:'independent',tens:4,ones:12}] as const) {
    const result=project(item,command(context,item,{...miss,answer}));
    expect(result.state).toBe(answer.kind==='independent'?'passed':'checking');
    expect(result.practice).toBeUndefined();
  }
  await refreshRescues(api,context,false);
  (api.rescues as jest.Mock).mockRejectedValueOnce({statusCode:403});
  await expect(refreshRescues(api,context,false)).rejects.toMatchObject({statusCode:403});
  expect(await rescueContexts(owner)).toEqual([]);
});

test('Android cold starts from a synced private list without a unit. Offline draft survives reopening and cannot be approved',async()=>{
  const api=rescueService(),client={contexts:jest.fn(),resolve:jest.fn()};
  await refreshRescues(api,context,false);
  let tree!:ReactTestRenderer;
  const label=(text:string)=>tree.root.findAll(el=>typeof el.props.onPress==='function' && el.findAllByType(Text)
    .some(t=>React.Children.toArray(t.props.children).join('')===text))[0];
  async function press(text:string) {
    const button=label(text);
    if(!button || button.props.disabled) throw Error('Missing or disabled '+text);
    await act(async()=>{await button.props.onPress();});
  }
  async function open() {
    await act(async()=>{tree=create(<TextbookLookup classroom={api} client={client} dark={false}/>);});
    await press('Open Textbook');
    await press('Missed Lesson Rescue');
  }
  try {
    await open();
    const enter=(key:string,value:string)=>act(async()=>{tree.root.findByProps({accessibilityLabel:key}).props.onChangeText(value);});
    await enter('Tens','5');await enter('Ones','2');
    await press('Save independent answer');
    await enter('Practice draft','Use coloured sticks.');
    await press('Save draft');
    await act(async()=>{tree.unmount();});
    await open();
    expect(tree.root.findByProps({accessibilityLabel:'Practice draft'}).props.value).toBe('Use coloured sticks.');
    const approve=tree.root.findAllByProps({label:'Approve practice'})[0];
    expect(approve.props.disabled).toBe(true);
    expect(api.rescueAction).not.toHaveBeenCalled();
    expect(client.contexts).not.toHaveBeenCalled();
  } finally {await act(async()=>{tree?.unmount();});}
});

test('web requires explicit live approval, tracks completion and uses a fresh independent recheck',async()=>{
  Object.defineProperty(Platform,'OS',{configurable:true,value:'web'});
  const board=rescueBoard(),api=rescueService(board);
  let item:RescueItem={...board.items[0],state:'draft',practice:'Count ten sticks.'};
  board.items=[item];
  api.rescueAction=jest.fn(async (request:RescueCommand)=>{
    const state=request.action==='approve'?'approved':request.action==='complete'?'practised':'recovered';
    item={...item,state,revision:item.revision+1};
    board.items=state==='recovered'?[]:[item];
    if (state==='recovered') board.results=[{...item,state,id:'case',assessedAt:time(-1000),recheckedAt:time()}];
    return {eventId:request.eventId,caseId:'case',revision:item.revision,state:item.state};
  });
  let tree!:ReactTestRenderer;
  const press=async(label:string)=>act(async()=>{await tree.root.findAllByProps({label})[0].props.onPress();});
  try {
    await act(async()=>{tree=create(<LessonRescue api={api} context={context} dark={false} offline={false}/>);});
    await press('Missed Lesson Rescue');
    await press('Approve practice');
    expect(api.rescueAction).not.toHaveBeenCalled();
    await press('Verify and approve');
    await press('Mark practice complete');
    await act(async()=>{
      tree.root.findByProps({accessibilityLabel:'Tens'}).props.onChangeText('5');
      tree.root.findByProps({accessibilityLabel:'Ones'}).props.onChangeText('13');
    });
    await press('Save independent recheck');
    expect((api.rescueAction as jest.Mock).mock.calls.map(c=>c[0].action)).toEqual(['approve','complete','recheck']);
    expect(api.rescueAction).toHaveBeenLastCalledWith(expect.objectContaining({answer:{kind:'independent',tens:5,ones:13}}));
    expect(mockStore.size).toBe(0);
    expect(tree.root.findAllByProps({label:'Hide results'})).toHaveLength(1);
    expect(JSON.stringify(tree.toJSON())).toContain('Recheck passed independently');
  } finally {await act(async()=>{tree?.unmount();});}
});

test('an unsent attendance correction blocks private approval only for the relevant section and sessions',async()=>{
  const api=rescueService(),item=rescueBoard().items[0];
  const mark={section:context.class_section_id,day:item.sources[0].day,session:'morning'};
  api.pendingMarks=async()=>[mark];
  await expect(checkLocalEvidence(api,context,item)).rejects.toThrow('Sync this class');
  api.pendingMarks=async()=>[{...mark,day:item.returned!.day}];
  await expect(checkLocalEvidence(api,context,item)).rejects.toThrow('Sync this class');
  api.pendingMarks=async()=>[{...mark,section:'other'},{...mark,session:'afternoon'}];
  await expect(checkLocalEvidence(api,context,item)).resolves.toBeUndefined();
  expect(api.rescueAction).not.toHaveBeenCalled();
});

test('pilot clocks count active stages only, including return visits, and flag an unexpected restart',()=>{
  const target=voteUnit();
  const trial={...newTrial(),usual:'300',actual:'0',begun:true,since:1000};
  expect(validPrep(trial)).toBe(true);
  for (const actual of ['','100000','-1','1.5',' ']) expect(validPrep({...trial,actual})).toBe(false);
  expect(()=>measurements(trial)).toThrow();
  let d:Draft={itemDigest:target.vote!.digest,trial,responses:[],baseRevision:0,step:'first'};
  d=checkpoint(d,{step:'discussion'},false,1100);
  d=checkpoint(d,{step:'fresh'},false,15000);
  d=checkpoint(d,{},true,15400);
  d=resume(d,30000);
  d=checkpoint(d,{step:'review'},false,30300);
  d=checkpoint(d,{},false,30400);
  expect(d.trial).toMatchObject({firstMs:100,freshMs:700,reviewMs:100,interrupted:false});
  d=resume(d,90000);
  expect(checkpoint(d,{},true,90200).trial).toMatchObject({firstMs:100,freshMs:700,reviewMs:300,interrupted:true});
});

test('timed pilot keeps the manual tally, refuses disabled scans and queues anonymous card values once',async()=>{
  const {pack,event}=await voting();
  pack.pilot=true;
  const api=service(),sync=jest.fn();
  (api.list as jest.Mock).mockResolvedValueOnce({cardQaEnabled:false}).mockResolvedValue({cardQaEnabled:true});
  const state={api,sync,available:[pack],events:[event],votes:[],cardQaEnabled:true,setVotes:jest.fn()} as unknown as ClassroomState;
  let tree!:ReactTestRenderer;
  try {
    await act(async()=>{tree=create(<VotePanel state={state} context={context}/>);});
    const {press,button,labels}=voteControls(tree);
    await press('Start timed pilot · Period 1');
    expect(button('Begin collection').props.disabled).toBe(true);
    const inputs=tree.root.findAllByType(TextInput);
    await act(async()=>{inputs[0].props.onChangeText('120');inputs[1].props.onChangeText('0');});
    await press('Begin collection');
    const card='1 · Pupil 1 · Compare card';
    expect(button(card)).toBeUndefined();
    await press('1 · Pupil 1 · A · 24');
    await press(card);
    expect(labels()).toContain('Scanning unavailable');
    await press('Return to manual entry');
    await press(card);
    const camera=()=>tree.root.findAll(el=>typeof el.props.onBarcodeScanned==='function')[0];
    const scan=camera().props.onBarcodeScanned;
    await act(async()=>{scan({data:'NEXMAXX:VOTE:1:B'});scan({data:'NEXMAXX:VOTE:1:A'});});
    expect(labels()).toContain('Card misread · manual kept');
    expect(button(card)).toBeUndefined();
    await press('2 · Pupil 2 · D · 26');
    await press('2 · Pupil 2 · Compare card');
    await act(async()=>{camera().props.onBarcodeScanned({data:'private name',raw:'frame'});});
    expect(labels()).toContain('Rejected card');
    await press('Save & close');
    const [saved]=await savedVotes(owner);
    if (saved.state!=='draft') throw Error('Missing draft');
    expect(saved.draft.trial?.since).toBeNull();
    expect(await savedVotes({...owner,authUserId:'other'})).toEqual([]);
    await act(async()=>{tree.update(<VotePanel state={{...state,votes:[saved],offline:true}} context={context}/>);});
    await press('Resume vote · Period 1');
    await press('3 · Pupil 3 · A · 24');
    await press('3 · Pupil 3 · B · 36');
    await press('3 · Pupil 3 · B · 36');
    expect(button('3 · Pupil 3 · Compare card')).toBeUndefined();
    await press('Discuss answers');
    await press('Compare strategies.');
    await press('Start fresh question');
    await press('1 · Pupil 1 · C · 26');
    await press('Review votes');
    expect(button('Confirm reviewed votes').props.disabled).toBe(true);
    await press('Needs changes');
    await press('Cards');
    await press('Confirm reviewed votes');
    const [pending]=await savedVotes(owner);
    if (pending.state!=='pending') throw Error('Missing pending vote');
    expect(JSON.stringify(pending)).not.toMatch(/NEXMAXX:VOTE|private name|frame|Pupil|since/);
    expect(pending.request.responses[0].first.value).toBe('A');
    expect(pending.request.pilot).toMatchObject({usualPrepSeconds:120,lessonPrepSeconds:0,entryCorrections:1,feedback:'adjust',issue:'cards',
      observations:[{read:'B',manual:'A',round:'first'},{read:'rejected',manual:'D',round:'first'}]});
    const parent={...event,state:'synced' as const};
    (api.vote as jest.Mock).mockRejectedValueOnce({statusCode:503})
      .mockResolvedValue({deliveryId:'d',eventId:pending.request.eventId,revision:1});
    await syncVotes(api,[parent]);await syncVotes(api,[parent]);await syncVotes(api,[parent]);
    expect((api.vote as jest.Mock).mock.calls).toEqual([[pending.request],[pending.request]]);
  } finally {await act(async()=>tree?.unmount());}
});

test('pilot report separates sections, missing evidence and imperfect timing, clears results after access loss',async()=>{
  const api=service();
  const counts={opportunities:0,accepted:0,misread:0,rejected:0,unread:0,changed:0};
  const lesson={day:'2027-01-05',period:1,revision:1,enrolled:32,present:30,absent:2,matched:26,firstCorrect:17,
    freshCorrect:22,incomplete:4,missedFresh:4,firstOnly:2,freshOnly:0,neither:2,unread:1,independentPairs:24,
    metrics:{...newTrial(),usualPrepSeconds:600,lessonPrepSeconds:0,feedback:'adjust',firstMs:50000,freshMs:50000,
      reviewMs:20000,scans:{first:counts,fresh:counts},corrections:1}};
  (api.pilot as jest.Mock).mockResolvedValueOnce({management:true,quality:{...counts,accuracy:null,excluded:0,status:'insufficient'},
    groups:[{key:'release',edition:'Pilot',bookRevision:3,skill:'Regroup',questions:[voteUnit().vote!.first],
      sections:[{name:'A',lessons:[lesson]},{name:'B',lessons:[{...lesson,freshCorrect:21,metrics:{...lesson.metrics,interrupted:true}}]}]}]})
    .mockRejectedValueOnce({statusCode:403});
  let tree!:ReactTestRenderer;
  try {
    await act(async()=>{tree=create(<PilotPanel api={api} context={context}/>);});
    const {press,labels}=voteControls(tree);
    await press('Pilot report');
    for (const text of ['Section A','Section B','2 sections','17/26 → 22/26','17/26 → 21/26','4 incomplete',
      '4 incorrect','0s this lesson','2-minute target missed','Interrupted timer','No comparable reads']) expect(labels()).toContain(text);
    await press('Refresh report');
    expect(labels()).toContain('Report unavailable');
    expect(labels()).not.toContain('17/26');
  } finally {await act(async()=>tree?.unmount());}
});

function weekTicket():WeekTicket {
  return {deliveryId:'delivery',checkId:'check',due:time().slice(0,10),issuedAt:time(-1000),expiresAt:time(3600000),
    question:'74 − 46',version:1,roster:voteUnit().roster!,baseRevision:0,responses:null,unseen:null};
}
test('week editor hides names on projection and retains zero, missing, supported and absent as distinct observations',async()=>{
  let tree!:ReactTestRenderer;
  const api=service(),close=jest.fn();
  try {
    await act(async()=>{tree=create(<WeekEditor api={api} initial={startWeek(context,weekTicket())} close={close}/>);});
    const {press,button,labels}=voteControls(tree);
    await press('Show question');
    expect(labels()).toContain('74 − 46');
    expect(labels()).not.toMatch(/Pupil|Grade|answer|28/);
    await press('Return to teacher');
    const input=tree.root.findAllByType(TextInput)[0];
    await act(async()=>{input.props.onChangeText('0');input.props.onChangeText('100');});
    await press('2 · Pupil 2 · With help');
    await press('3 · Pupil 3 · Absent');
    await press('Review week check');
    expect(button('Confirm week check').props.disabled).toBe(true);
    await press('Yes, unseen');
    await press('Confirm week check');
    expect(close).toHaveBeenCalledWith(true);
    const [entry]=await weekRecords(owner);
    if (entry.state!=='pending') throw Error('Expected pending');
    expect(entry.request.responses.map(r=>r.value)).toEqual([0,'assisted','absent','unanswered']);
    expect(JSON.stringify(entry)).not.toMatch(/Pupil|74 − 46|displayName|rollNumber/);
    expect(api.reviewWeek).not.toHaveBeenCalled();
  } finally {await act(async()=>tree?.unmount());}
});

test('week draft expires at school midnight but a confirmed retry survives, isolates users and retires only on matching receipt',async()=>{
  const api=service(),draft=startWeek(context,weekTicket());
  const now=Date.now();
  const clock=jest.spyOn(Date,'now').mockReturnValue(now);
  await saveWeek(owner,draft);
  for (const patch of [{authUserId:'other'},{contextId:'alternate'},{role:'admin'}])
    expect(await weekRecords({...owner,...patch})).toEqual([]);
  expect((await weekRecords(owner))[0]).toMatchObject({state:'draft',draft});
  await expect(saveWeek(owner,draft,true)).rejects.toThrow();
  clock.mockReturnValue(now+3600001);
  expect(await weekRecords(owner)).toEqual([]);
  await expect(saveWeek(owner,draft)).rejects.toThrow();
  clock.mockReturnValue(now);
  const [entry]=await saveWeek(owner,{...draft,unseen:true},true);
  if (entry.state!=='pending') throw Error('No pending');
  clock.mockReturnValue(now+86400000);
  const receipt={eventId:entry.request.eventId,checkId:'check',revision:1};
  (api.reviewWeek as jest.Mock).mockRejectedValueOnce({statusCode:503})
    .mockResolvedValueOnce({...receipt,checkId:'other'}).mockResolvedValueOnce(receipt);
  for(let i=0;i<2;i++) expect(await syncWeeks(api)).toEqual([entry]);
  const sync=syncWeeks(api);
  expect(syncWeeks(api)).toBe(sync);
  expect(await sync).toEqual([]);
  expect(await syncWeeks(api)).toEqual([]);
  expect((api.reviewWeek as jest.Mock).mock.calls).toEqual(Array(3).fill([entry.request]));
});

test('a changed week roster blocks automatic retry, and a revoked context loses its private draft',async()=>{
  const api=service(),draft=startWeek(context,weekTicket());
  await saveWeek(owner,draft);
  expect(await weekRecords(owner,()=>false)).toEqual([]);
  await saveWeek(owner,{...draft,unseen:false},true);
  (api.reviewWeek as jest.Mock).mockRejectedValue({statusCode:409});
  expect((await syncWeeks(api))[0].state).toBe('review');
  await syncWeeks(api);
  expect(api.reviewWeek).toHaveBeenCalledTimes(1);
});

test('principal expansion requires two independent sections and explicit field checks, reuses the same decision on retry',async()=>{
  const api=service(),reload=jest.fn();
  const review:DecisionReview={canDecide:true,group:'group',evidence:'digest',revision:0,validSections:1,
    timingIssues:0,latest:null,stale:false};
  let tree!:ReactTestRenderer;
  const view=(r:DecisionReview)=><PilotDecision context={context} api={api} review={r} reload={reload}/>;
  try {
    await act(async()=>{tree=create(view(review));});
    const {press,button,labels}=voteControls(tree);
    expect(labels()).toContain('Incomplete pilot');
    for (const label of Object.values(checks)) await press(label);
    expect(button('Expand').props.disabled).toBe(true);
    await act(async()=>{tree.update(view({...review,validSections:2}));});
    await press('Expand');
    (api.decidePilot as jest.Mock).mockRejectedValueOnce(Error('offline')).mockImplementationOnce(async body=>({...body,revision:1}));
    await press('Record decision · Expand');
    expect(reload).not.toHaveBeenCalled();
    await press('Record decision · Expand');
    expect(reload).toHaveBeenCalledTimes(1);
    const calls=(api.decidePilot as jest.Mock).mock.calls;
    expect(calls[0]).toEqual(calls[1]);
    expect(calls[0][0]).toMatchObject({group:'group',evidence:'digest',checks:{field:true},outcome:'expand'});
    await act(async()=>{tree.update(view({...review,canDecide:false,stale:true,
      latest:{...calls[0][0],decidedAt:time(),revision:1}}));});
    expect(labels()).toContain('Evidence changed');
    expect(button('Expand')).toBeUndefined();
  } finally {await act(async()=>tree?.unmount());}
});

test('week comparison uses the same denominator and separates remaining errors and missing evidence',async()=>{
  let tree!:ReactTestRenderer;
  try {
    await act(async()=>{tree=create(<WeekResults week={{status:'confirmed',due:'2027-01-12',revision:1,
      summary:{matched:26,firstCorrect:17,freshCorrect:22,weekCorrect:20,remainingWrong:6,stillWrong:4,newErrors:2,
        recovered:0,missing:6,independent:26,wrong:6,absent:2,unanswered:2,unread:1,assisted:1,outsideRoster:0,
        unseen:true,itemVersion:1}}}/>);});
    const {labels}=voteControls(tree);
    for(const text of ['17/26 → 22/26 → 20/26','6 incorrect at one week','6 without a complete','2 absent','1 assisted'])
      expect(labels()).toContain(text);
  } finally {await act(async()=>tree?.unmount());}
});
