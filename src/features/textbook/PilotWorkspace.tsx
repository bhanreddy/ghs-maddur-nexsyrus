import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ClassroomApi, sameContext } from './classroom';
import type { TeachingContext } from './client';
import type { ClassroomState } from './useClassroom';
import { onAndroid } from './offline';
import { PilotPanel } from './PilotPanel';
import { WeekEditor } from './WeekEditor';
import { section } from './week';
import { saveWeek, startWeek, WeekDraft, weekContext, weekId, weekRecords } from './weekOffline';
import { s, VoteButton } from './VoteControls';

type Props={api:ClassroomApi;context:TeachingContext;state:ClassroomState};
export function PilotWorkspace({api,context,state}:Props) {
  const [draft,setDraft]=useState<WeekDraft>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [version,setVersion]=useState(0);
  const rows=state.weeks.filter(r=>sameContext(weekContext(r),context));
  async function open(id:string) {
    if (busy) return;
    setMessage('');
    const existing=rows.find(r=>weekId(r)===id);
    if (existing?.state==='draft') {setDraft(existing.draft);return;}
    if (existing?.state==='pending') {setMessage('Wait for the pending check to sync.');return;}
    setBusy(true);
    try {
      const ticket=await api.openWeek({...section(context),deliveryId:id});
      if (ticket.deliveryId!==id) throw Error('Lesson changed');
      const entry=startWeek(context,ticket);
      if (onAndroid()) state.setWeeks(await saveWeek(api.owner,entry));
      setDraft(entry);
    } catch {
      setMessage('Check unavailable. Verify the school day, timetable, roster and teacher assignment.');
    } finally {setBusy(false);}
  }
  async function close(confirmed:boolean) {
    setDraft(undefined);
    setMessage('');
    if (confirmed) setVersion(n=>n+1);
    if (onAndroid()) {
      try {state.setWeeks(await weekRecords(api.owner));} catch {setMessage('Could not refresh secure storage.');}
      if (confirmed) await state.sync();
    } else if (confirmed) setMessage('Week check confirmed. Reopen the report to see results.');
  }
  return <>
    {rows.map(r=><View key={weekId(r)} style={s.card}>
      {r.state==='draft'?<VoteButton title={'Resume week check · '+r.draft.ticket.due}
        onPress={()=>setDraft(r.draft)}/>:r.state==='pending'?<>
        <Text style={s.text}>Week check · {r.due} · Pending sync</Text>
        {!state.offline && <VoteButton title="Retry week sync" onPress={()=>void state.sync()}/>}
      </>:<Text style={s.alert}>Week check · {r.due} · Could not sync. Review the latest report before collecting more answers.</Text>}
    </View>)}
    {busy && <Text style={s.muted}>Checking the original lesson…</Text>}
    {!!message && <Text style={s.text} accessibilityRole="alert">{message}</Text>}
    {state.pilotAccess && <PilotPanel key={version} api={api} context={context} openWeek={open}/>}
    {draft && (!onAndroid() || rows.some(r=>r.state==='draft' && weekId(r)===draft.ticket.deliveryId)) &&
      <WeekEditor api={api} initial={draft} close={close}/>}
  </>;
}
