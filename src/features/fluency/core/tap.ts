import type { Config, Metric } from './contracts';
import { metric } from './config';
export function tapReport(input:{total:number;cursor:number;elapsedMs:number;omissions:number;repetitions:number},config:Config):Record<string,Metric> {
  if(!Number.isInteger(input.total)||input.total<1||!Number.isInteger(input.cursor)||input.cursor<0||input.cursor>input.total
    ||!Number.isFinite(input.elapsedMs)||input.elapsedMs<0||![input.omissions,input.repetitions].every(n=>Number.isInteger(n)&&n>=0))throw new Error('Invalid parent progress');
  const parent=(value:number,unit:string)=>metric(value,unit,'parent-reported','tap',config);
  return {parentProgress:parent(100*input.cursor/input.total,'%'),readingElapsed:parent(input.elapsedMs,'ms'),
    parentOmissions:parent(input.omissions,'units'),parentRepetitions:parent(input.repetitions,'units')};
}
