export interface HumanRatedWord {
  consentReference:string;recordingReference:string;ageBand:string;locale:string;noise:'quiet'|'realistic';
  firstRaterCorrect:boolean;secondRaterCorrect:boolean;acousticScore:number|null;
}
/** Offline review aid only. This function cannot enable production pronunciation scoring. */
export function evaluateAcousticCandidate(rows:HumanRatedWord[],threshold:number) {
  if(!Number.isFinite(threshold)||threshold<0||threshold>100)throw new Error('Invalid review threshold');
  const groups:Record<string,{total:number;disagreements:number;missing:number;tp:number;tn:number;fp:number;fn:number}>={};
  const recordings=new Set<string>();
  for(const row of rows) {
    if(!row.consentReference||!row.recordingReference||!row.ageBand||!row.locale||!['quiet','realistic'].includes(row.noise)
      ||typeof row.firstRaterCorrect!=='boolean'||typeof row.secondRaterCorrect!=='boolean'
      ||(row.acousticScore!==null&&(!Number.isFinite(row.acousticScore)||row.acousticScore<0||row.acousticScore>100)))throw new Error('Invalid consented human rating');
    recordings.add(row.recordingReference);
    const key=JSON.stringify([row.ageBand,row.locale,row.noise]);
    const group=groups[key]??={total:0,disagreements:0,missing:0,tp:0,tn:0,fp:0,fn:0};group.total++;
    if(row.firstRaterCorrect!==row.secondRaterCorrect){group.disagreements++;continue;}
    if(row.acousticScore===null){group.missing++;continue;}
    const accepted=row.acousticScore>=threshold;
    if(accepted&&row.firstRaterCorrect)group.tp++;else if(accepted)group.fp++;else if(row.firstRaterCorrect)group.fn++;else group.tn++;
  }
  return {productionScoringEnabled:false as const,recordingCount:recordings.size,groups:Object.entries(groups).map(([key,g])=>({key,...g,
    precision:g.tp+g.fp?g.tp/(g.tp+g.fp):null,recall:g.tp+g.fn?g.tp/(g.tp+g.fn):null,
    falseAcceptance:g.fp+g.tn?g.fp/(g.fp+g.tn):null})),
  blockers:['LICENSED_PHONEME_MODEL_REQUIRED','INDEPENDENT_CHILD_VALIDATION_REQUIRED','EDUCATOR_REVIEW_REQUIRED']};
}
