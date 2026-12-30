import { cameraAvailable } from './camera';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Modal, ScrollView, Text, View } from 'react-native';
import { saveVote } from './offline';
import type { ClassroomState } from './useClassroom';
import { Cell, Discussion, Draft, Item, letters, mark, Pupil, Round, startVote, tally, VoteRow, VoteTarget } from './vote';

import { s, VoteButton } from './VoteControls';
import { CardCheck, PilotFeedback, PilotSetup } from './PilotControls';
import { checkpoint, Observation, ready, resume, Trial } from './pilot';
export { s, VoteButton } from './VoteControls';

type Mark=Cell['value']|'help';
type RowProps={compare?:(id:string)=>void;obs?:Observation;pupil:Pupil;row:VoteRow;round:Round;item:Item;update:(id:string,value:Mark)=>void};
const AnswerRow=memo(function AnswerRow({pupil,row,round,item,update,compare,obs}:RowProps) {
  const cell=row[round], absent=cell.value==='absent';
  const name=`${pupil.rollNumber ?? '—'} · ${pupil.displayName}`;
  function option(value:Mark,title:string,selected:boolean) {
    return <VoteButton key={value} title={title} label={name+' · '+title} small selected={selected}
      onPress={()=>update(row.enrollmentId,value)}/>;
  }
  return <View style={s.card}>
    <View style={s.line}>
      <Text style={[s.name,s.flex]}>{name}</Text>
      {option('absent',absent?'Absent · undo':'Absent',absent)}
    </View>
    {!absent && <>
      <View style={s.answers}>
        {letters.map((key,i)=>option(key,key+' · '+item.options[i],cell.value===key))}
      </View>
      <View style={s.line}>
        {option('unanswered','No answer',cell.value==='unanswered')}
        {option('unread','Unread',cell.value==='unread')}
        {cell.help && option('help',cell.help==='assisted'?'With help':'Independent',cell.help==='assisted')}
      </View>
      {cell.help && !obs && compare && <VoteButton small title="Compare card" label={name+' · Compare card'}
        onPress={()=>compare(row.enrollmentId)}/>}
    </>}
    {obs && <Text style={s.muted}>{obs.manual!==cell.value?'Manual tally changed · excluded':
      obs.read==='rejected'?'Rejected card':obs.read==='unread'?'Unread card':obs.read===cell.value?'Card matched':
      'Card misread · manual kept'}</Text>}
  </View>;
});

function Question({item}:{item:Item}) {
  return <View style={s.center}>
    <Text style={[s.white,s.large]}>{item.question} = ?</Text>
    <View style={s.line}>{letters.map((key,i)=>
      <Text key={key} style={s.choice}>{key} · {item.options[i]}</Text>)}</View>
  </View>;
}

