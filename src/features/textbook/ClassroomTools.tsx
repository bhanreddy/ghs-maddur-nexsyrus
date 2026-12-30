import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublishedPage, TeachingContext } from './client';
import { HistoryItem, sameContext, sameUnit, UnitPackage } from './classroom';
import { ClockError, bytesOf, enqueueDelivery, MAX_PACK_BYTES, onAndroid } from './offline';
import { VotePanel } from './PageReplay';
import { printPages } from './print';
import type { ClassroomState } from './useClassroom';

type Props = { state: ClassroomState; context: TeachingContext; page?: PublishedPage; dark: boolean };
type ButtonProps = { label: string; onPress: () => void; selected?: boolean; disabled?: boolean };
export function Action({label,onPress,selected,disabled}: ButtonProps) {
  return <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} onPress={onPress}
    disabled={disabled} style={[s.button,selected && s.selected,disabled && s.disabled]}>
    <Text style={[s.action,selected && s.light]}>{label}</Text>
  </Pressable>;
}

function Review({pack,state,close,dark}: {pack: UnitPackage; state: ClassroomState; close: () => void; dark: boolean}) {
  const [period,setPeriod] = useState(pack.periods.length===1 ? pack.periods[0] : undefined);
  const [chosen,setChosen] = useState<string[]>([]);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const ink = dark ? s.light : s.ink;
  const choices = pack.content.pages.flatMap(p=>p.activities.map(activity=>({
    key:p.page.code+':'+activity.id, activityId:activity.id, code:p.page.code,
    title:`p. ${p.page.displayNumber} · ${activity.title}`,
    skills:p.skills.filter(skill => activity.skillCodes.includes(skill.code)).map(skill => skill.title).join(', '),
  })));
  const available = pack.periods.filter(slot => Date.parse(slot.startsAt)<=Date.now() &&
    !state.events.some(e=>e.scope.class_section_id===pack.context.class_section_id &&
      e.schoolDate===pack.schoolDate && e.period===slot.period));
  async function confirm() {
    if (saving || !period || !state.api) return;
    setSaving(true);
    try {
      const rows = await enqueueDelivery(state.api.owner,pack,period,
        choices.filter(c=>chosen.includes(c.key)).map(({code,activityId})=>({code,activityId})));
      state.setEvents(rows);
      close();
      void state.sync();
    } catch (e) {
      setError(e instanceof ClockError ? e.message : 'Confirmation could not be saved. Check the period and secure storage.');
      setSaving(false);
    }
  }
  return <View style={s.stack}>
    <Text style={[s.title,ink]}>Confirm what you taught</Text>
    <Text style={ink}>{pack.context.class_name} · {pack.context.section_name} · {pack.context.subject_name}</Text>
    <Text style={ink}>{pack.schoolDate} · {pack.timezone}</Text>
    <View style={s.row}>{available.map(slot=>
      <Action key={slot.grantId} label={`Period ${slot.period}`} selected={slot.grantId===period?.grantId} onPress={()=>setPeriod(slot)}/>)}</View>
    {!available.length && <Text style={ink}>No unconfirmed period has started for this class today.</Text>}
    <Text style={ink}>Select the activities taught in this period. Include all pages before confirming.</Text>
    {pack.vote && <Text style={ink}>Class Vote uses {pack.vote.first.code} and {pack.vote.fresh.code}. Confirm both only if you taught both activities.</Text>}
    {choices.map(c=><View style={s.stack} key={c.key}>
      <Action label={c.title} selected={chosen.includes(c.key)}
        onPress={()=>setChosen(prev=>prev.includes(c.key) ? prev.filter(k=>k!==c.key) : [...prev,c.key])}/>
      <Text style={ink}>Skill · {c.skills}</Text>
    </View>)}
    {chosen.length>100 && <Text style={ink} accessibilityRole="alert">Select up to 100 activities per period.</Text>}
    <Action label={saving?'Saving…':'Confirm taught'} selected onPress={confirm}
      disabled={saving || !chosen.length || chosen.length>100 || !available.some(s=>s.grantId===period?.grantId)}/>
    <Action label="Skip lesson" disabled={saving} onPress={close}/>
    {!!error && <Text style={ink} accessibilityRole="alert">{error}</Text>}
  </View>;
}

