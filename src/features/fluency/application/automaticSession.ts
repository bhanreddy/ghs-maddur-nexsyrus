import {AppState,PermissionsAndroid,Platform} from 'react-native';
import {acquireAudio,releaseAudio} from '../../../services/audioOwner';
import {createNativeSpeech} from '../platform/nativeSpeech';
import {createAlignmentWorker} from '../platform/alignmentWorker';
import {reduceRecognition,type RecognitionState} from '../core/recognition';
import {assessReading} from '../core/assessment';
import {assessTalk} from '../core/talk';
import {normalize} from '../core/text';
import {CONFIG} from '../core/config';
import {requestRecordingPermissionsAsync} from 'expo-audio';
import type {Grade,RecognitionEvent,SessionIdentity,Span} from '../core/contracts';
export function createAutomaticSession(options:{identity:SessionIdentity;grade:Grade;mode:'textbook'|'my-text'|'talk';source:string;targetSeconds:number;
  isCurrent:()=>boolean;parentConsent:()=>Promise<string>;countdown?:()=>Promise<void>;onLevel?:(level:number)=>void;onEvent:(event:RecognitionEvent)=>void;onFailure:(message:string)=>void}) {
  let state:RecognitionState={sessionId:options.identity.sessionId,segments:[]},consentId:string|null=null,started=0,failed=false,paused=true;
  let origin:number|null=null,stoppedAt=0;const appPauses:Span[]=[];
  let totalSamples=0,totalClipped=0,peak=0,hasStarted=false,engineVersion='unavailable',modelVersion='unavailable';
  const native=createNativeSpeech(message=>{failed=true;options.onFailure(message);void cancel();},options.onLevel);
  const valid=()=>{if(!options.isCurrent()||AppState.currentState!=='active')throw new Error('Practice interrupted by an account, child or app-state change');};
  async function cancel(){failed=true;if(!paused){stoppedAt=performance.now();paused=true;}try{await native.adapter.cancel();}finally{releaseAudio('fluency-capture');}}
  async function capture(){
    if(!paused)throw new Error('Recording is already running');
    if(failed)throw new Error('This recording was interrupted. Start a new attempt instead of resuming missing audio.');
    valid();const prepared=await native.adapter.prepare('en');valid();
    if(!prepared.ready)throw new Error('Offline recognition is unavailable in this build. Install a verified native build or use parent Tap-along.');
    if(hasStarted&&(engineVersion!==prepared.capabilities.engineVersion||modelVersion!==prepared.capabilities.modelVersion))throw new Error('Recognition assets changed; start a new session');
    engineVersion=prepared.capabilities.engineVersion;modelVersion=prepared.capabilities.modelVersion;
    if(!consentId)consentId=await options.parentConsent();valid();
    const granted=Platform.OS==='android'
      ? await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)===PermissionsAndroid.RESULTS.GRANTED
      : Platform.OS==='ios'?(await requestRecordingPermissionsAsync()).granted:false;
    valid();if(!granted)throw new Error('Microphone permission was denied. Parent Tap-along is available.');
    if(!hasStarted&&options.countdown){await options.countdown();valid();}
    const owner=await acquireAudio('fluency-capture',()=>{options.onFailure('Audio ownership changed');return cancel();});valid();if(!owner?.())throw new Error('Audio ownership changed');
    try{await native.adapter.start(options.identity,consentId,event=>{if(!options.isCurrent()||failed)return;const next=reduceRecognition(state,event);if(next!==state){state=next;options.onEvent(event);}});valid();started=performance.now();if(origin===null)origin=started;else appPauses.push({startMs:Math.max(0,stoppedAt-origin),endMs:started-origin});paused=false;hasStarted=true;}
    catch(error){await cancel();throw error;}
  }
  async function pause(){
    if(paused)return;
    stoppedAt=performance.now();paused=true;
    try{await native.adapter.finalize();const summary=native.summary();if(summary.interrupted!==false)failed=true;totalSamples+=summary.samples;totalClipped+=summary.samples*summary.clippedFraction;peak=Math.max(peak,summary.peak);}
    catch(error){failed=true;await cancel();throw error;}
    finally{releaseAudio('fluency-capture');}
  }
  return {
    start:capture,pause,resume:capture,
    cancel,
    async dispose(){try{await cancel();}finally{await native.adapter.dispose();}},
    async finish(){
      if(!hasStarted)throw new Error('No recording has started');
      valid();await pause();valid();
      const words=state.segments.filter(s=>s.final).flatMap(s=>s.words);
      const wallMs=Math.max(0,stoppedAt-(origin??stoppedAt)),usable=!failed&&totalSamples>0&&peak>0&&totalClipped/totalSamples<CONFIG.inputEvidence.maximumClippedFraction;
      const timing={recording:{startMs:0,endMs:wallMs},reading:{startMs:0,endMs:wallMs},appPauses,speech:null,speechQuality:'unavailable' as const};
      if(options.mode==='talk')return {metrics:assessTalk({transcript:words.map(w=>w.text).join(' '),timing,targetSeconds:options.targetSeconds,usable},CONFIG),consentId,state,capabilityProfile:'sherpa-text-clock-1',
        engineVersion,modelVersion};
      const worker=createAlignmentWorker();
      const alignment=await worker(normalize(options.source,CONFIG),words.flatMap(w=>normalize(w.text,CONFIG).map(t=>t.text)),CONFIG);valid();
      const reading=assessReading({reference:options.source,words,grade:options.grade,mode:options.mode,timing,inputQuality:usable?'usable':'insufficient',wordTiming:'unavailable'},CONFIG,alignment);
      return {metrics:reading.metrics,consentId,state,reading,capabilityProfile:'sherpa-text-clock-1',engineVersion,modelVersion};
    },
  };
}
