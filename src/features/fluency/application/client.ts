import { api } from '../../../services/apiClient';
import type { Bootstrap, Mutation, Passage, SavedResult, Scope } from './contracts';
export function fluencyClient(scope:Scope) {
  const identity={authUserId:scope.authUserId,contextId:scope.contextId};
  const options={silent:true,transportIdentity:identity};
  const query=`studentId=${encodeURIComponent(scope.childId)}`;
  const url=(path:string)=>`/fluency${path}?${query}`;
  return {
    bootstrap:()=>api.get<Bootstrap>(url('/bootstrap'),undefined,options),
    passages:(chapterId:string)=>api.get<Passage[]>(url(`/chapters/${encodeURIComponent(chapterId)}/passages`),undefined,options),
    consent:()=>api.post<{id:string;version:string}>(url('/consent'),{version:'parent-microphone-1',accepted:true},options),
    revokeConsent:()=>api.delete(url('/consent'),options),
    texts:(before?:{at:string;id:string})=>api.get<{items:{id:string;text_content:string;updated_at:string}[];next:{at:string;id:string}|null}>(url('/texts'),before?{beforeAt:before.at,beforeId:before.id}:undefined,options),
    history:(before?:{at:string;id:string})=>api.get<{items:{client_session_id:string;created_at:string;result:SavedResult}[];next:{at:string;id:string}|null}>(url('/sessions'),before?{beforeAt:before.at,beforeId:before.id}:undefined,options),
    async send(m:Mutation) {
      if(m.kind==='session')await api.post(url('/sessions'),m.payload,options);
      else if(m.kind==='text')await api.post(url('/texts'),m.payload,options);
      else if(m.kind==='delete-session')await api.delete(url(`/sessions/${encodeURIComponent((m.payload as {id:string}).id)}`),options);
      else await api.delete(url(`/texts/${encodeURIComponent((m.payload as {id:string}).id)}`),options);
    },
  };
}
