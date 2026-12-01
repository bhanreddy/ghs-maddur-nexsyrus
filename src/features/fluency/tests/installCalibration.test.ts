import {createModelInstaller,type ModelFiles} from '../platform/modelInstaller';
import type {ModelManifest} from '../platform/modelPolicy';
import {evaluateAcousticCandidate} from '../calibration/acousticEvaluation';
const manifest:ModelManifest={id:'test-model',version:'1',runtimeVersion:'test-only',locale:'en',license:'test-only',redistributionReviewed:true,files:[{path:'encoder.onnx',bytes:10,sha256:'a'.repeat(64),url:'https://models.example.test/encoder'}]};
function fixture(){let present=false;const files:ModelFiles={freeBytes:async()=>100,verifiedHash:async()=>present?{bytes:10,sha256:'a'.repeat(64)}:null,
  download:jest.fn(async()=>{present=true;}),activateAtomically:jest.fn(async()=>{}),removeStaging:jest.fn(async()=>{present=false;})};return files;}
test('installer verifies bytes and hash before atomic activation and can reuse completed downloads',async()=>{
  const files=fixture(),installer=createModelInstaller(files,['https://models.example.test']);await installer.install(manifest,jest.fn(),new AbortController().signal);
  expect(files.activateAtomically).toHaveBeenCalledTimes(1);await installer.install(manifest,jest.fn(),new AbortController().signal);expect(files.download).toHaveBeenCalledTimes(1);
});
test('corrupt bytes never activate and staging is removed',async()=>{
  const files=fixture();files.verifiedHash=async()=>({bytes:10,sha256:'b'.repeat(64)});
  await expect(createModelInstaller(files,['https://models.example.test']).install(manifest,jest.fn(),new AbortController().signal)).rejects.toThrow('checksum');
  expect(files.activateAtomically).not.toHaveBeenCalled();expect(files.removeStaging).toHaveBeenCalled();
});
test('cancellation preserves the old active model and unreviewed assets cannot download',async()=>{
  const files=fixture(),signal=new AbortController();signal.abort();
  await expect(createModelInstaller(files,['https://models.example.test']).install(manifest,jest.fn(),signal.signal)).rejects.toThrow('cancelled');
  await expect(createModelInstaller(files,['https://models.example.test']).install({...manifest,redistributionReviewed:false},jest.fn(),new AbortController().signal)).rejects.toThrow('LICENSE');
  expect(files.activateAtomically).not.toHaveBeenCalled();expect(files.download).not.toHaveBeenCalled();
});
test('human rating disagreement is separated and cannot enable acoustic scores',()=>{
  const row={consentReference:'test-only-consent',recordingReference:'test-only-recording',ageBand:'C3',locale:'en-IN',noise:'realistic' as const,firstRaterCorrect:true,secondRaterCorrect:false,acousticScore:95};
  const result=evaluateAcousticCandidate([row],80);expect(result.productionScoringEnabled).toBe(false);expect(result.groups[0].disagreements).toBe(1);expect(result.groups[0].precision).toBeNull();
  expect(()=>evaluateAcousticCandidate([{...row,consentReference:''}],80)).toThrow('consented');
});
