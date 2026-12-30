import type { WeekResult, DecisionReview } from './week';
import type { Choice, Draft, Item, Round, VoteSummary } from './vote';

export const feedbackLabels={'use-again':'Use again',adjust:'Needs changes',stop:'Stop trial'};
export const issueLabels={none:'No issue',preparation:'Preparation',entry:'Answer entry',cards:'Cards',
  device:'Phone',sync:'Sync',content:'Lesson content'};
export type Observation={enrollmentId:string;round:Round;manual:Choice;read:Choice|'unread'|'rejected'};
export type PilotInput={
  usualPrepSeconds:number;lessonPrepSeconds:number;firstMs:number;freshMs:number;reviewMs:number;
  entryCorrections:number;interrupted:boolean;feedback:keyof typeof feedbackLabels;issue:keyof typeof issueLabels;observations:Observation[];
};
export type Trial=Omit<PilotInput,'feedback'|'usualPrepSeconds'|'lessonPrepSeconds'> & {
  feedback?:PilotInput['feedback'];usual:string;actual:string;begun:boolean;since:number|null;
};
type Counts={opportunities:number;accepted:number;misread:number;unread:number;rejected:number;changed:number};
export type Metrics=Omit<PilotInput,'observations'> & {scansExcluded?:boolean;scans:Record<Round,Counts>;corrections:number};
export type PilotLesson=Pick<VoteSummary,'enrolled'|'present'|'absent'|'matched'|'firstCorrect'|'freshCorrect'|
  'bothRight'|'improved'|'regressed'|'bothWrong'|'incomplete'|'missedFresh'|'independentPairs'> & {
  week?:WeekResult;day:string;period:number;revision:number;metrics:Metrics;firstOnly:number;freshOnly:number;neither:number;unread:number;
};
export type PilotReport={
  management:boolean;
  quality:Counts & {excluded:number;accuracy:number|null;status:'insufficient'|'stop'|'target-met'};
  groups:{review?:DecisionReview;key:string;edition:string;bookRevision:number;skill:string;
    questions:Pick<Item,'code'|'question'|'version'|'activityRevision'>[];
    sections:{name:string;lessons:PilotLesson[]}[]}[];
};

export function newTrial():Trial {
  return {usual:'',actual:'',firstMs:0,freshMs:0,reviewMs:0,since:null,begun:false,entryCorrections:0,interrupted:false,
    observations:[],issue:'none'};
}
export const validPrep=(p:Trial)=>[p.usual,p.actual].every(s=>/^\d{1,5}$/.test(s) && Number(s)<=86400);
export const ready=(p:Trial)=>p.begun && validPrep(p) && !!p.feedback;

// Each edit checkpoints the active stage. Never charge time spent away from the editor.
export function checkpoint(d:Draft,patch:Partial<Draft>,pause=false,now=Date.now()):Draft {
  const next={...d,...patch};
  if (!next.trial) return next;
  const p={...next.trial};
  if (patch.responses && d.trial?.begun) {
    // Response edits keep roster order. Count replaced choices, including an absence
    // that clears both rounds. Repeated taps and help toggles do not change a choice.
    for (const [i,row] of patch.responses.entries()) {
      const old=d.responses[i];
      if (old===row || old?.enrollmentId!==row.enrollmentId) continue;
      for (const round of ['first','fresh'] as const) {
        if (old[round].help && old[round].value!==row[round].value) p.entryCorrections++;
      }
    }
  }
  const start=d.trial?.since;
  if (start!=null && d.step!=='discussion') {
    const key=`${d.step}Ms` as const;
    p[key]+=Math.max(0,now-start);
    if (now<start) p.interrupted=true;
  }
  p.since=p.begun && !pause && next.step!=='discussion'?now:null;
  return {...next,trial:p};
}
export function resume(d:Draft,now=Date.now()):Draft {
  const p=d.trial;
  if (!p?.begun) return d;
  return {...d,trial:{...p,interrupted:p.interrupted || p.since!=null,since:d.step==='discussion'?null:now}};
}
export function measurements(p:Trial):PilotInput {
  if (!ready(p) || !p.feedback) throw Error('Check preparation and teacher feedback.');
  return {usualPrepSeconds:Number(p.usual),lessonPrepSeconds:Number(p.actual),feedback:p.feedback,
    issue:p.issue,entryCorrections:p.entryCorrections,firstMs:p.firstMs,freshMs:p.freshMs,reviewMs:p.reviewMs,interrupted:p.interrupted,observations:p.observations};
}
export function restoreTrial(input:PilotInput):Trial {
  const {usualPrepSeconds,lessonPrepSeconds,...rest}=input;
  return {...rest,usual:String(usualPrepSeconds),actual:String(lessonPrepSeconds),begun:true,since:null};
}
export const readCard=(data:string):Observation['read']=>
  data.length===16 && /^NEXMAXX:VOTE:1:[ABCD]$/.test(data) ? data[15] as Choice:'rejected';