export function ClassroomTools({state,context,page,dark}: Props) {
  const [review,setReview] = useState(false);
  const [roster,setRoster] = useState(false);
  const [history,setHistory] = useState<HistoryItem[]>();
  const [votesEnabled,setVotesEnabled] = useState(false);
  const [next,setNext] = useState<number|null>(null);
  const [busy,setBusy] = useState(false);
  const ink = dark ? s.light : s.ink;
  const events = state.events.filter(e => sameContext(context,e.scope));
  const activePack = state.available.find(pack => pack.content.pages.some(p =>
    p.page.code===page?.page.code && p.book.id===page.book.id && p.book.revision===page.book.revision));
  async function loadHistory(offset = 0) {
    if (!state.api || busy) return;
    setBusy(true);
    try {
      const data = await state.api.history(context,offset);
      setHistory(prev=>offset ? [...(prev ?? []),...data.items] : data.items);
      setNext(data.nextOffset);
      setVotesEnabled(!!data.votesEnabled);
    } catch { setHistory(undefined); state.setNotice('Delivery history unavailable. Reconnect and retry.'); }
    finally { setBusy(false); }
  }
  const openPeriods = activePack?.periods.filter(slot=>!state.events.some(e=>
    e.scope.class_section_id===context.class_section_id && e.schoolDate===activePack.schoolDate && e.period===slot.period));
  const canSave = onAndroid() && !state.preview;
  return <View style={s.stack}>
    <Text style={[s.title,ink]}>{state.offline?'Offline library':canSave?'Classroom':'Classroom preview'}</Text>
    {canSave && <Text style={ink}>{Math.max(0, Math.floor((MAX_PACK_BYTES-bytesOf(state.packs))/1024))} KB available for offline units</Text>}
    {canSave && !state.offline && state.units.map(unit => {
      const exists = state.available.some(pack=>sameUnit(pack.content.unit,unit));
      return <Action key={unit.bookId+unit.unitId} disabled={state.saving}
        label={state.saving?'Saving…':`${exists?'Refresh':'Download for offline use'} · ${unit.title} (${unit.edition})`}
        onPress={()=>void state.download(unit)}/>;
    })}
    {state.available.map(pack=><View key={pack.digest} style={s.stack}>
      <Text style={[s.title,ink]}>{pack.content.unit.title} · {pack.content.unit.codes.join(' / ')}</Text>
      <Text style={ink}>Last synced {new Date(pack.downloadedAt).toLocaleString()} · Expires {new Date(pack.expiresAt).toLocaleString()}</Text>
      <View style={s.row}>
        <Action label="Print unit & QR codes" onPress={()=>void printPages(pack.content.pages)}/>
        <Action label="Remove" onPress={()=>void state.remove(pack)}/>
      </View>
      {Date.now()>=Date.parse(pack.dayExpiresAt) && <Text style={ink}>Refresh online for today’s roster and periods.</Text>}
    </View>)}
    {activePack?.roster && Date.now()<Date.parse(activePack.dayExpiresAt) && <>
      <Action label={roster?'Hide roster':`View roster · ${activePack.roster.length}`} onPress={()=>setRoster(!roster)}/>
      {roster && activePack.roster.map(row=><Text key={row.enrollmentId} style={ink}>{row.rollNumber ?? '—'} · {row.displayName}</Text>)}
    </>}
    {page && canSave && !activePack && <Text style={ink}>Save this unit to confirm a scheduled lesson.</Text>}
    {activePack && !activePack.periods.length && <Text style={ink}>No assigned teaching period available.</Text>}
    {activePack && !!openPeriods?.length && (review ?
      <Review pack={activePack} state={state} close={()=>setReview(false)} dark={dark}/> :
      <Action label="Review lesson" selected onPress={()=>setReview(true)}/>)}
    {!!state.notice && <Text accessibilityLiveRegion="polite" style={ink}>{state.notice}</Text>}
    {events.map(e=><Text key={e.request.eventId} accessibilityLiveRegion="polite" style={ink}>
      {e.schoolDate} · Period {e.period} · {e.state==='pending'?'Pending sync':e.state==='synced'?'Synchronized':`Needs review — ${e.reason}`}
    </Text>)}
    {canSave && state.voteAccess && <VotePanel state={state} context={context}/>}
    {events.some(e=>e.state==='pending') && !state.offline && <Action label="Retry sync" onPress={()=>void state.sync()}/>}
    {!state.offline && <Action label={history?'Hide delivery history':'Delivery history'} disabled={busy}
      onPress={()=>history ? setHistory(undefined) : void loadHistory()}/>}
    {history && !state.offline && <View style={s.stack}>
      {!history.length && <Text style={ink}>No confirmed lessons.</Text>}
      {history.map(item=><View key={item.deliveryId} style={s.stack}><Text style={ink}>
        {item.schoolDate} · Period {item.period} · {item.activities.map(a=>a.page.code+' '+a.activity.title).join(', ')}
      </Text>
        {votesEnabled && <VotePanel state={state} context={context} history={item}/>}
      </View>)}
      {next!==null && <Action label="More lessons" disabled={busy} onPress={()=>void loadHistory(next)}/>}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  stack:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:8},
  button:{borderRadius:10,backgroundColor:'#EEF2FF',paddingVertical:13,paddingHorizontal:12,minHeight:46,justifyContent:'center'},
  action:{fontSize:14,fontWeight:'600',color:'#3730A3',textAlign:'center'},
  selected:{backgroundColor:'#4338CA'},disabled:{opacity:0.48},title:{fontWeight:'700',fontSize:16},
  ink:{color:'#25385B'},light:{color:'#F8FAFC'},
});
