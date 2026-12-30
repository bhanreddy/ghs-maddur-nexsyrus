import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action } from './ClassroomTools';
import type { TeachingContext } from './client';
import { ClassroomApi, revoked, statusOf } from './classroom';
import { ClockError, onAndroid } from './offline';
import { command, Decision, questionNumbers, RescueItem, RescueList, RescueState } from './rescue';
import { acknowledgeIssue, checkLocalEvidence, PendingEvidence, queueRescue, refreshRescues, rescueContexts } from './rescueOffline';

const tabs=['Needs confirmation','Ready to check','Drafts','Follow-ups'];
function group(state:RescueState) {
  if (state==='candidate' || state==='conflict') return 0;
  if (state==='checking' || state==='passed') return 1;
  if (state==='draft') return 2;
  return 3;
}
const outcomes:Partial<Record<RescueState,string>>={
  passed:'Passed independently. No practice needed.',declined:'Closed without practice.',
  approved:'Approved for your private follow-up list.',practised:'Practice complete. Ask the independent recheck.',
  recovered:'Recheck passed independently. Follow-up complete.',support:'Further support needed. No new task created.',
  dismissed:'Review closed. The original decision is preserved.',
};
type CardProps={item:RescueItem;offline:boolean;busy:boolean;dark:boolean;act:(decision:Decision)=>void};
function RescueCard({item,offline,busy,dark,act}:CardProps) {
  const [selected,setSelected]=useState(item.sources.map(s=>s.deliveryId));
  const [question,setQuestion]=useState<keyof typeof questionNumbers>('pv52-v1');
  const [tens,setTens]=useState('');
  const [ones,setOnes]=useState('');
  const [practice,setPractice]=useState(item.practice ?? '');
  const [confirm,setConfirm]=useState<Decision>();
  const ink=dark ? styles.light:styles.ink;
  const valid=[tens,ones].every(n=>/^\d{1,2}$/.test(n));
  const recheck=item.state==='practised';
  const onlineOnly=busy || offline;
  const dirty=practice.trim()!==item.practice;
  const response={tens:Number(tens),ones:Number(ones)};
  const heading=item.rollNumber==null ? item.displayName : item.rollNumber+' · '+item.displayName;
  return <View style={styles.card}>
    <Text style={[styles.heading,ink]}>{heading}</Text>
    {item.sources.map(s=>{
      const label=s.day+' · Period '+s.period+' · '+s.session+(s.pages?.length ? ' · '+s.pages.join(' / '):'');
      const checked=selected.includes(s.deliveryId);
      return item.state==='candidate' && item.sources.length>1 ?
        <Action key={s.deliveryId} label={label} selected={checked} disabled={onlineOnly}
          onPress={()=>setSelected(checked ? selected.filter(id=>id!==s.deliveryId):[...selected,s.deliveryId])}/> :
        <Text style={ink} key={s.deliveryId}>{label}</Text>;
    })}
    {item.state==='conflict' && <Text style={ink}>Official absence conflicts with a vote answer. Correct attendance or the vote in Page Replay before checking.</Text>}
    {item.state==='candidate' && <>
      <Text style={ink}>Officially absent. Confirm only the regrouping lessons this pupil missed.</Text>
      <Action label="Confirm missed lesson" selected disabled={onlineOnly || !selected.length}
        onPress={()=>act({action:'confirm',deliveryIds:selected})}/>
      <Action label="Did not miss lesson" disabled={onlineOnly || !selected.length}
        onPress={()=>setConfirm({action:'skip',deliveryIds:selected})}/>
    </>}
    {item.state==='checking' && !item.returned && <>
      <Text style={ink}>{item.canConfirmReturn ? 'Return mark missing. Confirm only if the pupil is back with you.' :
        'Waiting for a later present or late mark.'}</Text>
      {item.canConfirmReturn && <Action label="Confirm pupil has returned" disabled={onlineOnly} onPress={()=>act({action:'return'})}/>}
    </>}
    {((item.state==='checking' && item.returned) || recheck) && <>
      {item.returned && <Text style={ink}>Returned {item.returned.day} · {item.returned.manual ? 'teacher confirmed':item.returned.session}</Text>}
      <Text style={[styles.heading,ink]}>{recheck ? 'Independent recheck':'Place-value check'}</Text>
      {item.assessment && !recheck && <Text style={ink}>Last response was {item.assessment.kind}. Ask again independently.</Text>}
      <Text style={[styles.prompt,ink]}>Exchange one ten in {recheck ? 63:questionNumbers[question]}. How many tens and ones do you have now?</Text>
      {!recheck && <Action label="Change question" disabled={busy} onPress={()=>{
        setQuestion(question==='pv52-v1' ? 'pv74-v1':'pv52-v1');setTens('');setOnes('');
      }}/>}
      <View style={styles.row}>
        {(['Tens','Ones'] as const).map((label,i)=><View key={label} style={styles.field}>
          <Text style={ink}>{label}</Text>
          <TextInput accessibilityLabel={label} value={i ? ones:tens} onChangeText={i ? setOnes:setTens}
            keyboardType="number-pad" maxLength={2} style={[styles.input,ink]} editable={!busy}/>
        </View>)}
      </View>
      {recheck ? <Action selected disabled={onlineOnly || !valid} label="Save independent recheck"
        onPress={()=>act({action:'recheck',answer:{kind:'independent',...response}})}/> : <>
        <Action selected disabled={busy || !valid} label="Save independent answer"
          onPress={()=>act({action:'check',question,answer:{kind:'independent',...response}})}/>
        <View style={styles.row}>
          <Action disabled={busy || !valid} label="With help" onPress={()=>act({action:'check',question,answer:{kind:'assisted',...response}})}/>
          <Action disabled={busy} label="Unanswered" onPress={()=>act({action:'check',question,answer:{kind:'unanswered'}})}/>
          <Action disabled={busy} label="Skip for now" onPress={()=>act({action:'check',question,answer:{kind:'skipped'}})}/>
        </View>
      </>}
    </>}
    {item.state==='passed' && <Text style={ink}>Independent pass saved on this phone. Awaiting verification.</Text>}
    {item.state==='draft' && <>
      {item.assessment?.kind==='independent' && <Text style={ink}>For {questionNumbers[item.assessment.question]}, the pupil gave {item.assessment.tens} tens and {item.assessment.ones} ones independently.</Text>}
      <Text style={[styles.heading,ink]}>Teacher-led practice</Text>
      <TextInput accessibilityLabel="Practice draft" style={[styles.input,styles.draft,ink]} multiline maxLength={500}
        value={practice} editable={!busy} onChangeText={setPractice}/>
      {dirty && <Text style={ink}>Save your changes before approving.</Text>}
      <Action label="Save draft" disabled={busy || !practice.trim() || !dirty} onPress={()=>act({action:'edit',practice:practice.trim()})}/>
      <Action label="Approve practice" selected disabled={onlineOnly || dirty || !practice.trim()} onPress={()=>setConfirm({action:'approve',practice:practice.trim()})}/>
      {offline && <Text style={ink}>Reconnect to verify attendance and approve.</Text>}
    </>}
    {(item.state==='draft' || item.state==='checking') &&
      <Action label="Decline follow-up" disabled={onlineOnly} onPress={()=>setConfirm({action:'decline'})}/>}
    {item.state==='approved' && <>
      <Text style={[styles.heading,ink]}>Approved practice</Text><Text style={ink}>{item.practice}</Text>
      <Action label="Mark practice complete" selected disabled={onlineOnly} onPress={()=>act({action:'complete'})}/>
    </>}
    {item.state==='review' && <>
      <Text style={[styles.heading,ink]}>Needs review</Text>
      <Text style={ink}>{item.reason==='vote_conflict' ? 'A vote answer conflicts with the absence.' :
        item.reason==='return_changed' ? 'The return mark changed.' : 'Attendance or lesson evidence changed.'} Practice is suspended.</Text>
      <Action label="Close flagged follow-up" disabled={onlineOnly} onPress={()=>setConfirm({action:'dismiss'})}/>
    </>}
    {confirm && <View style={styles.stack}>
      <Text style={ink}>{confirm.action==='approve' ? 'Recheck attendance and add to your private list?':'Close without further practice?'}</Text>
      <View style={styles.row}>
        <Action label={confirm.action==='approve' ? 'Verify and approve':'Confirm closure'} selected
          disabled={onlineOnly || (confirm.action==='approve' && dirty)} onPress={()=>{setConfirm(undefined);act(confirm);}}/>
        <Action label="Keep reviewing" disabled={busy} onPress={()=>setConfirm(undefined)}/>
      </View>
    </View>}
  </View>;
}

