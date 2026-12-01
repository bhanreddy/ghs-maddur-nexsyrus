import React,{useEffect,useState} from 'react';
import {View,Text,FlatList,Image,TextInput,StyleSheet,ActivityIndicator,Switch} from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import {useAuth} from '../../../src/hooks/useAuth';
import {useTheme} from '../../../src/hooks/useTheme';
import CustomButton from '../../../src/components/CustomButton';
import {questionBankDelivery as service,type PaperAsset,type PaperSnapshot} from '../../../src/services/questionBankDeliveryService';

function Figure({assessmentId,asset}:{assessmentId:string;asset:PaperAsset}){
  const {theme}=useTheme(),[url,setUrl]=useState(''),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{let alive=true;setUrl('');service.figure(assessmentId,asset).then(r=>{if(alive){setUrl(r.url);setError('');}}).catch(e=>{if(alive)setError(e.message||'Figure unavailable');});
    const timer=setTimeout(()=>{if(alive)setUrl('');},280000);return()=>{alive=false;clearTimeout(timer);};},[assessmentId,asset.assetId,asset.revision,retry]);
  return <View>{url?<Image accessibilityLabel={asset.alt} source={{uri:url}} resizeMode="contain" style={{width:'100%',aspectRatio:asset.printWidthMm/asset.printHeightMm}}/>:<CustomButton title={error?'Retry figure':'Load / refresh figure'} onPress={()=>setRetry(n=>n+1)}/>}<Text style={{color:theme.colors.textSecondary,fontSize:13}}>{asset.alt}</Text></View>;
}
export default function AssessmentQuestionPaper(){
  const auth=useAuth(),params=useLocalSearchParams<{id:string;assignmentId?:string}>();
  return <Paper key={`${auth.user?.userId||auth.user?.id||'signed-out'}:${auth.role}:${auth.schoolId}:${(auth.user?.permissions||[]).join(',')}:${auth.portalContexts?.activeContextId||''}:${(auth.portalContexts?.activeContext?.permissions||[]).join(',')}:${params.id}`} id={String(params.id)} assignmentId={params.assignmentId}/>;
}
function Paper({id,assignmentId}:{id:string;assignmentId?:string}){
  const {theme}=useTheme(),{isStudent}=useAuth(),[rows,setRows]=useState<PaperSnapshot[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0),[key,setKey]=useState(false),[attempt,setAttempt]=useState(''),[answers,setAnswers]=useState<Record<string,unknown>>({}),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  useEffect(()=>{let alive=true;setLoading(true);service.snapshots(id).then(r=>{if(alive){setRows(r);setError('');}}).catch(e=>{if(alive)setError(e.message||'Unable to load this assigned assessment');}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;setRows([]);};},[id,retry]);
  const act=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');try{await fn();}catch(e:any){setError(e.message||'Connection lost. Your answers remain on this screen; retry.');}finally{setBusy(false);}};
  const save=async()=>{if(!attempt)throw new Error('Start or resume your attempt first.');await service.save(attempt,Object.entries(answers).map(([snapshot_question_id,answer])=>({snapshot_question_id,answer})));setNotice('Answers saved.');};
  return <View style={[styles.page,{backgroundColor:theme.colors.background}]}><Text style={{color:theme.colors.textPrimary,fontSize:24,fontWeight:'700'}}>Question paper</Text>
    {loading?<ActivityIndicator color={theme.colors.primary}/>:null}{error?<View><Text accessibilityRole="alert" style={{color:theme.colors.danger}}>{error}</Text><CustomButton title="Retry" onPress={()=>setRetry(n=>n+1)}/></View>:null}{notice?<Text style={{color:theme.colors.success}}>{notice}</Text>:null}
    {!isStudent?<View style={styles.actions}><CustomButton title="A4 student paper" onPress={()=>void act(async()=>service.paper(id))}/><CustomButton title="Protected teacher key" onPress={()=>void act(async()=>service.paper(id,true))}/><Switch accessibilityLabel="Show teacher answers" value={key} onValueChange={setKey}/></View>:assignmentId&&!attempt?<CustomButton title="Start / resume attempt" disabled={busy} onPress={()=>void act(async()=>{const result=await service.start(assignmentId);if(result.status!=='in_progress'){setNotice(result.message||'This attempt is already submitted.');return;}setAttempt(result.attempt_id);if(result.questions)setRows(result.questions);if(Array.isArray(result.answers))setAnswers(Object.fromEntries(result.answers.map((a:any)=>[a.snapshot_question_id,a.answer])));})}/>:null}
    <FlatList data={rows} keyExtractor={s=>s.snapshot_id} initialNumToRender={4} windowSize={5} renderItem={({item:s})=>{const q=s.question_snapshot;return <View style={[styles.card,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border}]}><Text style={{color:theme.colors.textPrimary,fontWeight:'700'}}>{s.sequence}. {q.code} · {s.marks} marks</Text><Text style={{color:theme.colors.textPrimary,lineHeight:23}}>{q.question_text}</Text>
      {(q.assets||[]).filter(a=>key||a.role==='student').map(a=><Figure key={`${a.assetId}:${a.revision}`} assessmentId={id} asset={a}/>)}
      {q.options?.map(o=><CustomButton key={o.id} title={`${answers[s.snapshot_id]===o.id?'✓ ':''}${o.id}. ${o.text}`} disabled={!isStudent||!attempt||busy} onPress={()=>setAnswers(a=>({...a,[s.snapshot_id]:o.id}))}/>)}
      {isStudent&&q.question_type!=='mcq'?<TextInput accessibilityLabel={`Answer ${q.code}`} multiline editable={!!attempt&&!busy} value={String(answers[s.snapshot_id]||'')} onChangeText={text=>setAnswers(a=>({...a,[s.snapshot_id]:text}))} style={{minHeight:100,padding:12,borderWidth:1,borderColor:theme.colors.border,color:theme.colors.textPrimary,borderRadius:12}}/>:null}
      {key&&q.correct_answer!==undefined?<Text style={{color:theme.colors.textSecondary}}>Teacher key: {typeof q.correct_answer==='string'?q.correct_answer:JSON.stringify(q.correct_answer)}{'\n'}{q.rubric?.criteria.map(c=>`${c.criterion} [${c.marks}]`).join('\n')}</Text>:null}
    </View>;}} ListEmptyComponent={!loading?<Text style={{color:theme.colors.textSecondary}}>No available questions. This paper may be unpublished or outside your assignment.</Text>:null}/>
    {isStudent&&attempt?<View style={styles.actions}><CustomButton title="Save answers" disabled={busy} onPress={()=>void act(save)}/><CustomButton title="Save and submit" disabled={busy} onPress={()=>void act(async()=>{await save();await service.submit(attempt,`submit-${attempt}`);setNotice('Assessment submitted.');setAttempt('');})}/></View>:null}
  </View>;
}
const styles=StyleSheet.create({page:{flex:1,padding:16,gap:12},card:{padding:16,marginVertical:8,borderRadius:16,borderWidth:1,gap:12},actions:{flexDirection:'row',flexWrap:'wrap',gap:12}});
