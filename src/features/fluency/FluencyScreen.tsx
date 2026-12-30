import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useReducedMotion } from 'react-native-reanimated';
import StudentHeader from '../../components/StudentHeader';
import AppTextInput from '../../components/AppTextInput';
import LogoLoader from '../../components/LogoLoader';
import {showAlert} from '../../components/CustomAlert';
import { useAuth } from '../../hooks/useAuth';
import { useStudentQuery } from '../../hooks/useStudentQuery';
import { useRouter } from 'expo-router';
import { useFeatureGuard, useFeatures } from '../../hooks/useFeatures';
import { useTheme } from '../../hooks/useTheme';
import { CONFIG } from './core/config';
import { normalize, paginate } from './core/text';
import { tapReport } from './core/tap';
import { sourceDrills } from './core/drills';
import { TOPIC_DRAFTS } from './core/topics';
import { createLocalStore, hasOfflineLease } from './application/localStore';
import { readingQueue } from './application/readingQueue';
import { fluencyClient } from './application/client';
import type { Bootstrap, Draft, LocalState, Passage, SavedResult, Scope } from './application/contracts';
import {createNativeSpeech} from './platform/nativeSpeech';
import {createAutomaticSession} from './application/automaticSession';
import {guideLive,type LiveState} from './core/recognition';
import {feedback} from './core/feedback';
import type {ReadingResult} from './core/assessment';
import { androidAnswerVoice } from '../intelligence-compiler/androidAnswerVoice';
import { acquireAudio, releaseAudio } from '../../services/audioOwner';