export function LessonRescue({api,context,offline,dark}:{api:ClassroomApi;context:TeachingContext;offline:boolean;dark:boolean}) {
  const [open,setOpen]=useState(false);
  const [board,setBoard]=useState<RescueList>();
  const [tab,setTab]=useState(0);
  const [showResults,setShowResults]=useState(false);
  const [pending,setPending]=useState(0);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const generation=useRef(0);
  const ink=dark ? styles.light:styles.ink;
  const run=useCallback(async (item?:RescueItem,decision?:Decision)=>{
    const id=++generation.current;
    setBusy(true);setNotice('');
    let message='',target:RescueState|undefined;
    try {
      const request=item && decision ? command(context,item,decision):null;
      if (request && (request.action==='edit' || request.action==='check') && onAndroid()) {
        const saved=await queueRescue(api.owner,context,request);
        target=saved.board?.items.find(i=>i.id===request.caseId)?.state;
        if (id!==generation.current) return;
        setBoard(saved.board);setPending(saved.pending.length);
      } else if (request) {
        if (offline) throw Error('Reconnect first.');
        if (item && ['approve','complete','recheck'].includes(request.action)) {
          await checkLocalEvidence(api,context,item);
          if (id!==generation.current) return;
        }
        const receipt=await api.rescueAction(request);
        if (receipt.eventId!==request.eventId) throw Error('Unexpected receipt.');
        target=receipt.state;
      }
      if (id!==generation.current) return;
      const data=await refreshRescues(api,context,offline);
      if (id!==generation.current) return;
      setBoard(data.board);setPending(data.pending.length);
      if (data.issue) {
        message=data.issue;
        await acknowledgeIssue(api.owner,context);
      } else if (target && !offline) message=outcomes[target] ?? (target==='draft' ? 'Draft saved.':'Saved.');
      if (!data.board) message='Open this list online first. Private pupil details expire at school midnight.';
      if (id===generation.current) {
        setNotice(message);
        if (!offline && (target==='recovered' || target==='support')) setShowResults(true);
        setTab(previous=>{
          const items=data.board?.items ?? [];
          if (target==='recovered' || target==='support' || target==='approved' || target==='practised') return 3;
          const preferred=target && (!outcomes[target] || offline) ? group(target) : previous;
          return items.some(i=>group(i.state)===preferred) ? preferred : group(items[0]?.state ?? 'candidate');
        });
      }
    } catch (error) {
      if (id!==generation.current) return;
      const changed=revoked(error) || [409,422].includes(statusOf(error) ?? 0);
      if (changed || !offline || error instanceof ClockError) setBoard(undefined);
      if (changed && onAndroid()) await rescueContexts(api.owner,c=>c.class_section_id!==context.class_section_id ||
        c.subject_id!==context.subject_id).catch(()=>{});
      if (id===generation.current) setNotice(changed ? 'Access or evidence changed. Refresh before continuing.' :
        error instanceof ClockError || error instanceof PendingEvidence ? error.message : 'Could not verify follow-ups. Check classroom sync and retry.');
    } finally { if (id===generation.current) setBusy(false); }
  },[api,context,offline]);
  const invalidate=useCallback(()=>{generation.current++;},[]);
  useEffect(()=>{
    if (open) void run();
    return invalidate;
  },[open,run,invalidate]);
  useEffect(()=>{
    if (!board || !open) return;
    const timer=setTimeout(()=>{setBoard(undefined);setNotice('School day ended. Refresh online.');},
      Math.max(0,Date.parse(board.dayExpiresAt)-Date.now()));
    return ()=>clearTimeout(timer);
  },[board,open]);
  if (!open) return <Action label="Missed Lesson Rescue" onPress={()=>setOpen(true)}/>;
  const items=board?.items.filter(i=>group(i.state)===tab) ?? [];
  return <View style={[styles.panel,{backgroundColor:dark?'#111C31':'#F3F5FE'}]}>
    <View style={styles.row}>
      <Text style={[styles.title,ink]}>Missed Lesson Rescue</Text>
      <Action label="Hide" disabled={busy} onPress={()=>{setOpen(false);setBoard(undefined);}}/>
    </View>
    <Text style={ink}>Private · Class 3 Maths · Regrouping</Text>
    {offline && <Text style={ink}>Offline · Saved evidence may have changed.</Text>}
    {pending>0 && <Text style={ink}>{pending} waiting for sync</Text>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={ink}>{notice}</Text>}
    {!!board?.warning && <Text style={ink}>{board.warning}</Text>}
    {!offline && <Action label="Refresh follow-ups" disabled={busy} onPress={()=>void run()}/>}
    {busy && <ActivityIndicator color={dark?'#C7D2FE':'#4338CA'}/>}
    {board && <>
      <View style={styles.row}>{tabs.map((label,i)=>
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:i===tab}}
          style={[styles.tab,i===tab && styles.active]} onPress={()=>setTab(i)} disabled={busy}>
          <Text style={[styles.tabLabel,i===tab?styles.light:ink]}>{label} · {board.items.filter(item=>group(item.state)===i).length}</Text>
        </Pressable>)}</View>
      {!items.length && <Text style={ink}>{tab===3 ? 'No open follow-ups.':'No pupils in this list.'}</Text>}
      {items.map(item=><RescueCard key={(item.id ?? item.enrollmentId)+item.state+item.revision+item.token}
        item={item} act={decision=>void run(item,decision)} offline={offline || pending>0} dark={dark} busy={busy}/>)}
      {tab===3 && !!board.results?.length && <>
        <Action label={showResults?'Hide results':'View results · '+board.results.length}
          disabled={busy} onPress={()=>setShowResults(value=>!value)}/>
        {showResults && board.results.map(result=><View key={result.id} style={styles.card}>
          <Text style={[styles.heading,ink]}>{result.rollNumber==null ? '' : result.rollNumber+' · '}{result.displayName}</Text>
          <Text style={ink}>{outcomes[result.state]}</Text>
          <Text style={ink}>{new Date(result.recheckedAt ?? result.assessedAt).toLocaleString()}</Text>
        </View>)}
      </>}
    </>}
  </View>;
}

const styles=StyleSheet.create({
  panel:{borderRadius:16,padding:14,gap:10,borderColor:'#959ED7',borderWidth:1},
  card:{borderTopColor:'#94A3B8',borderTopWidth:1,paddingTop:14,marginTop:4,gap:10},
  stack:{gap:10},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8},
  title:{fontSize:19,fontWeight:'700',flexGrow:1,flexShrink:1},
  heading:{fontSize:16,fontWeight:'700'},prompt:{fontSize:17,lineHeight:24},
  field:{flex:1,gap:6},input:{borderColor:'#94A3B8',borderWidth:1,padding:12,borderRadius:10,fontSize:16,minHeight:48},
  draft:{textAlignVertical:'top',minHeight:108,lineHeight:22},
  tab:{flexBasis:'46%',flexGrow:1,minHeight:48,padding:8,justifyContent:'center',borderWidth:1,borderRadius:10,borderColor:'#959ED7'},
  tabLabel:{fontSize:14,fontWeight:'600',textAlign:'center'},active:{backgroundColor:'#4338CA'},
  ink:{color:'#162344'},light:{color:'#F8FAFC'},
});
