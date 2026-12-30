import { weekFeedback } from './week';
import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import type { TeachingContext } from './client';
import { sameContext } from './classroom';
import { onAndroid } from './offline';
import type { ClassroomState } from './useClassroom';
import { Measurements } from './PilotPanel';
import { newTrial, restoreTrial } from './pilot';
import { Draft, startVote, followUp, refreshDraft, Replay, voteTarget, VoteRecord, VoteSummary, VoteTarget } from './vote';
import { s, VoteButton, VoteEditor } from './VoteEditor';

type Props={state:ClassroomState;context:TeachingContext};
type Session={target:VoteTarget;initial?:Draft};
const fits=(draft:Draft,target:VoteTarget)=>{
  const ids=new Set(draft.responses.map(r=>r.enrollmentId));
  return draft.itemDigest===target.kit.digest && ids.size===target.roster.length && target.roster.every(p=>ids.has(p.enrollmentId));
};

function Results({data}:{data:VoteSummary}) {
  const d=data;
  return <>
    <View style={s.card}>
      <Text style={s.name}>{d.skillTitle}</Text>
      <Text style={s.text}>{d.enrolled} enrolled · {d.present} present · {d.absent} absent</Text>
      <Text style={s.muted}>{d.first.answered} first answers · {d.fresh.answered} fresh answers</Text>
      <Text style={s.muted}>{d.first.unread} first unread · {d.fresh.unread} fresh unread</Text>
    </View>
    <View style={s.card}>
      <Text style={s.eyebrow}>SAME PUPILS · {d.matched} PAIRS</Text>
      {d.matched>0 ? <>
        <Text style={s.heading}>{d.firstCorrect}/{d.matched} → {d.freshCorrect}/{d.matched}</Text>
        <Text style={s.text}>{d.bothRight} both right · {d.improved} improved</Text>
        <Text style={s.text}>{d.regressed} right then wrong · {d.bothWrong} both wrong</Text>
      </> : <Text style={s.text}>No matched responses yet.</Text>}
      <Text style={s.muted}>{d.independentPairs?
        `Independent in both rounds · ${d.independentFirstCorrect}/${d.independentPairs} → ${d.independentFreshCorrect}/${d.independentPairs}`:
        'No independent pairs yet.'}</Text>
      <Text style={s.muted}>Immediate comparison only. Check again with an unseen problem in a week.</Text>
    </View>
    <View style={s.card}>
      <Text style={s.name}>Next checks</Text>
      <Text style={s.text}>{d.missedFresh} incorrect on the fresh item · Check regrouping</Text>
      <Text style={s.text}>{d.incomplete} present with incomplete work · Collect missing answers</Text>
      <Text style={s.text}>{d.fresh.assisted} assisted fresh answers · Recheck independently</Text>
      <Text style={s.muted}>These groups can overlap. Unread and missing answers are unscored.</Text>
    </View>
    {d.pilot && <View style={s.card}><Measurements metrics={d.pilot}/></View>}
  </>;
}

type ReplayProps=Props & {deliveryId:string;schoolDate:string;period:number;label?:string;openEditor:(session:Session)=>void};
export function ReplayButton({state,context,deliveryId,schoolDate,period,label,openEditor}:ReplayProps) {
  const [data,setData]=useState<Replay>();
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  useEffect(()=>{if(state.offline) setData(undefined);},[state.offline]);
  async function load(named=false) {
    if (!state.api || loading) return;
    setLoading(true);setError('');
    try { setData(await state.api.replay(deliveryId,named)); }
    catch { setData(undefined);setError('Replay unavailable. Check the current class, roster and access.'); }
    finally { setLoading(false); }
  }
  const review=data?.review, detail=data?.detail;
  const saved=state.votes.find(v=>v.deliveryEventId===detail?.deliveryEventId);
  function correct() {
    if (!detail || !review || !data?.canEdit) return;
    const target={deliveryEventId:detail.deliveryEventId,period,scope:context,schoolDate,
      confirmedAt:detail.confirmedAt,expiresAt:detail.syncUntil,roster:detail.roster,kit:review.items};
    const initial:Draft=saved?.state==='draft' && saved.draft.baseRevision===review.revision && fits(saved.draft,target)?
      saved.draft:{baseRevision:review.revision,itemDigest:review.items.digest,discussion:review.discussion,
        responses:detail.responses,step:'review'};
    setData(undefined);
    openEditor({target,initial});
  }
  if (state.offline) return null;
  return <>
    <VoteButton title={loading?'Loading replay…':label ?? 'Page Replay'} disabled={loading} onPress={()=>void load()}/>
    {!!error && <Text style={s.alert} accessibilityRole="alert">{error}</Text>}
    {!!data && <Modal visible animationType="slide" onRequestClose={()=>setData(undefined)}>
      <View style={s.outer}><View style={s.body}>
        <View style={s.line}>
          <Text style={s.heading}>Page Replay</Text>
          <VoteButton title="Close replay" onPress={()=>setData(undefined)}/>
        </View>
        <Text style={s.muted}>{context.class_name} · {context.section_name} · {context.subject_name}</Text>
        <Text style={s.muted}>{schoolDate} · Period {period}</Text>
        {!review ? <Text style={s.text}>No teacher-confirmed votes for this lesson.</Text> :
          <ScrollView contentContainerStyle={s.stack}>
            <Text style={s.name}>{review.items.first.edition} · {review.items.first.code} → {review.items.fresh.code}</Text>
            <Text style={s.muted}>{review.items.first.question} → {review.items.fresh.question} · Review {review.revision}</Text>
            <Results data={review.summary}/>
            <Text style={s.muted}>Discussion · {review.items.prompts[review.discussion]}</Text>
            {!state.preview && !detail && <VoteButton title="Show pupil responses" disabled={loading} onPress={()=>void load(true)}/>}
            {detail && <>
              <VoteButton title="Hide pupil responses" onPress={()=>setData({...data,detail:undefined})}/>
              {data.canEdit && onAndroid() && <VoteButton title="Correct responses" selected
                disabled={saved?.state==='pending'} onPress={correct}/>}
              {detail.roster.map(pupil=>{
                const row=detail.responses.find(r=>r.enrollmentId===pupil.enrollmentId);
                const week=detail.week?.[pupil.enrollmentId];
                return row && <View key={pupil.enrollmentId} style={s.card}>
                  <Text style={s.name}>{pupil.rollNumber ?? '—'} · {pupil.displayName}</Text>
                  <Text style={s.text}>{followUp(row,review.items,detail.outcomes[pupil.enrollmentId])}</Text>
                  {week && <Text style={s.muted}>{weekFeedback(week)}</Text>}
                </View>;
              })}
            </>}
          </ScrollView>}
      </View></View>
    </Modal>}
  </>;
}

