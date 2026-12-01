import {api,downloadFile} from './apiClient';
export interface PaperAsset {assetId:string;revision:number;checksum:string;role:'student'|'teacher';alt:string;printWidthMm:number;printHeightMm:number}
export interface PaperSnapshot {snapshot_id:string;sequence:number;marks:number;question_snapshot:{code:string;question_text:string;question_type:string;options:{id:string;text:string}[]|null;assets:PaperAsset[];correct_answer?:unknown;rubric?:{criteria:{criterion:string;marks:number}[]}}}
const unwrap=<T,>(value:any):T=>value.data===undefined?value:value.data;
export const questionBankDelivery={
  destinations:async()=>unwrap<any[]>(await api.get('/question-bank/assigned/destinations',undefined,{cache:'no-store'})),
  assessments:async()=>unwrap<any[]>(await api.get('/question-bank/assessments',undefined,{cache:'no-store'})),
  selectionPreview:async(input:unknown)=>unwrap<any>(await api.post('/question-bank/selection/preview',input)),
  list:async(params:Record<string,unknown>)=>unwrap<{items:any[];next_offset:number|null}>(await api.get('/question-bank/assigned',params,{cache:'no-store'})),
  resolve:async(input:{academicYearId:string;versionId:string;questionId:string;revision:number})=>unwrap<any>(await api.post('/question-bank/assigned/resolve',input)),
  publish:async(assessmentId:string,questionIds:string[],resolutions:{groupId:string;reason:string}[]=[])=>unwrap<any>(await api.post(`/curriculum/assessments/${assessmentId}/publish`,{question_ids:questionIds,selection_resolutions:resolutions})),
  snapshots:async(id:string)=>unwrap<PaperSnapshot[]>(await api.get(`/curriculum/assessments/${id}/snapshots`,undefined,{cache:'no-store'})),
  figure:async(id:string,asset:PaperAsset)=>unwrap<{url:string;expires_in:number}>(await api.get(`/curriculum/assessments/${id}/figures/${asset.assetId}/${asset.revision}/download`,undefined,{cache:'no-store'})),
  start:async(assignmentId:string)=>unwrap<any>(await api.post(`/curriculum/assessment-assignments/${assignmentId}/attempts`,{})),
  save:async(attemptId:string,answers:{snapshot_question_id:string;answer:unknown}[])=>api.patch(`/curriculum/assessment-attempts/${attemptId}`,{answers}),
  submit:async(attemptId:string,key:string)=>api.post(`/curriculum/assessment-attempts/${attemptId}/submit`,{},{headers:{'Idempotency-Key':key}}),
  paper:async(id:string,teacherKey=false)=>downloadFile(`/curriculum/assessments/${id}/paper?teacher_key=${teacherKey}`,teacherKey?'teacher-key.html':'student-paper.html',{discardTemporaryFile:true}),
};
