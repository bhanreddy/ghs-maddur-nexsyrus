import { cameraAvailable } from './camera';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { lookupError, PublishedPage, TeachingContext, TextbookClient } from './client';

import { Action, ClassroomTools } from './ClassroomTools';
import { Blackboard } from './Blackboard';
import { PageScanner } from './PageScanner';
import { printPages } from './print';
import { useClassroom } from './useClassroom';
import { ClassroomApi, sameContext, revoked, statusOf } from './classroom';
import { PilotWorkspace } from './PilotWorkspace';
import { weekContext, weekRecords } from './weekOffline';
import { LessonRescue } from './LessonRescue';
import { rescueContexts } from './rescueOffline';
import { onAndroid } from './offline';

type Props = { classroom?: ClassroomApi; client: TextbookClient; dark: boolean; preferredSection?: string; preferredSubject?: string };
const scopeKey = (row: TeachingContext) => `${row.class_section_id}:${row.subject_id}`;
const scopeLabel = (row: TeachingContext) => `${row.class_name} · ${row.section_name} · ${row.subject_name}`;

export function TextbookLookup({ client, classroom, dark, preferredSection, preferredSubject }: Props) {
  const [contexts, setContexts] = useState<TeachingContext[]>();
  const [contextError, setContextError] = useState('');
  const [selected, setSelected] = useState<TeachingContext>();
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PublishedPage>();
  const request = useRef(0);
  const bootstrap = useRef(0);
  const [enabled,setEnabled] = useState(false);
  const [scan,setScan] = useState(false);
  const [board,setBoard] = useState<PublishedPage['activities'][number]>();
  const [refreshIndex,setRefreshIndex] = useState(0);
  const refresh = useCallback(() => setRefreshIndex(n => n+1),[]);
  const state = useClassroom(classroom,enabled,selected,open && !choosing,refresh);
  const {restore,restrict,connected} = state;
  const preferred = useRef<TeachingContext | undefined>(undefined);
  const localResult = useRef(false);
  const ink = { color: dark ? '#F8FAFC' : '#162344' };
  const muted = { color: dark ? '#CBD5E1' : '#475569' };
  const accent = { color: dark ? '#C7D2FE' : '#4338CA' };
  const panel = { backgroundColor: dark ? '#182236' : '#FFFFFF' };
  const load = useCallback(async () => {
    const id = ++bootstrap.current;
    setContextError('');
    function apply(rows: TeachingContext[], active: boolean) {
      const previous = preferred.current;
      const selection = rows.find(row => previous && sameContext(row,previous)) ??
        rows.find(row => row.class_section_id === preferredSection && row.subject_id === preferredSubject)
        ?? (rows.length===1 ? rows[0] : undefined);
      if (!active || (previous && (!selection || !sameContext(previous,selection)))) {
        request.current++;
        setResult(undefined); setBusy(false); setBoard(undefined); setScan(false);
      }
      preferred.current = selection;
      setContexts(rows);
      setSelected(selection);
      setEnabled(active);
    }
    try {
      if (classroom && onAndroid() && connected.current === undefined) {
        const network = await NetInfo.fetch?.().catch(()=>undefined);
        if (id!==bootstrap.current) return;
        if (network?.isConnected===false || network?.isInternetReachable===false) throw {statusCode:0};
      }
      if (connected.current === false) throw {statusCode:0};
      const data = await client.contexts();
      if (id !== bootstrap.current) return;
      const active = !!(data.classroomEnabled && classroom);
      apply(data.contexts,active);
      await restrict(active ? data.contexts : []).catch(() => {});
      if (active) await restore().catch(() => {});
    } catch (e) {
      if (id !== bootstrap.current) return;
      if (revoked(e)) {
        apply([],false);
        await restrict([]).catch(()=>{});
        return;
      }
      if (classroom && onAndroid() && (statusOf(e)===0 || connected.current===false)) {
        const packs = await restore().catch(()=>[]);
        if (id !== bootstrap.current) return;
        const weeks=await weekRecords(classroom.owner).catch(()=>[]);
        const saved=await rescueContexts(classroom.owner).catch(()=>[]);
        if (id!==bootstrap.current) return;
        const byScope = new Map([...packs.map(p=>p.context),...weeks.map(weekContext),...saved].map(c=>[scopeKey(c),c]));
        if (byScope.size) { apply([...byScope.values()],true); return; }
      }
      setContextError(lookupError(e));
    }
  }, [client, classroom, connected, preferredSection, preferredSubject, restore, restrict]);

  const invalidate = useCallback(() => { request.current++; bootstrap.current++; }, []);
  useEffect(() => {
    void load();
  }, [load, refreshIndex]);
  useEffect(() => invalidate,[invalidate]);

  useEffect(() => {
    if (localResult.current && result && !state.available.some(p => p.content.pages.some(page =>
      page.book.id===result.book.id && page.page.code===result.page.code && page.book.revision===result.book.revision))) {
      setResult(undefined); setBoard(undefined); setError('Refresh this unit online.');
    }
  }, [state.available,result]);

  function reset() {
    request.current++;
    setBusy(false);
    localResult.current = false;
    setResult(undefined);
    setBoard(undefined);
    setScan(false);
    setError('');
  }

  function close() {
    reset();
    setOpen(false);
    setChoosing(false);
    setCode('');
  }

  async function resolve(raw = code) {
    if (!selected || busy) return;
    reset();
    const input = raw.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{3,31}$/.test(input)) {
      setError('Enter 4–32 letters, numbers or hyphens from the printed page.');
      return;
    }
    const id = request.current;
    setBusy(true);
    try {
      if (state.offline) throw {statusCode:0};
      const page = await client.resolve(input, selected);
      if (id === request.current) setResult(page);
    } catch (e) {
      if (id!==request.current) return;
      if (enabled && (state.offline || statusOf(e)===0)) {
        const matches = state.available.flatMap(p=>p.content.pages).filter(p=>p.page.code===input);
        if (matches.length===1) {
          localResult.current = true;
          setResult(matches[0]);
        } else setError(matches.length ? 'Multiple saved pages. Refresh online.' : 'Page not downloaded. Reconnect and save this unit.');
      } else {
        if (enabled && (statusOf(e) === 403 || statusOf(e) === 401)) {
          await restrict((contexts ?? []).filter(row=>!sameContext(row,selected))).catch(()=>{});
          if (statusOf(e)===403) refresh();
        }
        if (id===request.current) setError(lookupError(e));
      }
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  if (contextError) return (
    <Pressable accessibilityRole="button" style={[styles.entry, panel]} onPress={load}>
      <Text style={muted}>{contextError}</Text><Text style={[styles.label, accent]}>Retry textbook access</Text>
    </Pressable>
  );
  if (!contexts?.length) return null;

  const skills = new Map(result?.skills.map(skill => [skill.code, skill]));
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Open Textbook" style={[styles.entry, panel]}
        onPress={() => { setOpen(true); setChoosing(!selected); }}>
        <Text style={[styles.label, accent]}>Open Textbook</Text>
        <Text style={muted}>NEXMAXX   →</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.scrim}>
          <View style={[styles.dialog, panel]}>
            <View style={styles.header}>
              <Text style={[styles.heading, ink]}>Open Textbook</Text>
              <Pressable accessibilityRole="button" hitSlop={10} onPress={close}><Text style={[styles.label, accent]}>Close</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} automaticallyAdjustKeyboardInsets>
              <Text style={[styles.label, muted]}>Class, section and subject</Text>
              {contexts.length > 1 && selected && !choosing ? (
                <Pressable accessibilityRole="button" style={styles.choice} onPress={() => { reset(); setChoosing(true); }}>
                  <Text style={[styles.grow, ink]}>{scopeLabel(selected)}</Text><Text style={accent}>Change</Text>
                </Pressable>
              ) : contexts.map(row => (
                <Pressable key={scopeKey(row)} accessibilityRole="button" style={styles.choice}
                  accessibilityState={{ selected: selected === row }} onPress={() => { reset(); preferred.current=row; setSelected(row); setChoosing(false); }}>
                  <Text style={[styles.grow, ink]}>{scopeLabel(row)}</Text>
                  {selected === row && <Text style={accent}>✓</Text>}
                </Pressable>
              ))}
              {!!selected && !choosing && (
                <>
                  {open && classroom && enabled && <PilotWorkspace state={state}
                    key={JSON.stringify([classroom.owner,scopeKey(selected)])} api={classroom} context={selected}/>}
                  {open && classroom && enabled && state.rescueAccess && <LessonRescue key={scopeKey(selected)}
                    api={classroom} context={selected} offline={state.offline} dark={dark}/>}
                  <Text style={[styles.label, muted]}>Printed page code</Text>
                  <View style={styles.search}>
                    <TextInput accessibilityLabel="Printed page code" value={code} autoCapitalize="characters"
                      autoCorrect={false} placeholder="Enter code" placeholderTextColor={muted.color} returnKeyType="search"
                      onSubmitEditing={()=>void resolve()} onChangeText={text => { reset(); setCode(text); }} style={[styles.input, ink]} />
                    <Pressable accessibilityRole="button" accessibilityLabel="Find page" disabled={busy} onPress={()=>void resolve()} style={styles.submit}>
                      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Find page</Text>}
                    </Pressable>
                  </View>
                  {!!error && <Text accessibilityRole="alert" style={{ color: dark ? '#FCA5A5' : '#B42318' }}>{error}</Text>}
                  {enabled && cameraAvailable() && <Action label="Scan textbook QR" disabled={busy} onPress={()=>setScan(true)}/>}
                  {!result && !busy && !error && <Text style={muted}>Opening a page leaves lesson progress unchanged.</Text>}
                </>
              )}
              {result && (
                <View style={styles.result} accessibilityLiveRegion="polite">
                  <Text style={accent}>{result.book.title} · {result.book.edition}</Text>
                  <Text style={[styles.heading, ink]}>Page {result.page.displayNumber} · {result.lesson.title}</Text>
                  {result.activities.map((activity, index) => (
                    <View key={activity.id} style={styles.activity}>
                      <Text style={[styles.label, accent]}>Activity {index + 1} · {activity.title}</Text>
                      <Text style={[styles.instruction, ink]}>{activity.instructions}</Text>
                      {enabled && activity.interactive && <Action selected label="Open Live Blackboard" onPress={()=>setBoard(activity)}/>}
                      {activity.skillCodes.map(key => {
                        const skill = skills.get(key);
                        if (!skill) return null;
                        return <View key={key} style={styles.skill}>
                          <Text style={[styles.label, ink]}>Skill · {skill.title}</Text>
                          {!!skill.prerequisites.length && <Text style={muted}>
                            Prerequisites · {skill.prerequisites.map(p => skills.get(p)?.title).join(', ')}
                          </Text>}
                        </View>;
                      })}
                    </View>
                  ))}
                </View>
              )}
              {enabled && result && <Action label="Print page & QR code" onPress={()=>void printPages([result])}/>}
              {enabled && selected && !choosing && <ClassroomTools key={scopeKey(selected)+':'+(result?.page.code ?? '')}
                state={state} context={selected} page={result} dark={dark}/>}
            </ScrollView>
            {scan && <PageScanner close={()=>setScan(false)} scan={input=>{setScan(false); setCode(input); void resolve(input);}}/>}
            {result && board?.interactive && <Blackboard model={board.interactive} title={board.title}
              close={()=>setBoard(undefined)} print={numbers=>void printPages([{...result,activities:[board]}],numbers)}/>}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1, borderColor: '#969EDB', borderRadius: 14, padding: 15, marginBottom: 14 },
  scrim: { flex: 1, padding: 16, backgroundColor: 'rgba(8,16,39,0.65)', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: 520, maxHeight: '88%', borderRadius: 20, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700', flexShrink: 1 },
  label: { fontSize: 15, fontWeight: '600' },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  grow: { flex: 1, fontSize: 15 },
  choice: { borderWidth: 1, borderColor: '#94A3B8', borderRadius: 12, padding: 13, flexDirection: 'row', gap: 10 },
  search: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: '#94A3B8', borderRadius: 12, padding: 12, fontSize: 16 },
  submit: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15, borderRadius: 12, backgroundColor: '#4338CA' },
  submitText: { color: '#FFFFFF', fontWeight: '700' },
  result: { marginTop: 6, gap: 8 },
  activity: { gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#94A3B8', marginTop: 6, paddingTop: 16 },
  instruction: { fontSize: 16, lineHeight: 24 },
  skill: { gap: 5, borderLeftWidth: 3, borderColor: '#818CF8', paddingLeft: 12 },
});