const headings={first:'First vote',discussion:'Discuss',fresh:'Fresh question',review:'Teacher review'};
type Props={state:ClassroomState;target:VoteTarget;initial?:Draft;close:()=>void};
export function VoteEditor({state,target,initial,close}:Props) {
  const [draft,setDraft]=useState<Draft>(()=>resume(initial ?? startVote(target)));
  const [card,setCard]=useState<string>();
  const trial=draft.trial;
  const canScan=!!trial && state.cardQaEnabled && !state.offline && cameraAvailable();
  const latest=useRef(draft);
  const [display,setDisplay]=useState(false);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const finishing=useRef(false);
  const [expired,setExpired]=useState(false);
  const {kit,roster,scope}=target;
  const step=draft.step;
  const first=tally(draft.responses,'first'),fresh=tally(draft.responses,'fresh');
  const suggested:Discussion=first.B>=3?'exchange':'compare';
  const rosterById=new Map(roster.map(p=>[p.enrollmentId,p]));
  const round=step==='fresh'?'fresh':'first';
  const counts=round==='first'?first:fresh;
  const collecting=step==='first' || step==='fresh';
  const api=state.api;
  const setVotes=state.setVotes;
  useEffect(()=>{
    const timer=setTimeout(()=>{setDisplay(false);setExpired(true);},Math.max(0,Date.parse(target.expiresAt)-Date.now()));
    return ()=>clearTimeout(timer);
  },[target.expiresAt]);

  // Use the last edit even when two taps arrive before React has rendered.
  const edit=useCallback((patch:Partial<Draft>,pause=false)=>{
    if (finishing.current || !api) return;
    const next=checkpoint(latest.current,patch,pause);
    latest.current=next;
    setDraft(next);
    void saveVote(api.owner,target,next).then(rows=>{
      if (latest.current===next) { setVotes(rows); setMessage(''); }
    }).catch(()=>setMessage('Could not save the draft. Retry before closing.'));
  },[api,target,setVotes]);
  const change=(patch:Partial<Trial>)=>{
    const p=latest.current.trial;
    if (p) edit({trial:{...p,...patch}});
  };
  useEffect(()=>{
    if (!canScan) setCard(undefined);
  },[canScan]);
  useEffect(()=>{
    if (!trial?.begun) return;
    const listener=AppState.addEventListener('change',activity=>{
      if (activity==='background') setCard(undefined);
      edit({},activity!=='active');
    });
    return ()=>listener.remove();
  },[edit,trial?.begun]);
  function compare(read?:Observation['read']) {
    const manual=draft.responses.find(row=>row.enrollmentId===card)?.[round].value;
    if (card && trial && read && manual && manual.length===1) {
      change({observations:[...trial.observations,{round,enrollmentId:card,manual:manual as Observation['manual'],read}]});
    }
    setCard(undefined);
  }
  const update=useCallback((id:string,value:Mark)=>{
    const old=latest.current;
    const round=old.step==='first'?'first':'fresh';
    const selected=old.responses.find(row=>row.enrollmentId===id);
    const apply=()=>edit({responses:old.responses.map(row=>row.enrollmentId===id?mark(row,round,value):row)});
    if (value==='absent' && selected && selected.first.value!=='absent' &&
        (selected.first.value!=='unanswered' || selected.fresh.value!=='unanswered')) {
      Alert.alert('Mark absent for this lesson?', 'This clears both responses for this pupil.',[
        {text:'Keep responses',style:'cancel'},{text:'Mark absent',onPress:apply},
      ]);
    } else apply();
  },[edit]);

  async function finish(confirm:boolean) {
    if (!api || finishing.current) return;
    finishing.current=true;
    setBusy(true);
    try {
      const rows=await saveVote(api.owner,target,checkpoint(latest.current,{},true),confirm);
      setVotes(rows);
      close();
      if (confirm) void state.sync();
    } catch {
      finishing.current=false;
      setBusy(false);
      setMessage('Could not save. Check the class, device time and secure storage, then retry.');
    }
  }
  const back=()=>card?setCard(undefined):display?setDisplay(false):expired?close():void finish(false);
  const prompt=kit.prompts[draft.discussion ?? suggested];
  const proceed=()=>edit({step:step==='first'?'discussion':step==='discussion'?'fresh':'review'});
  return <Modal visible onRequestClose={back} animationType="slide">
    {expired ? <View style={s.center}>
      <Text>Roster access expired. Refresh online.</Text><VoteButton title="Close" onPress={close}/>
    </View> : card && canScan && api ? <CardCheck api={api} context={scope} finish={compare}/> : display ? <View style={s.display}>
      {collecting ? <Question item={kit[round]}/> : <Text style={[s.large,s.white]}>{prompt}</Text>}
      <VoteButton title="Return to teacher" onPress={()=>setDisplay(false)}/>
    </View> : <View style={s.outer}>
      <View style={s.body}>
        <View style={s.line}>
          <View style={s.flex}>
            <Text style={s.eyebrow}>CLASS VOTE   /   PERIOD {target.period}</Text>
            <Text style={s.heading}>{trial && !trial.begun?'Pilot setup':headings[step]}</Text>
          </View>
          <VoteButton title="Save & close" disabled={busy} onPress={()=>void finish(false)}/>
        </View>
        <Text style={s.muted}>{scope.class_name} · {scope.section_name} · {scope.subject_name} · {target.schoolDate}</Text>
        {!!message && <Text style={s.alert} accessibilityRole="alert">{message}</Text>}
        {trial && !trial.begun ? <PilotSetup trial={trial} change={change} cards={canScan} skip={()=>edit({trial:undefined})}/> : <>
        {trial && <Text style={s.eyebrow}>{step==='discussion'?'TIMER PAUSED':'TIMED PILOT'} · {trial.observations.length} card checks</Text>}
        {collecting ? <>
          <View style={s.line}>
            <View style={s.flex}>
              <Text style={s.heading}>{kit[round].question} = ?</Text>
              <Text style={s.muted}>{counts.answered} answers · {counts.unread} unread · {counts.absent} absent</Text>
            </View>
            <VoteButton title="Show class" onPress={()=>setDisplay(true)}/>
          </View>
          <FlatList key={round} style={s.flex} data={draft.responses} keyExtractor={row=>row.enrollmentId}
            initialNumToRender={6} windowSize={5} renderItem={({item})=>
              <AnswerRow pupil={rosterById.get(item.enrollmentId)!} row={item} round={round} item={kit[round]} update={update}
                compare={canScan?setCard:undefined} obs={trial?.observations.find(o=>o.enrollmentId===item.enrollmentId && o.round===round)}/>}/>
        </> : <ScrollView style={s.flex} contentContainerStyle={s.stack}>
          {step==='discussion' ? <>
            <Text style={s.name}>First vote · {first.answered} answers</Text>
            <Text style={s.muted}>{letters.map((key,i)=>kit.first.options[i]+' → '+first[key]).join('     ')}</Text>
            <Text style={s.text}>{suggested==='exchange' ?
              `${first.B} chose 36. They may have subtracted the smaller digit in each column. Ask them to model the exchange.` :
              'Ask pupils to compare their reasoning before trying a different question.'}</Text>
            <Text style={s.name}>Approve a prompt or use your own aloud</Text>
            {([suggested,suggested==='exchange'?'compare':'exchange','teacher'] as Discussion[]).map(key=>
              <VoteButton key={key} title={key==='teacher'?'Use my own prompt aloud':kit.prompts[key]}
                selected={draft.discussion===key} onPress={()=>edit({discussion:key})}/>)}
            <VoteButton title="Show approved prompt" disabled={!draft.discussion} onPress={()=>setDisplay(true)}/>
          </> : <>
            <Text style={s.name}>{kit.first.skillTitle} · {roster.length} pupils</Text>
            <Text style={s.text}>Check responses before confirming. Only mark a pupil absent if you know they missed this lesson. Everyone else counts as present for this vote. School attendance stays unchanged.</Text>
            <Text style={s.muted}>First · {first.answered} answers · {first.unread} unread · {first.assisted} helped</Text>
            <Text style={s.muted}>Fresh · {fresh.answered} answers · {fresh.unread} unread · {fresh.assisted} helped</Text>
            <Text style={s.name}>{first.absent} absent · {draft.responses.filter(r=>r.first.help && r.fresh.help).length} matched pairs</Text>
            <View style={s.line}>
              <VoteButton title="Edit first vote" onPress={()=>edit({step:'first'})}/>
              <VoteButton title="Edit fresh vote" onPress={()=>edit({step:'fresh'})}/>
            </View>
            {trial && <PilotFeedback trial={trial} change={change}/>}
            {draft.responses.map(row=>{
              const pupil=rosterById.get(row.enrollmentId)!;
              return <View key={row.enrollmentId} style={s.card}>
                <Text style={s.name}>{pupil.rollNumber ?? '—'} · {pupil.displayName}</Text>
                <Text style={s.text}>{(['first','fresh'] as Round[]).map(r=>{
                  const c=row[r];
                  return c.help?`${c.value} · ${kit[r].options[letters.indexOf(c.value as typeof letters[number])]}${c.help==='assisted'?' with help':''}`:c.value;
                }).join('   →   ')}</Text>
              </View>;
            })}
          </>}
        </ScrollView>}
        <View style={s.line}>
          {step!=='first' && <VoteButton title="Back" disabled={busy}
            onPress={()=>edit({step:step==='discussion'?'first':step==='fresh'?'discussion':'fresh'})}/>}
          {step==='review' ? <VoteButton title={draft.baseRevision?'Confirm correction':'Confirm reviewed votes'}
            selected disabled={busy || !draft.discussion || (!!trial && !ready(trial))} onPress={()=>void finish(true)}/> :
            <VoteButton title={step==='first'?'Discuss answers':step==='discussion'?'Start fresh question':'Review votes'}
              selected disabled={busy || (step==='discussion' && !draft.discussion)} onPress={proceed}/>}
        </View>
        </>}
      </View>
    </View>}
  </Modal>;
}
