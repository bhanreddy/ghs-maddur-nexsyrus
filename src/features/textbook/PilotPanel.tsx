import { PilotDecision, WeekResults } from './PilotDecision';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { TeachingContext } from './client';
import type { ClassroomApi } from './classroom';
import { feedbackLabels, issueLabels, Metrics, PilotLesson, PilotReport } from './pilot';
import { s, VoteButton } from './VoteControls';

const seconds=(ms:number)=>(ms/1000).toFixed(1)+'s';
export function Measurements({metrics:m}:{metrics:Metrics}) {
  const total=m.firstMs+m.freshMs+m.reviewMs;
  return <>
    <Text style={s.text}>Prep · {m.usualPrepSeconds}s usual → {m.lessonPrepSeconds}s this lesson</Text>
    <Text style={s.muted}>First {seconds(m.firstMs)} · Fresh {seconds(m.freshMs)} · Review {seconds(m.reviewMs)}</Text>
    <Text style={s.name}>{seconds(total)} total · {m.interrupted?'Interrupted timer · exclude from target':
      total<120000?'Under 2 minutes':'2-minute target missed'}</Text>
    <Text style={s.text}>{feedbackLabels[m.feedback]} · {issueLabels[m.issue]}</Text>
    <Text style={s.muted}>{m.entryCorrections} choices changed before confirmation · {m.corrections} corrections after review</Text>
    {(m.scansExcluded || m.corrections>0) && (m.scans.first.opportunities+m.scans.fresh.opportunities)>0 &&
      <Text style={s.muted}>Card checks excluded · {m.scansExcluded?'Scanning disabled at sync':'Review corrected'}</Text>}
    {(['first','fresh'] as const).map(round=>{
      const c=m.scans[round];
      return c.opportunities>0 && <Text style={s.muted} key={round}>{round==='first'?'First':'Fresh'} cards · {c.opportunities} tried · {c.accepted} read · {c.misread} misread · {c.unread} unread · {c.rejected} rejected · {c.changed} tally changes</Text>;
    })}
  </>;
}
function Lesson({name,lesson:d,openWeek}:{name:string;lesson:PilotLesson;openWeek?:(id:string)=>void}) {
  return <View style={s.card}>
    <Text style={s.eyebrow}>Section {name} · {d.day} · Period {d.period} · Review {d.revision}</Text>
    <Text style={s.text}>{d.enrolled} enrolled · {d.present} present · {d.absent} absent</Text>
    <Text style={s.heading}>{d.matched?`${d.firstCorrect}/${d.matched} → ${d.freshCorrect}/${d.matched}`:'No matched pairs'}</Text>
    <Text style={s.muted}>{d.matched} matched · {d.independentPairs} independent in both rounds</Text>
    {d.matched>0 && <Text style={s.muted}>{d.bothRight} both right · {d.improved} improved · {d.regressed} right then wrong · {d.bothWrong} both wrong</Text>}
    <Text style={s.text}>{d.missedFresh} incorrect on fresh item · {d.incomplete} incomplete</Text>
    <Text style={s.muted}>{d.firstOnly} first only · {d.freshOnly} fresh only · {d.neither} neither · {d.unread} unread responses</Text>
    <Measurements metrics={d.metrics}/>
    {d.week && <WeekResults week={d.week} open={openWeek}/>}
  </View>;
}

export function PilotPanel({api,context,openWeek}:{api:ClassroomApi;context:TeachingContext;openWeek?:(id:string)=>void}) {
  const [data,setData]=useState<PilotReport>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  async function load() {
    setData(undefined);setBusy(true);setError(false);
    try {setData(await api.pilot(context));} catch {setError(true);} finally {setBusy(false);}
  }
  if (!data) return <View style={{gap:8}}>
    <VoteButton title={busy?'Loading report…':'Pilot report'} disabled={busy} onPress={load}/>
    {error && <Text accessibilityRole="alert" style={s.alert}>Report unavailable. Check access and try again online.</Text>}
  </View>;
  const q=data.quality;
  return <View style={{backgroundColor:'#F3F6FC',borderRadius:14,padding:12,gap:10}}>
    <View style={s.line}>
      <VoteButton title="Refresh report" onPress={load}/>
      <VoteButton title="Close report" onPress={()=>setData(undefined)}/>
    </View>
    <Text style={s.heading}>{data.management?'Section comparison':'My pilot lessons'}</Text>
    <Text style={s.muted}>Confirmed, synced votes only. A short comparison alone cannot establish lasting learning.</Text>
    {!data.groups.length && <Text style={s.text}>No confirmed timed lessons yet. Defer expansion.</Text>}
    {data.groups.map(g=><View key={g.key} style={{gap:8}}>
      <Text style={s.name}>{g.skill} · {g.edition} · Book revision {g.bookRevision}</Text>
      {g.questions.map((i,index)=><Text key={index} style={s.muted}>{i.code} · {i.question} · Item v{i.version} · Activity v{i.activityRevision}</Text>)}
      {data.management && <Text style={s.eyebrow}>{g.sections.length<2?'Waiting for a second section on this unit':g.sections.length+' sections on the same unit'}</Text>}
      {g.sections.map(section=><View key={section.name}>
        {section.lessons.map((d,i)=><Lesson key={i} name={section.name} lesson={d} openWeek={openWeek}/>)}
      </View>)}
      {g.review && <PilotDecision api={api} context={context} review={g.review} reload={load}/>}
    </View>)}
    {!!data.groups.length && <View style={s.card}>
      <Text style={s.name}>Card checks · {q.accuracy===null?'No comparable reads':(100*q.accuracy).toFixed(2)+'% agreement'}</Text>
      <Text style={s.text}>{q.status==='stop'?'Below 99% · stop scanning':q.status==='target-met'?'Accuracy target met · continue manual review':'Need 500 comparable reads'} · {q.accepted} compared</Text>
      <Text style={s.muted}>{q.opportunities} tried · {q.misread} misread · {q.unread} unread · {q.rejected} rejected · {q.changed} tally changes · {q.excluded} excluded after corrections or switch-off</Text>
      <Text style={s.muted}>Only manual answers count. Accuracy covers the lessons shown here.</Text>
    </View>}
  </View>;
}