const Words=memo(function Words({text,cursor,tentative=cursor,fontSize,onAdvance,interactive=true}:{text:string;cursor:number;tentative?:number;fontSize:number;onAdvance:(n:number)=>void;interactive?:boolean}) {
  const {theme}=useTheme(),reduced=useReducedMotion();
  const tokens=useMemo(()=>normalize(text,CONFIG),[text]);
  const positions=useRef<Record<number,number>>({}),scroll=useRef<ScrollView>(null);
  useEffect(()=>{const y=positions.current[cursor];if(y!==undefined)scroll.current?.scrollTo({y:Math.max(0,y-70),animated:!reduced});},[cursor,reduced]);
  return <ScrollView ref={scroll} style={{maxHeight:420}} contentContainerStyle={{flexDirection:'row',flexWrap:'wrap',gap:4}}>
    {tokens.filter((t,i)=>i===0||t.sourceWord!==tokens[i-1].sourceWord).map(t=>{
      const first=tokens.indexOf(t),end=tokens.findIndex((next,i)=>i>first&&next.sourceWord!==t.sourceWord),next=end<0?tokens.length:end;
      return <Pressable key={first} onLayout={e=>{for(let i=first;i<next;i++)positions.current[i]=e.nativeEvent.layout.y;}}
        disabled={!interactive} accessibilityRole={interactive?'button':'text'} accessibilityLabel={`${text.slice(t.start,t.end)}${first===cursor?', next expected word':first>=cursor&&next<=tentative?', tentative recognition':''}`} accessibilityState={{selected:first<=cursor&&cursor<next}}
        onPress={()=>onAdvance(next)} style={{minHeight:44,padding:4,borderRadius:theme.shape.borderRadiusSM,
          borderWidth:first<=cursor&&cursor<next?2:first>=cursor&&next<=tentative?1:0,borderStyle:first>=cursor&&next<=tentative?'dashed':'solid',borderColor:theme.colors.primary,backgroundColor:next<=cursor?theme.colors.borderLight:theme.colors.surface}}>
        <Text style={{fontSize,lineHeight:fontSize*1.5,color:theme.colors.textPrimary}}>{text.slice(t.start,t.end)}</Text>
      </Pressable>;
    })}
  </ScrollView>;
});
function Timer({getElapsed,running}:{getElapsed:()=>number;running:boolean}) {
  const [value,setValue]=useState(0);const {theme}=useTheme();
  useEffect(()=>{setValue(getElapsed());if(!running)return;const tick=setInterval(()=>setValue(getElapsed()),500);return()=>clearInterval(tick);},[getElapsed,running]);
  return <Text accessibilityLabel={`Reading time ${Math.floor(value/1000)} seconds`} style={{color:theme.colors.textSecondary,fontSize:18}}>{Math.floor(value/60000)}:{String(Math.floor(value/1000)%60).padStart(2,'0')}</Text>;
}
function MicrophoneFeedback({readLevel,running}:{readLevel:()=>number;running:boolean}) {
  const {theme}=useTheme(),[level,setLevel]=useState(0);
  useEffect(()=>{if(!running){setLevel(0);return;}const tick=setInterval(()=>setLevel(readLevel()),200);return()=>clearInterval(tick);},[readLevel,running]);
  return <Text style={{color:theme.colors.textSecondary,fontSize:14}}>{running?`Microphone signal: ${Math.round(level*100)}%`:'Microphone paused'}</Text>;
}
function Workspace({scope}:{scope:Scope}) {
  const router=useRouter();
  const {isRouteEnabled}=useFeatures();
  const [voiceReady,setVoiceReady]=useState<boolean|null>(null);
  const {theme}=useTheme(),current=useRef<Scope|null>(scope);current.current=scope;
  const store=useMemo(()=>createLocalStore(AsyncStorage,scope,()=>current.current),[scope]);
  const client=useMemo(()=>fluencyClient(scope),[scope]);
  const [local,setLocal]=useState<LocalState|null>(null),[bootstrap,setBootstrap]=useState<Bootstrap|null>(null);
  const [mode,setMode]=useState<'textbook'|'my-text'|'talk'|'tap'>('textbook');
  const [source,setSource]=useState(''),[passage,setPassage]=useState<Passage|null>(null),[passages,setPassages]=useState<Passage[]>([]);
  const [stage,setStage]=useState<'hub'|'reader'|'result'>('hub'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [saveDevice,setSaveDevice]=useState(false),[syncResults,setSyncResults]=useState(false),[result,setResult]=useState<SavedResult|null>(null);
  const [page,setPage]=useState(0),[cursor,setCursor]=useState(0),[tentative,setTentative]=useState(0),[fontSize,setFontSize]=useState(26),[running,setRunning]=useState(false);
  const [omissions,setOmissions]=useState(0),[repetitions,setRepetitions]=useState(0),[marked,setMarked]=useState<number[]>([]);
  const [topic,setTopic]=useState(''),[target,setTarget]=useState(30),[textId,setTextId]=useState(()=>Crypto.randomUUID());
  const [accountTexts,setAccountTexts]=useState<{id:string;text_content:string;updated_at:string}[]>([]);
  const [textCursor,setTextCursor]=useState<{at:string;id:string}|null>(null),[historyCursor,setHistoryCursor]=useState<{at:string;id:string}|null>(null);
  const [parentApproved,setParentApproved]=useState(false),[automatic,setAutomatic]=useState(false),[readingResult,setReadingResult]=useState<ReadingResult|null>(null);
  const [countdown,setCountdown]=useState<number|null>(null);
  const [tips,setTips]=useState<ReturnType<typeof feedback>>([]);
  const [transcriptTokens,setTranscriptTokens]=useState<string[]>([]),[observationOffset,setObservationOffset]=useState(0);
  const capture=useRef<ReturnType<typeof createAutomaticSession>|null>(null),liveGuide=useRef<LiveState|null>(null);
  const audioLevel=useRef(0),readLevel=useMemo(()=>()=>audioLevel.current,[]);
  const talkStop=useRef<ReturnType<typeof setTimeout>|null>(null);
  const elapsed=useRef(0),start=useRef<number|null>(null),startedAt=useRef(''),sessionId=useRef('');
  const live=useRef(true),revision=useRef(0),scroll=useRef<ScrollView>(null);
  const getElapsed=useMemo(()=>()=>elapsed.current+(start.current===null?0:performance.now()-start.current),[]);
  const pause=()=>{if(start.current!==null){elapsed.current+=performance.now()-start.current;start.current=null;}setRunning(false);};
  const request=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();}catch(e){if(live.current)setError(e instanceof Error?e.message:'Practice could not be completed');}finally{if(live.current)setBusy(false);}};
  useEffect(()=>{
    live.current=true;
    void request(async()=>{
      const cached=await store.read();if(!live.current)return;setLocal(cached);
      try {const data=await client.bootstrap();if(!live.current)return;if(data.studentId!==scope.childId||data.schoolId!==scope.schoolId||data.configVersion!==CONFIG.version||(data.configuration&&JSON.stringify(data.configuration)!==JSON.stringify(CONFIG)))throw new Error('Practice configuration does not match this account');
        setBootstrap(data);setLocal(await store.update(s=>({...s,bootstrap:data,consent:data.consent??null})));}
      catch(e){if(hasOfflineLease(cached,Date.now()))setBootstrap(cached.bootstrap);else throw e;}
    });
    const sub=AppState.addEventListener('change',state=>{if(state!=='active'){revision.current++;pause();void capture.current?.cancel();if(talkStop.current)clearTimeout(talkStop.current);void androidAnswerVoice.stop();releaseAudio('fluency-tts');}});
    return()=>{live.current=false;current.current=null;sub.remove();if(talkStop.current)clearTimeout(talkStop.current);void capture.current?.dispose();void androidAnswerVoice.stop();releaseAudio('fluency-tts');};
    // Identity changes remount this component; avoid re-running effects on timer state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const pages=useMemo(()=>{try{return bootstrap?paginate(source,bootstrap.grade,CONFIG):[];}catch{return[];}},[source,bootstrap]);
  const tokens=useMemo(()=>{try{return normalize(source,CONFIG);}catch{return[];}},[source]);
  const activePage=pages[page];
  const confirmChange=async(title:string,message:string,action:()=>Promise<void>)=>{
    const choice=await showAlert({type:'confirm',title,message,buttons:[{text:'Cancel',style:'cancel'},{text:'Continue',style:'destructive'}]});
    if(choice===1&&live.current)await request(action);
  };
  const button=(label:string,onPress:()=>void,disabled=false,tone:'primary'|'secondary'='secondary')=> <Pressable key={label} accessibilityRole="button" accessibilityState={{disabled:disabled||busy}}
    disabled={disabled||busy} onPress={onPress} style={({pressed})=>({minHeight:48,padding:theme.spacing.md,borderRadius:theme.shape.borderRadiusMD,
      borderWidth:1,borderColor:theme.colors.border,backgroundColor:tone==='primary'?theme.colors.primary:theme.colors.surface,opacity:disabled||busy?0.45:pressed?0.8:1,transform:[{scale:pressed?0.98:1}],justifyContent:'center'})}>
      <Text style={{color:tone==='primary'?theme.colors.surface:theme.colors.textPrimary,fontSize:theme.typography.fontSizeMD,fontWeight:'600'}}>{label}</Text></Pressable>;
  const card={backgroundColor:theme.colors.surface,borderRadius:theme.shape.borderRadiusXL,padding:theme.spacing.lg,gap:theme.spacing.md,borderWidth:1,borderColor:theme.colors.border} as const;
  const textStyle={color:theme.colors.textPrimary,fontSize:theme.typography.fontSizeMD,lineHeight:24};
  function lease(){if(!local||!hasOfflineLease(local,Date.now()))throw new Error('Connect to renew this child’s offline access before practising');}
  async function chooseChapter(id:string){
    lease();let data:Passage[];
    try{data=await client.passages(id);if(!live.current)return;setLocal(await store.update(s=>({...s,passages:{...s.passages,[id]:data}})));}
    catch(e){data=local?.passages[id]??[];if(!data.length)throw e;}
    if(live.current){setPassages(data);if(!data.length)setError('This chapter has no authored reading passage.');}
  }
  async function begin(resume?:Draft) {
    lease();const selected=resume?.source??source;
    if(resume&&(!resume.startedAt||!resume.clientSessionId||resume.configVersion!==CONFIG.version||resume.grade!==bootstrap!.grade))throw new Error('This saved attempt is incompatible. Open the saved text and start a new practice.');
    const checked=paginate(selected,bootstrap!.grade,CONFIG);if(!checked.length)throw new Error('Enter or select a passage first');
    if(saveDevice)setLocal(await store.update(s=>({...s,texts:[...s.texts.filter(t=>t.id!==textId),{id:textId,text:selected}]})));
    setAutomatic(false);setReadingResult(null);setTips([]);setTranscriptTokens([]);if(resume)setMode(resume.passage?'textbook':'tap');
    setSource(selected);setPage(resume?.page??0);setCursor(resume?.cursor??0);setOmissions(resume?.omissions??0);setRepetitions(resume?.repetitions??0);setMarked([]);
    elapsed.current=resume?.elapsedMs??0;start.current=performance.now();startedAt.current=resume?.startedAt??new Date().toISOString();sessionId.current=resume?.clientSessionId??Crypto.randomUUID();setRunning(true);setResult(null);setStage('reader');
    AccessibilityInfo.announceForAccessibility('Parent Tap-along started. Tap words to mark progress. No microphone is used.');
  }
  async function saveDraft(){
    pause();lease();if(!saveDevice)throw new Error('Choose device saving before saving a passage and resume state');
    const draft:Draft={textId,source,grade:bootstrap!.grade,page,cursor,elapsedMs:getElapsed(),omissions,repetitions,passage,startedAt:startedAt.current,clientSessionId:sessionId.current,configVersion:CONFIG.version};
    setLocal(await store.update(s=>({...s,draft,texts:[...s.texts.filter(t=>t.id!==textId),{id:textId,text:source}]})));setStage('hub');
  }
  async function finish(){
    if(automatic&&!capture.current)throw new Error('Recording is unavailable. Restart practice or select parent Tap-along.');
    if(automatic&&capture.current){
      pause();lease();if(talkStop.current)clearTimeout(talkStop.current);
      const controller=capture.current;
      let outcome:Awaited<ReturnType<typeof controller.finish>>;
      try{outcome=await controller.finish();}catch(error){await controller.dispose();capture.current=null;setStage('hub');throw error;}
      if(!live.current)return;
      setTranscriptTokens(outcome.state.segments.filter(s=>s.final).flatMap(s=>s.words.flatMap(w=>normalize(w.text,CONFIG).map(t=>t.text))));setObservationOffset(0);
      const reading='reading' in outcome?outcome.reading:null;setReadingResult(reading??null);
      const chosen=reading?feedback(outcome.metrics,local?.feedbackHistory??[],reading.counts?.attempted??0,CONFIG.grades[bootstrap!.grade].minimumUnits):[];
      setTips(chosen);
      if(reading)setMarked(reading.observations.filter(o=>o.label==='Unclear'||o.label==='Missed').flatMap(o=>o.index===null?[]:[o.index]));
      const digest=mode==='talk'?null:await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,source);
      const report:SavedResult={clientSessionId:sessionId.current,mode:mode==='textbook'?'textbook':mode==='talk'?'talk':'my-text',grade:bootstrap!.grade,
        configVersion:CONFIG.version,contentId:mode==='talk'?null:passage?.id??`custom:${digest}`,contentVersion:mode==='talk'?null:passage?.version??digest,
        engineVersion:outcome.engineVersion,modelVersion:outcome.modelVersion,capabilityProfile:outcome.capabilityProfile,consentId:outcome.consentId,
        startedAt:startedAt.current,endedAt:new Date().toISOString(),metrics:outcome.metrics};
      setResult(report);setLocal(await store.update(s=>({...s,history:[report,...s.history].slice(0,100),draft:null,feedbackHistory:[...(s.feedbackHistory??[]),...chosen.map(t=>({ruleId:t.ruleId,variant:t.variant}))].slice(-20)})));setStage('result');
      await capture.current.dispose();capture.current=null;
      if(syncResults)setLocal(await store.enqueue({id:Crypto.randomUUID(),kind:'session',payload:report}));
      return;
    }
    pause();lease();const digest=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,source);
    const report:SavedResult={clientSessionId:sessionId.current,mode:'tap',grade:bootstrap!.grade,configVersion:CONFIG.version,
      contentId:passage?.id??`custom:${digest}`,contentVersion:passage?.version??digest,engineVersion:'parent',modelVersion:'none',capabilityProfile:'tap-1',consentId:null,
      startedAt:startedAt.current,endedAt:new Date().toISOString(),metrics:tapReport({total:tokens.length,cursor,elapsedMs:getElapsed(),omissions,repetitions},CONFIG)};
    setResult(report);setLocal(await store.update(s=>({...s,history:[report,...s.history].slice(0,100),draft:null})));setStage('result');
    if(syncResults)setLocal(await store.enqueue({id:Crypto.randomUUID(),kind:'session',payload:report}));
  }
  async function listen(sentence:string){
    const ticket=++revision.current;
    if(!await androidAnswerVoice.available('en-IN'))throw new Error('An installed offline English voice is unavailable on this device');
    const owned=await acquireAudio('fluency-tts',()=>androidAnswerVoice.stop());
    if(ticket!==revision.current||!live.current||!owned?.())return;
    androidAnswerVoice.speak(sentence,'en-IN',()=>releaseAudio('fluency-tts'));
  }
  async function speechState(){
    const native=createNativeSpeech(()=>{});try{const state=await native.adapter.prepare('en');setError(state.ready?'Offline English recognition is installed. It estimates text matches; pronunciation remains unvalidated.':'Automatic reading and Talk recording are unavailable in this build. Parent Tap-along is available. Pronunciation is not validated.');}finally{await native.adapter.dispose();}
  }
  async function startAutomatic(){
    lease();if(!parentApproved)throw new Error('A parent must agree before the app requests microphone permission');
    if(!bootstrap?.microphoneConsentEligible)throw new Error('A linked parent must sign in for microphone practice. Parent Tap-along remains available.');
    if(mode!=='talk'&&!pages.length)throw new Error('Select or enter a passage first');
    if(mode==='textbook'&&!passage)throw new Error('Select an authorized textbook passage');
    const id=Crypto.randomUUID();sessionId.current=id;liveGuide.current={sessionId:id,committed:0,tentative:0,stable:0,lastRevision:-1,segmentId:null,segmentOrder:-1};
    const controller=createAutomaticSession({identity:{...scope,sessionId:id},grade:bootstrap!.grade,mode:mode==='talk'?'talk':mode==='textbook'?'textbook':'my-text',source,targetSeconds:target,
        isCurrent:()=>live.current&&!!current.current&&hasOfflineLease(local!,Date.now()),
      parentConsent:async()=>{if(local?.consent?.version==='parent-microphone-1')return local.consent.id;const receipt=await client.consent();setLocal(await store.update(s=>({...s,consent:receipt})));return receipt.id;},
      onLevel:level=>{audioLevel.current=level;},
      countdown:async()=>{try{for(const n of [3,2,1]){if(!live.current)throw new Error('Practice cancelled');setCountdown(n);AccessibilityInfo.announceForAccessibility(String(n));await new Promise(resolve=>setTimeout(resolve,1000));}}finally{if(live.current)setCountdown(null);}},
      onFailure:message=>{if(live.current){pause();setError(message+' · restart practice or use parent Tap-along.');}},
      onEvent:event=>{if(mode==='talk'||!liveGuide.current||!live.current)return;liveGuide.current=guideLive(liveGuide.current,tokens,event,CONFIG);const next=liveGuide.current.committed;setCursor(next);setTentative(liveGuide.current.tentative);const p=pages.findIndex(page=>next<page.endToken);if(p>=0)setPage(p);}});
    capture.current=controller;
    try{await controller.start();if(!live.current)return;setAutomatic(true);setReadingResult(null);setCursor(0);setTentative(0);setPage(0);setMarked([]);setOmissions(0);setRepetitions(0);setResult(null);elapsed.current=0;start.current=performance.now();startedAt.current=new Date().toISOString();setRunning(true);setStage('reader');
      if(mode==='talk')talkStop.current=setTimeout(()=>void request(finishAutomaticTimer),target*1000);
    }catch(error){await controller.dispose();capture.current=null;setAutomatic(false);throw error;}
  }
  async function finishAutomaticTimer(){if(capture.current&&live.current){pause();setError('Talk target reached. Finish to process your recording.');await capture.current.pause();}}
  // QR receipts stay in SecureStore until sent. Only display server history in this workspace.
  const [readingHistory,setReadingHistory]=useState<SavedResult[]>([]);
  const history=[...readingHistory,...(local?.history??[])].sort((a,b)=>b.endedAt.localeCompare(a.endedAt));
  async function loadHistory(before?:{at:string;id:string}){
    const remote=await client.history(before);if(!live.current)return;
    const results=remote.items.map(i=>i.result);
    const merge=(current:SavedResult[],next:SavedResult[])=>[...new Map([...current,...next].map(r=>[r.clientSessionId,r])).values()]
      .sort((a,b)=>b.endedAt.localeCompare(a.endedAt)).slice(0,100);
    setReadingHistory(prev=>merge(before?prev:[],results.filter(r=>r.capabilityProfile==='nexy-tap')));
    setHistoryCursor(remote.next);
    setLocal(await store.update(s=>({...s,history:merge(s.history,results.filter(r=>r.capabilityProfile!=='nexy-tap'))})));
  }
  async function loadTexts(before?:{at:string;id:string}){
    lease();const saved=await client.texts(before);if(!live.current)return;
    setAccountTexts(list=>before?[...new Map([...list,...saved.items].map(t=>[t.id,t])).values()]:saved.items);setTextCursor(saved.next);
  }
  return <View style={{flex:1,backgroundColor:theme.colors.background}}><StudentHeader title="MAXX Fluency" showBackButton />
    <ScrollView ref={scroll} contentContainerStyle={{padding:theme.spacing.lg,gap:theme.spacing.lg,paddingBottom:40}} keyboardShouldPersistTaps="handled">
      <Text style={{...textStyle,fontWeight:'700',fontSize:24}}>A little practice, at your pace</Text>
      <Text style={textStyle}>{bootstrap?`${bootstrap.grade} · selected child`:'Verifying child access…'}</Text>
      {busy&&<LogoLoader />}
      {!!error&&<Text accessibilityRole="alert" style={{...textStyle,color:theme.colors.danger}}>{error}</Text>}
      {countdown!==null&&<Text accessibilityLiveRegion="assertive" style={{...textStyle,fontSize:48,lineHeight:60,fontWeight:'700'}}>{countdown}</Text>}
      {!bootstrap&&button('Retry access check',()=>void request(async()=>{const b=await client.bootstrap();if(b.studentId!==scope.childId||b.schoolId!==scope.schoolId||b.configVersion!==CONFIG.version||(b.configuration&&JSON.stringify(b.configuration)!==JSON.stringify(CONFIG)))throw new Error('Practice identity or configuration mismatch');setBootstrap(b);setLocal(await store.update(s=>({...s,bootstrap:b,consent:b.consent??null})));}))}
      {!bootstrap&&button('Clear cached practice',()=>void confirmChange('Clear cached practice?','This removes saved practice and pending sync from this device.',async()=>{await readingQueue({...scope,child:scope.childId}).clear();await store.clear();setLocal(null);setError('Device practice data cleared. Retry access to continue.');}))}
      {bootstrap&&stage==='hub'&&<>
        <View style={card}><Text style={{...textStyle,fontWeight:'700'}}>Choose practice</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{(['textbook','my-text','talk','tap'] as const).map(m=>button(m==='my-text'?'My Text':m==='tap'?'Tap-along':m==='talk'?'Talk':'Textbook',()=>{setMode(m);setPassage(null);setSource('');setTextId(Crypto.randomUUID());setError('');},false,mode===m?'primary':'secondary'))}</View>
          <Text style={textStyle}>Parent Tap-along records parent-reported progress and timing. It does not measure reading accuracy or pronunciation.</Text>
        </View>
        {mode==='textbook'&&isRouteEnabled('/learning/scan')&&<View style={card}>
          <Text style={{...textStyle,fontWeight:'700'}}>Read with Nexy</Text>
          <Text style={textStyle}>Scan your English workbook. Listen together and mark each phrase as your child reads aloud. The microphone stays off.</Text>
          {button('Check offline English voice',()=>void request(async()=>setVoiceReady(!!(await androidAnswerVoice.available('en-IN')))))}
          {voiceReady!==null&&<Text accessibilityLiveRegion="polite" style={textStyle}>{voiceReady?'An offline English voice is ready.':'Read together or use a recorded example if the book includes one. On Android, install English voice data in your text-to-speech settings, then check again.'}</Text>}
          {button('Open Scan',()=>router.push('/learning/scan' as never))}
        </View>}
        {mode==='textbook'&&<View style={card}><Text style={textStyle}>Select an assigned chapter</Text>
          {bootstrap.chapters.length?bootstrap.chapters.map(ch=>button(`${ch.subject} · ${ch.title}`,()=>void request(()=>chooseChapter(ch.id)))):<Text style={textStyle}>No assigned chapters were found. Use My Text or ask your school to publish passages.</Text>}
          {passages.map(p=>button(p.title,()=>{setPassage(p);setSource(p.text);} ))}
          {passage&&<Text style={textStyle}>{passage.title} · {tokens.length} normalized word units</Text>}
        </View>}
        {(mode==='my-text'||mode==='tap')&&<View style={card}><Text style={textStyle}>Your passage · up to 3,000 words</Text>
          <AppTextInput accessibilityLabel="Practice passage" multiline maxLength={120000} value={source} onChangeText={setSource} style={{...textStyle,minHeight:150,borderWidth:1,borderColor:theme.colors.border,padding:12,borderRadius:theme.shape.borderRadiusMD}} />
          <View style={styles.row}><Switch accessibilityLabel="Save passage on this device" value={saveDevice} onValueChange={setSaveDevice}/><Text style={textStyle}>Save passage on this device</Text></View>
          {button('Save text to account',()=>void request(async()=>{lease();paginate(source,bootstrap.grade,CONFIG);if(!source.trim())throw new Error('Enter text first');setLocal(await store.enqueue({id:Crypto.randomUUID(),kind:'text',payload:{id:textId,text:source,syncConsent:true}}));}),!source.trim())}
          <Text style={textStyle}>Account saving is separate from device saving. Text stays transient unless you choose one.</Text>
        </View>}
        {mode==='talk'&&<View style={card}><Text style={textStyle}>Talk prompts · content review pending</Text>
          <AppTextInput accessibilityLabel="Talk topic" value={topic} onChangeText={setTopic} maxLength={200} style={textStyle}/>
          {TOPIC_DRAFTS.map(pack=><View key={pack.id}>{button(pack.title,()=>setTopic(pack.title))}{pack.starters.map(s=><Text key={s} style={textStyle}>{s}</Text>)}</View>)}
          <Text style={textStyle}>Practice target: {target} seconds. {topic?`Topic: ${topic}`:''}</Text><View style={styles.row}>{button('20 seconds shorter',()=>setTarget(Math.max(20,target-20)))}{button('20 seconds longer',()=>setTarget(Math.min(120,target+20)))}</View>
          <View style={styles.row}><Switch accessibilityLabel="Queue minimal results for account sync" value={syncResults} onValueChange={setSyncResults}/><Text style={textStyle}>Sync minimal results to account</Text></View>
          {button('Check recording availability',()=>void request(speechState))}
          <Text style={textStyle}>Word variety and elapsed pace require a real recording. Acoustic Flow/Stamina and semantic relevance are unavailable in the current capability profile.</Text>
        </View>}
        {mode!=='talk'&&<View style={card}><View style={styles.row}><Switch accessibilityLabel="Save progress for device resume" value={saveDevice} onValueChange={setSaveDevice}/><Text style={textStyle}>Save progress for device resume</Text></View><View style={styles.row}><Switch accessibilityLabel="Queue minimal results for account sync" value={syncResults} onValueChange={setSyncResults}/><Text style={textStyle}>Sync minimal results to account</Text></View>
          {button('Start parent Tap-along',()=>void request(async()=>{setAutomatic(false);setReadingResult(null);await begin();}),!source.trim(),mode==='tap'?'primary':'secondary')}{mode!=='tap'&&button('Check automatic reading',()=>void request(speechState))}
        </View>}
        {mode!=='tap'&&<View style={card}><View style={styles.row}><Switch accessibilityLabel="Parent agrees to microphone practice" value={parentApproved} onValueChange={setParentApproved}/><Text style={textStyle}>I am the linked parent and agree to microphone practice on this device.</Text></View>
          <Text style={textStyle}>Audio is processed on this device and is not saved or uploaded. Initial consent needs an online parent-link check. Recognition is an English text-match estimate; pronunciation is unavailable.</Text>
          {button(mode==='talk'?'Start offline Talk recording':'Start offline reading',()=>void request(startAutomatic),!parentApproved||(mode!=='talk'&&!source.trim()),'primary')}
        </View>}
        {!!local?.draft&&button('Resume saved device practice',()=>void request(async()=>{setSaveDevice(true);setTextId(local.draft!.textId);setPassage(local.draft!.passage??null);await begin(local.draft!);}))}
        {!!local?.texts.length&&<View style={card}><Text style={textStyle}>Saved on device</Text>{local.texts.map(t=><View key={t.id} style={{gap:8}}>{button(t.text.slice(0,50),()=>{setSource(t.text);setTextId(t.id);setMode('my-text');setPassage(null);})}{button('Delete saved text',()=>void confirmChange('Delete saved text?','This removes the saved passage and any draft. A queued account deletion runs when you sync.',async()=>{setLocal(await store.enqueue({id:Crypto.randomUUID(),kind:'delete-text',payload:{id:t.id}}));}))}</View>)}</View>}
        <View style={card}><Text style={textStyle}>Saved to account</Text>{button('Load account texts',()=>void request(()=>loadTexts()))}
          {accountTexts.map(t=><View key={t.id} style={{gap:8}}>{button(t.text_content.slice(0,50),()=>{setTextId(t.id);setSource(t.text_content);setMode('my-text');setPassage(null);})}
            {button('Delete account text',()=>void confirmChange('Delete account text?','This queues permanent deletion of this saved account passage.',async()=>{setLocal(await store.enqueue({id:Crypto.randomUUID(),kind:'delete-text',payload:{id:t.id}}));setAccountTexts(list=>list.filter(item=>item.id!==t.id));}))}</View>)}
          {button('Revoke microphone consent and clear account results',()=>void confirmChange('Revoke consent and delete results?','This stops capture, revokes microphone consent and deletes account results for this child. You must be online.',async()=>{await capture.current?.dispose();await client.revokeConsent();setReadingHistory([]);await readingQueue({...scope,child:scope.childId}).clear();setLocal(await store.update(s=>({...s,consent:null,history:[],queue:s.queue.filter(q=>q.kind!=='session')})));}))}
          {textCursor&&button('Load more account texts',()=>void request(()=>loadTexts(textCursor)))}
        </View>
        <View style={card}><Text style={{...textStyle,fontWeight:'700'}}>Recent practice</Text>{!history.length&&<Text style={textStyle}>No practice results yet.</Text>}
          {history.map(h=><View key={h.clientSessionId} style={{gap:8}}><Text style={textStyle}>{new Date(h.endedAt).toLocaleString()} · {h.mode==='tap'?h.capabilityProfile==='nexy-tap'?`Read with Nexy · ${h.metrics.reached?.value} of ${h.metrics.total?.value} phrases marked`:`Parent progress ${h.metrics.parentProgress?.value??'unavailable'}%`:h.mode==='talk'?`Recognized word variety ${h.metrics.variety?.value??'unavailable'}`:`Recognized accuracy ${h.metrics.accuracy?.value??'unavailable'}%`}</Text>
            {button('View report',()=>{setMarked([]);setReadingResult(null);setTips([]);setTranscriptTokens([]);setResult(h);setStage('result');})}{button('Delete result',()=>void confirmChange('Delete this result?','This removes the device result and queues account deletion. It cannot be recovered after sync.',async()=>{setLocal(await store.enqueue({id:Crypto.randomUUID(),kind:'delete-session',payload:{id:h.clientSessionId}}));setReadingHistory(prev=>prev.filter(r=>r.clientSessionId!==h.clientSessionId));}))}</View>)}
          <Text style={textStyle}>Sync to load private Read with Nexy history and send pending practice for this child.</Text>
          {button('Sync pending changes',()=>void request(async()=>{const state=await readingQueue({...scope,child:scope.childId}).flush();if(state==='denied'){setReadingHistory([]);throw Error('Reading access changed. Check the selected child.');}setLocal(await store.sync(client.send));await loadHistory();if(state==='pending')setError('Some Read with Nexy results are waiting to sync.');}))}
          {historyCursor&&button('Load older account results',()=>void request(()=>loadHistory(historyCursor)))}
          <Text style={textStyle}>Clearing device data discards pending sync. Already-synced account data remains until you delete it.</Text>
          {button('Clear device data',()=>void confirmChange('Clear device data?','Saved passages, results, drafts and pending sync for this child will be removed from this device.',async()=>{await readingQueue({...scope,child:scope.childId}).clear();await store.clear();setReadingHistory([]);setLocal(null);setBootstrap(null);setSource('');setPassage(null);setError('Device data cleared. Recheck access to continue.');}))}
        </View>
      </>}
      {bootstrap&&stage==='reader'&&(activePage||mode==='talk')&&<View style={card}>
        <Text style={textStyle}>{mode==='talk'?topic||'Talk practice':`${passage?.title??'My passage'} · Page ${page+1}/${pages.length}`}</Text><Timer getElapsed={getElapsed} running={running}/>
        {automatic&&<MicrophoneFeedback readLevel={readLevel} running={running}/>}
        <View style={styles.row}>{button('Smaller text',()=>setFontSize(Math.max(20,fontSize-2)))}{button('Larger text',()=>setFontSize(Math.min(48,fontSize+2)))}</View>
        <Text style={textStyle}>{automatic?'Listening on this device. Highlighting shows recognized-text progress.':'Tap the last word read. Progress is marked by the parent.'}</Text>
        {activePage&&<Words text={activePage.text} cursor={Math.max(0,cursor-activePage.startToken)} tentative={automatic?Math.max(0,tentative-activePage.startToken):undefined} fontSize={fontSize} interactive={!automatic} onAdvance={next=>{if(running&&!automatic)setCursor(c=>Math.max(c,activePage.startToken+next));}}/>}
        <Text style={textStyle}>{mode==='talk'?'Speak about your topic. No meaning or grammar judgment will be made.':automatic?`${cursor}/${tokens.length} recognized units · final reconciliation may differ`:`${cursor}/${tokens.length} normalized units marked · ${omissions} omissions · ${repetitions} repetitions`}</Text>
        {!automatic&&<View style={styles.row}>{button('Mark omission',()=>{setMarked(m=>[...m,cursor]);setOmissions(n=>n+1);setCursor(c=>Math.min(tokens.length,c+1));},!running||cursor>=tokens.length)}{button('Mark repetition',()=>{setMarked(m=>[...m,Math.max(0,cursor-1)]);setRepetitions(n=>n+1);},!running||cursor===0)}</View>}
        {button(running?'Pause':'Resume',()=>void request(async()=>{if(running){pause();if(talkStop.current)clearTimeout(talkStop.current);if(automatic)await capture.current?.pause();}else{lease();if(automatic)await capture.current?.resume();start.current=performance.now();setRunning(true);if(automatic&&mode==='talk')talkStop.current=setTimeout(()=>void request(finishAutomaticTimer),Math.max(0,target*1000-getElapsed()));}}))}
        {!automatic&&activePage&&page<pages.length-1&&button('Next page',()=>setPage(p=>p+1),cursor<activePage.endToken)}
        {button('Finish and see report',()=>void request(finish),false,'primary')}{!automatic&&button('Save and resume later',()=>void request(saveDraft),!saveDevice)}
        {button('Cancel practice',()=>void request(async()=>{pause();if(talkStop.current)clearTimeout(talkStop.current);await capture.current?.dispose();capture.current=null;setStage('hub');}))}
      </View>}
      {stage==='result'&&result&&<View style={card}><Text style={{...textStyle,fontSize:22,fontWeight:'700'}}>{result.mode==='tap'?'Parent Tap-along report':'Offline recognition report'}</Text>
        {Object.entries(result.metrics).map(([name,m])=><Text key={name} style={textStyle}>{(result.capabilityProfile==='nexy-tap' ? ({reached:'Phrases marked',total:'Phrases in your turn'} as Record<string,string>)[name] : undefined)??({parentProgress:'Parent-reported progress',readingElapsed:'Reading elapsed time',parentOmissions:'Parent-marked omissions',parentRepetitions:'Parent-marked repetitions',correct:'Clear recognized units',uncertain:'Uncertain units',substitutions:'Substituted units',deletions:'Interior missed units',insertions:'Inserted units (includes repetitions)',repetitions:'Repeated units',selfCorrections:'Sorry correction cues (text pattern)',attempted:'Attempted reference units',total:'Total reference units',spoken:'Recognized spoken units',accuracy:'Recognized-text accuracy',completion:'Attempted completion',wcpm:'Correct recognized units/min'} as Record<string,string>)[name]??name}: {m.value??`Unavailable (${m.reason})`} {m.unit} · {m.quality}</Text>)}
        <Text style={textStyle}>{result.mode==='tap'?'Accuracy, acoustic pauses and pronunciation: unavailable. These results are parent reported and are not exam evidence.':'Text matching estimates recognition accuracy. Missing acoustic components stay unavailable; pronunciation is unvalidated and excluded. Child-speech quality has not been calibrated. Results are not exam evidence.'}</Text>
        {readingResult&&tips.map(tip=><Text key={tip.ruleId} style={textStyle}>{tip.text} {tip.exercise}</Text>)}
        {readingResult&&<View style={{gap:8}}><Text style={{...textStyle,fontWeight:'700'}}>Word observations · Clear means recognized text match</Text>
          {readingResult.observations.slice(observationOffset,observationOffset+50).map((observation,i)=><Text key={observationOffset+i} style={textStyle}>
            {observation.index!==null?tokens[observation.index]?.text:'Extra'}: {observation.label}{observation.spokenIndex!==null?` · recognized ${transcriptTokens[observation.spokenIndex]??''}`:''}
          </Text>)}
          <View style={styles.row}>{observationOffset>0&&button('Previous observations',()=>setObservationOffset(n=>Math.max(0,n-50)))}{observationOffset+50<readingResult.observations.length&&button('More observations',()=>setObservationOffset(n=>n+50))}</View>
        </View>}
        {(()=>{const key=result.mode==='tap'?'parentProgress':result.mode==='talk'?'variety':'accuracy';const previous=result.contentId?history.find(h=>h.clientSessionId!==result.clientSessionId&&h.endedAt<result.endedAt&&h.contentId===result.contentId&&h.contentVersion===result.contentVersion&&h.configVersion===result.configVersion&&h.grade===result.grade&&h.mode===result.mode&&h.capabilityProfile===result.capabilityProfile&&h.engineVersion===result.engineVersion&&h.modelVersion===result.modelVersion&&h.metrics[key]?.quality===result.metrics[key]?.quality):null;
          const now=result.metrics[key]?.value,before=previous?.metrics[key]?.value;
          return now!=null&&before!=null?<Text style={textStyle}>Same-passage comparison: {result.mode==='tap'?'parent-reported progress':result.mode==='talk'?'recognized-word variety':'recognized-text accuracy'} changed by {Math.round((now-before)*100)/100} percentage points. Pronunciation improvement is not inferred.</Text>:<Text style={textStyle}>No compatible previous attempt is available for comparison.</Text>;})()}
        {sourceDrills(source,marked,CONFIG,result.mode==='tap'?'parent-marked':'recognized-text-observation').map(d=><View key={d.index}><Text style={textStyle}>Practise together: {d.word}</Text><Text style={textStyle}>{d.sentence}</Text>{button(`Listen to ${d.word}`,()=>void request(()=>listen(d.sentence)))}</View>)}
        {button('Next practice',()=>{setStage('hub');setResult(null);setReadingResult(null);setTranscriptTokens([]);setTips([]);})}
      </View>}
    </ScrollView>
  </View>;
}
export default function FluencyScreen() {
  const {user,session,portalContexts}=useAuth();const enabled=useFeatureGuard('fluency_improver');
  const {data}=useStudentQuery<{profile:{id:string}}>('/student/dashboard','dashboard',120000,user?.userId,{enabled:!!user&&enabled,persist:true});
  const active=portalContexts?.activeContext,childId=active?.student_id??data?.profile.id;
  const accountId=user?.userId,authUserId=session?.supabaseSession.user.id,schoolId=user?.schoolId,contextId=portalContexts?.activeContextId??null;
  const scope=useMemo<Scope|null>(()=>accountId&&authUserId&&schoolId&&childId?{accountId,authUserId,schoolId,childId,contextId}:null,[accountId,authUserId,schoolId,childId,contextId]);
  if(!enabled)return null;
  if(!scope)return <View style={{flex:1}}><StudentHeader title="MAXX Fluency" showBackButton/><Text>Select a child from your account to start practice.</Text></View>;
  return <Workspace key={`${scope.accountId}:${scope.childId}:${scope.contextId}`} scope={scope}/>;
}
const styles=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',gap:12,alignItems:'center'}});
