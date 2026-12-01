import {requireOptionalNativeModule} from 'expo-modules-core';
import type {Preparation,RecognitionEvent} from '../core/contracts';
import {createSpeechBoundary,type NativeSpeechPort} from './speechBoundary';
interface CaptureSummary {interrupted:boolean;events:RecognitionEvent[];samples:number;clippedFraction:number;peak:number}
interface NativeSpeech {
  prepare(locale:string):Promise<Preparation>;
  start(sessionId:string,consentId:string):Promise<void>;
  finalize():Promise<CaptureSummary>;
  cancel():Promise<void>;
  dispose():Promise<void>;
  addListener(name:'onRecognition'|'onCaptureError'|'onAudioLevel',fn:(event:RecognitionEvent&{code?:string;level?:number})=>void):{remove():void};
}
/** Real native module only. Missing runtime/build returns unavailable through the tested boundary. */
export function createNativeSpeech(onFailure:(reason:string)=>void,onLevel?:(level:number)=>void) {
  const native=requireOptionalNativeModule<NativeSpeech>('MaxxFluencySpeech');
  let summary:CaptureSummary={interrupted:true,events:[],samples:0,clippedFraction:0,peak:0};
  let detach:(()=>void)|null=null,emit:((event:RecognitionEvent)=>void)|null=null;
  let run=0,base=0,maxOrder=-1;
  const decorate=(event:RecognitionEvent)=>{const order=base+event.segmentOrder;maxOrder=Math.max(maxOrder,order);return {...event,segmentId:`${run}:${event.segmentId}`,segmentOrder:order};};
  const port:NativeSpeechPort|null=native?{
    prepare:locale=>native.prepare(locale),
    async start(identity,consent,callback){
      summary={interrupted:true,events:[],samples:0,clippedFraction:0,peak:0};emit=callback;
      run++;base=maxOrder+1;
      const transcript=native.addListener('onRecognition',e=>{if(e.sessionId===identity.sessionId)emit?.(decorate(e));});
      const failed=native.addListener('onCaptureError',e=>{if(e.sessionId===identity.sessionId)onFailure(e.code??'Capture interrupted');});
      const level=native.addListener('onAudioLevel',e=>{if(e.sessionId===identity.sessionId&&typeof e.level==='number'&&Number.isFinite(e.level)&&e.level>=0&&e.level<=1)onLevel?.(e.level);});
      detach=()=>{transcript.remove();failed.remove();level.remove();emit=null;};
      await native.start(identity.sessionId,consent);
    },
    async finalize(){try{summary=await native.finalize();summary.events.forEach(e=>emit?.(decorate(e)));}finally{detach?.();detach=null;}},
    async cancel(){detach?.();detach=null;await native.cancel();},
    async dispose(){detach?.();detach=null;await native.dispose();},
  }:null;
  return {adapter:createSpeechBoundary(port),summary:()=>summary};
}
