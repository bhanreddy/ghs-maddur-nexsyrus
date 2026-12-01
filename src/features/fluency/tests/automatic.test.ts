/* eslint @typescript-eslint/no-require-imports: off -- Hoisted Jest factories. */
import {createAutomaticSession} from '../application/automaticSession';
import {PermissionsAndroid} from 'react-native';
import {acquireAudio,releaseAudio} from '../../../services/audioOwner';
const mockListeners=new Map<string,(event:unknown)=>void>();
const mockReady={ready:true,blockers:[],capabilities:{engineVersion:'sherpa-onnx-2.0.1',modelVersion:'test-only-model',onDeviceVerified:true,locales:['en'],streaming:true,timestamps:'subword',confidence:'none',audioAccess:true,pronunciation:'unavailable'}};
const mockNative={prepare:jest.fn(),start:jest.fn(),finalize:jest.fn(),cancel:jest.fn(),dispose:jest.fn(),
  addListener:jest.fn((name:string,fn:(event:unknown)=>void)=>{mockListeners.set(name,fn);return {remove:()=>mockListeners.delete(name)};})};
jest.mock('expo-modules-core',()=>({requireOptionalNativeModule:()=>mockNative}));
jest.mock('react-native',()=>({AppState:{currentState:'active'},Platform:{OS:'android'},PermissionsAndroid:{request:jest.fn(),PERMISSIONS:{RECORD_AUDIO:'mic'},RESULTS:{GRANTED:'granted'}}}));
jest.mock('../platform/alignmentWorker',()=>({createAlignmentWorker:()=>async(reference:unknown,spoken:unknown,config:unknown)=>require('../core/alignment').reconcileFinal(reference,spoken,config)}));
const event=(text:string)=>({sessionId:'s',segmentId:'native-0',segmentOrder:0,revision:1,final:true,arrivalMs:100,words:text.split(' ').map(text=>({text}))});
const summary=(text:string,clippedFraction=0)=>({interrupted:false,events:[event(text)],samples:16000,clippedFraction,peak:0.5});
const options=()=>({identity:{sessionId:'s',accountId:'account',schoolId:1,childId:'child'},grade:'C3' as const,mode:'my-text' as const,source:'the red bird flies',targetSeconds:30,isCurrent:()=>true,parentConsent:jest.fn(async()=>'server-consent-id'),onEvent:jest.fn(),onFailure:jest.fn()});
beforeEach(()=>{jest.clearAllMocks();mockListeners.clear();mockNative.prepare.mockResolvedValue(mockReady);mockNative.start.mockResolvedValue(undefined);mockNative.cancel.mockResolvedValue(undefined);mockNative.dispose.mockResolvedValue(undefined);mockNative.finalize.mockResolvedValue(summary('the red bird flies'));(PermissionsAndroid.request as jest.Mock).mockResolvedValue('granted');});
test('native readiness and parent consent precede microphone permission/capture',async()=>{
  const config=options(),session=createAutomaticSession(config);await session.start();
  expect(config.parentConsent.mock.invocationCallOrder[0]).toBeLessThan((PermissionsAndroid.request as jest.Mock).mock.invocationCallOrder[0]);
  expect((PermissionsAndroid.request as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(mockNative.start.mock.invocationCallOrder[0]);
  await session.dispose();expect(mockListeners.size).toBe(0);
});
test('missing offline assets do not ask for microphone permission',async()=>{
  mockNative.prepare.mockResolvedValue({...mockReady,ready:false,blockers:['missing']});
  const config=options(),session=createAutomaticSession(config);await expect(session.start()).rejects.toThrow('unavailable');
  expect(config.parentConsent).not.toHaveBeenCalled();expect(PermissionsAndroid.request).not.toHaveBeenCalled();expect(mockNative.start).not.toHaveBeenCalled();await session.dispose();
});
test('denied permission never invokes capture',async()=>{
  (PermissionsAndroid.request as jest.Mock).mockResolvedValue('denied');const session=createAutomaticSession(options());
  await expect(session.start()).rejects.toThrow('denied');expect(mockNative.start).not.toHaveBeenCalled();await session.dispose();
});
test('pause/resume namespaces native segments and final callbacks are not double counted',async()=>{
  mockNative.finalize.mockResolvedValueOnce(summary('the red')).mockResolvedValueOnce(summary('bird flies'));
  const config=options(),session=createAutomaticSession(config);await session.start();mockListeners.get('onRecognition')!(event('the red'));
  await session.pause();await session.resume();mockListeners.get('onRecognition')!(event('bird flies'));const report=await session.finish();
  expect(report.metrics.accuracy.value).toBe(100);expect(report.state.segments).toHaveLength(2);expect(report.metrics.pronunciation.value).toBeNull();expect(report.metrics.smoothness.value).toBeNull();
  expect(config.parentConsent).toHaveBeenCalledTimes(1);await session.dispose();
});
test('clipped capture produces insufficient evidence rather than automatic scores',async()=>{
  mockNative.finalize.mockResolvedValue(summary('the red bird flies',0.1));const session=createAutomaticSession(options());await session.start();
  const result=await session.finish();expect(result.metrics.accuracy.value).toBeNull();expect(result.metrics.accuracy.reason).toBe('insufficient-evidence');await session.dispose();
});
test('account changes while preparing prevent consent/permission/capture',async()=>{
  let current=true;mockNative.prepare.mockImplementation(async()=>{current=false;return mockReady;});const config={...options(),isCurrent:()=>current};
  const session=createAutomaticSession(config);await expect(session.start()).rejects.toThrow('interrupted');expect(config.parentConsent).not.toHaveBeenCalled();expect(mockNative.start).not.toHaveBeenCalled();await session.dispose();
});

test('audio ownership interruption prevents scores from partial capture and blocks resume',async()=>{
  const config=options(),session=createAutomaticSession(config);await session.start();
  await acquireAudio('test-other-audio',()=>{});
  expect(config.onFailure).toHaveBeenCalledWith('Audio ownership changed');
  await expect(session.resume()).rejects.toThrow('interrupted');
  const report=await session.finish();expect(report.metrics.accuracy.value).toBeNull();
  expect(mockNative.cancel).toHaveBeenCalled();expect(mockListeners.size).toBe(0);
  releaseAudio('test-other-audio');await session.dispose();
});
test('events from another session are rejected before reaching the live guide',async()=>{
  const config=options(),session=createAutomaticSession(config);await session.start();
  mockListeners.get('onRecognition')!({...event('the red'),sessionId:'another-child-session'});
  expect(config.onEvent).not.toHaveBeenCalled();await session.dispose();
});

test('recording span, explicit pauses and reading time remain separate through resume',async()=>{
  let clock=1000;const spy=jest.spyOn(performance,'now').mockImplementation(()=>clock);
  try {
    const session=createAutomaticSession(options());await session.start();clock=6000;await session.pause();
    clock=16000;await session.resume();clock=21000;const report=await session.finish();
    expect(report.metrics.recordingDuration.value).toBe(20000);
    expect(report.metrics.appPausedDuration.value).toBe(10000);
    expect(report.metrics.readingElapsed.value).toBe(10000);
    await session.dispose();
  } finally {spy.mockRestore();}
});

test('finalization failure cannot be resumed into an apparently complete assessment',async()=>{
  const session=createAutomaticSession(options());await session.start();mockNative.finalize.mockRejectedValueOnce(new Error('native failure'));
  await expect(session.pause()).rejects.toThrow('native failure');
  await expect(session.resume()).rejects.toThrow('interrupted');
  expect(mockNative.cancel).toHaveBeenCalled();await session.dispose();
});

test('native interruption in the final summary suppresses scores even if its event was lost',async()=>{
  mockNative.finalize.mockResolvedValue({...summary('the red bird flies'),interrupted:true});
  const session=createAutomaticSession(options());await session.start();const report=await session.finish();
  expect(report.metrics.accuracy.value).toBeNull();await session.dispose();
});
