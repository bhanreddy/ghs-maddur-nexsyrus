import type {RecognitionState} from '../core/recognition';
import type {ReadingResult} from '../core/assessment';
declare const __DEV__:boolean;
/** Developer-local only. No network, console, filesystem, production import or automatic retention. */
export function inspectCalibration(state:RecognitionState,result:ReadingResult) {
  if(typeof __DEV__==='undefined'||!__DEV__)throw new Error('Calibration inspection is development-only');
  return {
    sessionId:state.sessionId,
    revisions:state.segments.map(s=>({segmentId:s.segmentId,revision:s.revision,final:s.final,arrivalMs:s.arrivalMs,words:s.words.map(w=>({...w}))})),
    alignment:result.alignment,metrics:result.metrics,
    limitations:['Arrival times are not acoustic word times','Text matches do not establish pronunciation','No human validation is implied'],
  };
}