function status(record:VoteRecord) {
  if (record.state==='synced') return `Synchronized · Review ${record.receipt.revision}`;
  if (record.state==='review') return 'Needs review · Check assignment, roster and the latest Page Replay';
  return record.state==='pending'?'Pending sync':'Private draft';
}

export function VotePanel({state,context,history}:Props & {
  history?:{deliveryId:string;period:number;schoolDate:string}
}) {
  const [session,setSession]=useState<Session>();
  const records=state.votes.filter(row=>sameContext(context,row.scope));
  const targets=state.events.filter(d=>sameContext(d.scope,context)).flatMap(d=>
    state.available.map(p=>voteTarget(p,d)).filter((target):target is VoteTarget=>!!target));
  const target=session?.target;
  const valid=target && (session.initial?.baseRevision || targets.some(t=>t.deliveryEventId===target.deliveryEventId &&
    t.kit.digest===target.kit.digest && t.roster.length===target.roster.length &&
    t.roster.every((p,i)=>p.enrollmentId===target.roster[i].enrollmentId)));
  const editor=valid && session ? <VoteEditor state={state} {...session} close={()=>setSession(undefined)}/> : null;
  if (history) return <>
    <ReplayButton state={state} context={context} {...history} openEditor={setSession}/>
    {editor}
  </>;
  if (!targets.length && !records.length) return null;
  return <View style={{gap:10,backgroundColor:'#F3F6FC',borderRadius:14,padding:12}}>
    <Text style={s.name}>One-Phone Class Vote</Text>
    {targets.map(t=>{
      const saved=records.find(r=>r.deliveryEventId===t.deliveryEventId);
      if (saved && saved.state!=='draft' && saved.state!=='review') return null;
      const initial=saved?.state==='draft'?saved.draft:saved?.state==='review'?
        {...saved.request,trial:saved.request.pilot && restoreTrial(saved.request.pilot),step:'review' as const}:undefined;
      if (initial?.baseRevision) return null;
      if (initial && !fits(initial,t)) {
        if (initial.itemDigest!==t.kit.digest) return <Text key={t.deliveryEventId} style={s.alert}>
          Questions changed. Check the original lesson in Page Replay.
        </Text>;
        return <View key={t.deliveryEventId} style={{gap:8}}>
          <Text style={s.alert}>Roster changed. Keep answers only for matching enrollments. New pupils start blank. Review both rounds again.</Text>
          <VoteButton title="Review updated roster" onPress={()=>setSession({target:t,initial:refreshDraft(t,initial)})}/>
        </View>;
      }
      return <View key={t.deliveryEventId} style={{gap:8}}>
        <VoteButton title={`${saved?'Resume':'Start'} vote · Period ${t.period}`} selected
          onPress={()=>setSession({target:t,initial})}/>
        {!saved && t.pilot && <VoteButton title={'Start timed pilot · Period '+t.period}
          onPress={()=>setSession({target:t,initial:{...startVote(t),trial:newTrial()}})}/>}
      </View>;
    })}
    {records.map(r=><View key={r.deliveryEventId} style={{gap:8}}>
      <Text style={s.text} accessibilityLiveRegion="polite">{r.schoolDate} · Period {r.period} · {status(r)}</Text>
      {r.state==='synced' && <ReplayButton state={state} context={context} deliveryId={r.receipt.deliveryId}
        schoolDate={r.schoolDate} period={r.period} openEditor={setSession}/>}
      {r.state==='draft' && r.draft.baseRevision>0 && <Text style={s.muted}>Resume corrections in Delivery history → Page Replay.</Text>}
    </View>)}
    {records.some(r=>r.state==='pending') && !state.offline &&
      <VoteButton title="Retry vote sync" onPress={()=>void state.sync()}/>}
    {editor}
  </View>;
}
