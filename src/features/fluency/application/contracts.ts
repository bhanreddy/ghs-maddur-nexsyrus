import type { Config, Grade, Metric, Mode } from '../core/contracts';
export interface Scope { accountId:string; authUserId:string; schoolId:number; childId:string; contextId:string|null }
export interface Passage { id:string; chapterId:string; blockId:string; text:string; title:string; subject:string; grade:Grade; version:string; revision:number; curriculumVersionId:string }
export interface Bootstrap { studentId:string; schoolId:number; grade:Grade; configVersion:string; configuration?:Config; leaseExpiresAt:string; chapters:{id:string;title:string;subject:string}[]; microphoneConsentEligible:boolean;consent?:{id:string;version:string}|null }
export interface SavedResult {
  clientSessionId:string;mode:Mode;grade:Grade;configVersion:string;contentId:string|null;contentVersion:string|null;
  engineVersion:string;modelVersion:string;capabilityProfile:string;consentId:string|null;startedAt:string;endedAt:string;metrics:Record<string,Metric>;
}
export interface Draft { textId:string;source:string;grade:Grade;page:number;cursor:number;elapsedMs:number;omissions:number;repetitions:number;passage?:Passage|null;startedAt:string;clientSessionId:string;configVersion:string }
export type Mutation = { id:string; kind:'session'|'delete-session'|'text'|'delete-text'; payload:SavedResult|{id:string;text:string;syncConsent:true}|{id:string} };
export interface LocalState {
  bootstrap:Bootstrap|null; passages:Record<string,Passage[]>; history:SavedResult[]; queue:Mutation[];
  texts:{id:string;text:string}[];draft:Draft|null;
  consent?:{id:string;version:string}|null;
  feedbackHistory?:{ruleId:string;variant:number}[];
}
export const sameScope=(a:Scope|null,b:Scope)=>!!a&&a.accountId===b.accountId&&a.authUserId===b.authUserId&&a.schoolId===b.schoolId&&a.childId===b.childId&&a.contextId===b.contextId;
