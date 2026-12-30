import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { TeachingContext } from './client';
import type { ClassroomApi } from './classroom';
import { checks, Decision, DecisionBody, DecisionReview, outcomes, section, WeekResult } from './week';
import { s, VoteButton } from './VoteControls';

const statusLabels={scheduled:'Scheduled',due:'Due today',missed:'No confirmed check received',confirmed:'Confirmed',
  incomplete:'Incomplete comparison',changed:'Original review changed · repeat the trial'};
export function WeekResults({week:w,open}:{week:WeekResult;open?:(id:string)=>void}) {
  const a=w.summary;
  return <View style={{borderTopWidth:1,borderColor:'#D7DEEA',paddingTop:12,gap:8}}>
    <Text style={s.eyebrow}>WEEK CHECK · {w.due}</Text>
    <Text style={s.name}>{statusLabels[w.status]}{w.revision?' · Review '+w.revision:''}</Text>
    {a && <>
      {!a.unseen && <Text style={s.alert}>Question previously seen or unverified. Excluded from comparison.</Text>}
      {a.matched>0?<><Text style={s.muted}>Same pupils, independent in all three rounds · First → Fresh → Week</Text>
        <Text style={s.heading}>{a.firstCorrect}/{a.matched} → {a.freshCorrect}/{a.matched} → {a.weekCorrect}/{a.matched}</Text>
        <Text style={s.text}>{a.remainingWrong} incorrect at one week · {a.stillWrong} also missed the fresh item · {a.newErrors} previously correct · {a.recovered} recovered</Text></>:
        <Text style={s.text}>No valid three-round comparison.</Text>}
      <Text style={s.text}>{a.missing} without a complete independent comparison</Text>
      <Text style={s.muted}>This week · {a.independent} independent ({a.wrong} wrong) · {a.absent} absent · {a.unanswered} blank · {a.unread} unread · {a.assisted} assisted · {a.outsideRoster} left the roster</Text>
      <Text style={s.muted}>Item v{a.itemVersion} · Revisit errors and collect missing evidence separately.</Text>
    </>}
    {w.deliveryId && open && <VoteButton title={a?'Review recorded week check':'Open week check'}
      onPress={()=>open(w.deliveryId!)}/>}
  </View>;
}

type Props={api:ClassroomApi;context:TeachingContext;review:DecisionReview;reload:()=>void};
export function PilotDecision({api,context,review:r,reload}:Props) {
  const [verified,setVerified]=useState<Decision['checks']>({field:false,records:false,access:false,privacy:false,phone:false});
  const [choice,choose]=useState<Decision['outcome']>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const request=useRef<DecisionBody|undefined>(undefined);
  const ready=r.validSections>=2 && Object.values(verified).every(Boolean);
  const last=r.latest;
  async function submit() {
    if (!choice || busy || (choice==='expand' && !ready)) return;
    setBusy(true);setError(false);
    try {
      const body=request.current ?? {...section(context),group:r.group,evidence:r.evidence,baseRevision:r.revision,
        eventId:Crypto.randomUUID(),checks:verified,outcome:choice};
      request.current=body;
      const saved=await api.decidePilot(body);
      if (saved.eventId!==body.eventId || saved.revision!==r.revision+1) throw Error('Receipt mismatch');
      reload();
    } catch {setError(true);} finally {setBusy(false);}
  }
  return <View style={s.card}>
    <Text style={s.name}>Principal decision</Text>
    <Text style={s.text}>{r.validSections} sections with independent week checks</Text>
    {r.validSections<2 && <Text style={s.alert}>Incomplete pilot · defer expansion.</Text>}
    {r.timingIssues>0 && <Text style={s.muted}>{r.timingIssues} interrupted or slow lessons. Review teacher feedback and timing before deciding.</Text>}
    {last && <>
      <Text style={r.stale?s.alert:s.name}>{r.stale?'Evidence changed · previous decision':'Recorded decision'} · {outcomes[last.outcome]} · {last.decidedAt.slice(0,10)}</Text>
      {(!last.checks.field || !Object.values(last.checks).every(Boolean)) &&
        <Text style={s.muted}>{last.checks.field?'Field checks incomplete':'Demo only'} · defer expansion.</Text>}
    </>}
    {r.canDecide && <>
      <Text style={s.muted}>Confirm only what you verified. This records a decision without enabling features or changing school access.</Text>
      {(Object.keys(checks) as (keyof typeof checks)[]).map(k=>
        <VoteButton key={k} title={(verified[k]?'✓ ':'')+checks[k]} selected={verified[k]} small disabled={busy}
          onPress={()=>{request.current=undefined;choose(undefined);setVerified({...verified,[k]:!verified[k]});}}/>)}
      {!ready && <Text style={s.muted}>Expansion requires two sections with matched week checks and all five field checks.</Text>}
      <View style={s.answers}>
        {(Object.keys(outcomes) as Decision['outcome'][]).map(k=>
          <VoteButton key={k} title={outcomes[k]} small disabled={busy || (k==='expand' && !ready)} selected={choice===k}
            onPress={()=>{request.current=undefined;choose(k);}}/>)}
      </View>
      {choice && <VoteButton title={'Record decision · '+outcomes[choice]} disabled={busy} selected onPress={()=>void submit()}/>}
      {error && <Text style={s.alert} accessibilityRole="alert">Decision unconfirmed. Retry or refresh to check the latest evidence.</Text>}
    </>}
  </View>;
}
