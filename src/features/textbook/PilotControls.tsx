import { cameraModule } from './camera';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import type { ClassroomApi } from './classroom';
import type { TeachingContext } from './client';
import { feedbackLabels, issueLabels, Observation, readCard, Trial, validPrep } from './pilot';
import { printCards } from './print';
import { s, VoteButton } from './VoteControls';

type Props={trial:Trial;change:(patch:Partial<Trial>)=>void};
export function PilotSetup({trial,change,cards,skip}:Props & {cards:boolean;skip:()=>void}) {
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.stack}>
    <Text style={s.name}>Time this lesson</Text>
    <Text style={s.text}>Enter measured preparation times in whole seconds. Use your usual time recorded before the trial. Enter 0 only for a measured zero.</Text>
    {(['usual','actual'] as const).map(k=>{
      const label=k==='usual'?'Usual preparation (seconds)':'This lesson (seconds)';
      return <View key={k}>
        <Text style={s.muted}>{label}</Text>
        <TextInput accessibilityLabel={label} keyboardType="number-pad" value={trial[k]} maxLength={5}
          style={[s.card,s.text,{minHeight:48}]} onChangeText={value=>change({[k]:value})}/>
      </View>;
    })}
    <Text style={s.muted}>Both voting rounds and teacher review are timed separately. Discussion is excluded. Save &amp; close pauses the timer.</Text>
    {cards && <VoteButton title="Print reusable A–D cards" onPress={()=>void printCards()}/>}
    <VoteButton title="Begin collection" disabled={!validPrep(trial)} selected onPress={()=>change({begun:true})}/>
    <VoteButton title="Continue without timing" onPress={skip}/>
  </ScrollView>;
}

export function PilotFeedback({trial,change}:Props) {
  return <View style={s.card}>
    <Text style={s.name}>Teacher feedback · required</Text>
    <View style={s.answers}>
      {(Object.keys(feedbackLabels) as (keyof typeof feedbackLabels)[]).map(feedback=>
        <VoteButton key={feedback} title={feedbackLabels[feedback]} small selected={trial.feedback===feedback}
          onPress={()=>change({feedback})}/>)}
    </View>
    <Text style={s.muted}>Main issue</Text>
    <View style={s.answers}>
      {(Object.keys(issueLabels) as (keyof typeof issueLabels)[]).map(issue=>
        <VoteButton key={issue} title={issueLabels[issue]} small selected={trial.issue===issue} onPress={()=>change({issue})}/>)}
    </View>
    {trial.interrupted && <Text style={s.alert}>Timer interrupted. This lesson will be flagged in the report.</Text>}
  </View>;
}

export function CardCheck({api,context,finish}:{api:ClassroomApi;context:TeachingContext;finish:(value?:Observation['read'])=>void}) {
  const { CameraView, useCameraPermissions }=cameraModule();
  const [permission,request]=useCameraPermissions();
  const [allowed,setAllowed]=useState(false);
  const [fault,setFault]=useState(false);
  const lock=useRef(false);
  function done(value?:Observation['read']) {
    if (lock.current) return;
    lock.current=true;
    finish(value);
  }
  useEffect(()=>{
    let current=true;
    void api.list(context).then(data=>{
      if (current && data.cardQaEnabled) setAllowed(true);
      else if (current) setFault(true);
    }).catch(()=>{if (current) setFault(true);});
    return ()=>{current=false;};
  },[api,context]);
  return <View style={[s.outer,s.body]}>
    <Text style={s.heading}>Compare one card</Text>
    <Text style={s.text}>Point at the card only. Your manual answer stays in place.</Text>
    {fault ? <Text style={s.alert}>Scanning unavailable. Continue manually.</Text> :
      !allowed ? <Text style={s.muted}>Checking scan access…</Text> :
      !permission?.granted ? <VoteButton title="Allow camera access" onPress={async()=>{
        try { if (!(await request()).granted) setFault(true); } catch { setFault(true); }
      }}/> : <>
        <CameraView style={s.flex} facing="back" barcodeScannerSettings={{barcodeTypes:['qr']}}
          onMountError={()=>setFault(true)} onBarcodeScanned={({data})=>done(readCard(data))}/>
        <View style={s.line}>
          <VoteButton title="Unread card" onPress={()=>done('unread')}/>
          <VoteButton title="Reject card" onPress={()=>done('rejected')}/>
        </View>
      </>}
    <VoteButton title="Return to manual entry" onPress={()=>done()}/>
  </View>;
}
