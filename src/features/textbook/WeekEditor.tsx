import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Text, TextInput, View } from 'react-native';
import type { ClassroomApi } from './classroom';
import { onAndroid } from './offline';
import { s, VoteButton } from './VoteControls';
import { saveWeek, WeekDraft, weekRequest } from './weekOffline';
import { WeekBody, WeekValue, weekLabels as labels } from './week';

type Props={api:ClassroomApi;initial:WeekDraft;close:(confirmed:boolean)=>void};
export function WeekEditor({api,initial,close}:Props) {
  const [draft,setDraft]=useState(initial);
  const latest=useRef(initial);
  const {ticket,context}=draft;
  const [expired,setExpired]=useState(false);
  const [busy,setBusy]=useState(false);
  const [display,show]=useState(false);
  const [review,setReview]=useState(ticket.baseRevision>0);
  const [error,setError]=useState('');
  const pending=useRef<WeekBody|undefined>(undefined);
  const locked=useRef(false);
  const names=new Map(ticket.roster.map(r=>[r.enrollmentId,r]));
  const independent=draft.answers.filter(a=>typeof a.value==='number').length;
  useEffect(()=>{
    const id=setTimeout(()=>setExpired(true),Math.max(0,Date.parse(ticket.expiresAt)-Date.now()));
    return ()=>clearTimeout(id);
  },[ticket.expiresAt]);
  function edit(patch:Partial<WeekDraft>) {
    if (locked.current) return;
    pending.current=undefined;
    const next={...latest.current,...patch};
    latest.current=next;
    setDraft(next);
    if (onAndroid()) void saveWeek(api.owner,next).catch(()=>setError('Draft not saved. Check device storage.'));
  }
  function mark(enrollmentId:string,value:WeekValue) {
    edit({answers:latest.current.answers.map(a=>a.enrollmentId===enrollmentId?{enrollmentId,value}:a)});
  }
  async function finish(confirm:boolean) {
    if (locked.current) return;
    setBusy(true);
    locked.current=true;
    try {
      if (onAndroid()) await saveWeek(api.owner,latest.current,confirm);
      else if (confirm) {
        const body=pending.current ?? weekRequest(latest.current);
        pending.current=body;
        const receipt=await api.reviewWeek(body);
        if (receipt.eventId!==body.eventId || receipt.checkId!==body.checkId ||
            receipt.revision!==body.baseRevision+1) throw Error('Receipt mismatch');
      }
      close(confirm);
    } catch {
      setError('Could not save this check. Retry or refresh the report to check the latest review.');
      locked.current=false;setBusy(false);
    }
  }
  const back=()=>display?show(false):expired?close(false):void finish(false);
  return <Modal visible onRequestClose={back}>
    {expired?<View style={s.center}><Text style={s.text}>The school day has ended.</Text>
      <VoteButton title="Close" onPress={()=>close(false)}/></View>:
    display?<View style={s.display}>
      <Text style={[s.large,s.white]}>{ticket.question} = ?</Text>
      <VoteButton title="Return to teacher" onPress={()=>show(false)}/>
    </View>:<View style={[s.outer,s.body]}>
      <View style={s.line}>
        <Text style={s.eyebrow}>ONE WEEK LATER · {context.section_name} · {ticket.due}</Text>
        <VoteButton title={onAndroid()?'Save & close':'Close without saving'} disabled={busy} onPress={back}/>
      </View>
      <View style={s.line}>
        <Text style={s.heading}>{ticket.question} = ?</Text>
        {!review && ticket.baseRevision===0 && <VoteButton title="Show question" onPress={()=>show(true)}/>}
      </View>
      <Text style={s.muted}>{independent} independent · {draft.answers.length-independent} without independent answers</Text>
      {!!error && <Text style={s.alert} accessibilityRole="alert">{error}</Text>}
      <FlatList key={String(review)} style={s.flex} data={draft.answers} keyExtractor={a=>a.enrollmentId}
        keyboardShouldPersistTaps="handled" ListHeaderComponent={review?<View style={s.card}>
          <Text style={s.name}>Was this question new to the class?</Text>
          <Text style={s.muted}>Previously seen questions cannot count toward expansion.</Text>
          <VoteButton title="Yes, unseen" disabled={ticket.unseen===false} selected={draft.unseen===true}
            onPress={()=>edit({unseen:true})}/>
          <VoteButton title="Seen before or unsure" selected={draft.unseen===false} onPress={()=>edit({unseen:false})}/>
        </View>:<Text style={[s.text,{marginBottom:12}]}>{ticket.baseRevision?'Correct transcription errors only. Keep the original independent attempt.':'Ask once without hints. Enter each independent answer in digits. Mark any help separately.'}</Text>}
        renderItem={({item:a})=>{
          const pupil=names.get(a.enrollmentId)!;
          const name=(pupil.rollNumber ?? '—')+' · '+pupil.displayName;
          return <View style={s.card}>
            <View style={s.line}>
              <Text style={s.name}>{name}</Text>
              {review?<Text style={s.text}>{typeof a.value==='number'?String(a.value):labels[a.value]}</Text>:
                <TextInput accessibilityLabel={name+' · Answer'} keyboardType="number-pad"
                  editable={!busy} value={typeof a.value==='number'?String(a.value):''} placeholder="Answer" placeholderTextColor="#526188"
                  style={[s.text,{backgroundColor:'#EDF2FA',borderRadius:8,padding:12,minWidth:94}]}
                  onChangeText={text=>{if (/^\d{0,2}$/.test(text)) mark(a.enrollmentId,text?Number(text):'unanswered');}}/>}
            </View>
            {!review && <View style={s.answers}>
              {(Object.keys(labels) as (keyof typeof labels)[]).map(v=>
                <VoteButton key={v} title={labels[v]} label={name+' · '+labels[v]} small selected={a.value===v}
                  onPress={()=>mark(a.enrollmentId,v)}/>)}
            </View>}
          </View>;
        }}/>
      {review?<View style={s.line}>
        <VoteButton title="Edit answers" disabled={busy} onPress={()=>setReview(false)}/>
        <VoteButton title={ticket.baseRevision?'Confirm correction':'Confirm week check'} selected disabled={busy || draft.unseen===null}
          onPress={()=>void finish(true)}/>
      </View>:<VoteButton title="Review week check" selected onPress={()=>setReview(true)}/>}
    </View>}
  </Modal>;
}
