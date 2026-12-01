import React,{useEffect,useState} from 'react';
import {View,Text,FlatList,ScrollView,TextInput,StyleSheet,Switch,ActivityIndicator} from 'react-native';
import {useRouter} from 'expo-router';
import {useAuth} from '../../src/hooks/useAuth';
import {useTheme} from '../../src/hooks/useTheme';
import CustomButton from '../../src/components/CustomButton';
import {questionBankDelivery as service} from '../../src/services/questionBankDeliveryService';
export default function AssignedBank(){const auth=useAuth();return <Bank key={`${auth.user?.userId||auth.user?.id||'signed-out'}:${auth.role}:${auth.schoolId}:${(auth.user?.permissions||[]).join(',')}:${auth.portalContexts?.activeContextId||''}:${(auth.portalContexts?.activeContext?.permissions||[]).join(',')}`}/>;}
function Bank(){
  const {theme}=useTheme(),auth=useAuth(),router=useRouter(),[destinations,setDestinations]=useState<any[]>([]),[destination,setDestination]=useState<any>(null),[assessments,setAssessments]=useState<any[]>([]),[assessment,setAssessment]=useState(''),[rows,setRows]=useState<any[]>([]),[selected,setSelected]=useState<Record<string,any>>({}),[offset,setOffset]=useState(0),[next,setNext]=useState<number|null>(null),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0),[conflicts,setConflicts]=useState<any[]>([]),[reason,setReason]=useState('');
  useEffect(()=>{let live=true;Promise.all([service.destinations(),service.assessments()]).then(([d,a])=>{if(live){setDestinations(d);setAssessments(a);setError('');}}).catch(e=>{if(live)setError(e.message||'Question bank unavailable');});return()=>{live=false;};},[refresh]);
  useEffect(()=>{const timer=setTimeout(()=>{setQuery(search);setOffset(0);},300);return()=>clearTimeout(timer);},[search]);
  useEffect(()=>{if(!destination)return;let live=true;setBusy(true);service.list({academicYearId:destination.academic_year_id,versionId:destination.version_id,chapterId:destination.chapter_id,offset,search:query}).then(r=>{if(live){setRows(r.items);setNext(r.next_offset);setError('');}}).catch(e=>{if(live)setError(e.message||'Unable to load assigned questions');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[destination,offset,query,refresh]);
  const chosen=Object.values(selected),marks=chosen.reduce((sum,q)=>sum+Number(q.marks),0);
  const publish=async()=>{
    if(!destination||!assessment||!chosen.length||busy)return;setBusy(true);setError('');
    try{
      const preview=await service.selectionPreview({academicYearId:destination.academic_year_id,versionId:destination.version_id,questions:chosen.map(q=>({id:q.id,revision:q.revision}))});
      if(preview.conflicts.length&&(!conflicts.length||reason.trim().length<10)){setConflicts(preview.conflicts);return;}
      const ids=[];for(const q of chosen)ids.push((await service.resolve({academicYearId:destination.academic_year_id,versionId:destination.version_id,questionId:q.id,revision:q.revision})).id);
      await service.publish(assessment,ids,preview.conflicts.map((c:any)=>({groupId:c.groupId,reason})));router.push({pathname:'/learning/assessment/[id]',params:{id:assessment}} as any);
    }catch(e:any){setError(e.message||'Unable to publish. Reload the questions and retry.');}finally{setBusy(false);}
  };
  if(auth.isStudent)return <View style={styles.page}><Text style={{color:theme.colors.textPrimary}}>Open the assessment assigned by your teacher to view its questions.</Text></View>;
  return <View style={[styles.page,{backgroundColor:theme.colors.background}]}><Text style={{color:theme.colors.textPrimary,fontSize:24,fontWeight:'700'}}>Assigned question bank</Text><Text style={{color:theme.colors.textSecondary}}>Choose released questions for an assessment. Published papers freeze their text, marking criteria and figures.</Text>
    {error?<View><Text accessibilityRole="alert" style={{color:theme.colors.danger}}>{error}</Text><CustomButton title="Retry" onPress={()=>setRefresh(n=>n+1)}/></View>:null}
    <ScrollView horizontal style={{maxHeight:85}} contentContainerStyle={styles.actions}>{destinations.map(d=><CustomButton key={`${d.version_id}:${d.chapter_id}`} title={`${destination?.chapter_id===d.chapter_id?'✓ ':''}${d.product} · ${d.chapter_title} (${d.question_count})`} onPress={()=>{setDestination(d);setSelected({});setOffset(0);setConflicts([]);}}/>)}</ScrollView>
    {!destinations.length&&!error?<Text style={{color:theme.colors.textSecondary}}>No approved question bank is assigned to this school and academic year.</Text>:null}
    <TextInput accessibilityLabel="Search assigned questions" placeholder="Search questions" placeholderTextColor={theme.colors.textMuted} value={search} onChangeText={setSearch} style={[styles.input,{color:theme.colors.textPrimary,borderColor:theme.colors.border}]}/>
    {busy?<ActivityIndicator color={theme.colors.primary}/>:null}
    <FlatList data={rows} keyExtractor={q=>q.id} initialNumToRender={8} windowSize={7} renderItem={({item:q})=><View style={[styles.row,{borderColor:theme.colors.border}]}><Switch accessibilityLabel={`Select ${q.code}`} value={!!selected[q.id]} onValueChange={()=>{setSelected(prior=>{const copy={...prior};if(copy[q.id])delete copy[q.id];else if(Object.keys(copy).length<100)copy[q.id]=q;return copy;});setConflicts([]);}}/><View style={{flex:1}}><Text style={{color:theme.colors.textPrimary,fontWeight:'600'}}>{q.code}</Text><Text style={{color:theme.colors.textSecondary}}>{q.pedagogical_type} · {q.marks} marks{q.visual?' · Student figure':''}</Text></View></View>}/>
    <View style={styles.actions}><CustomButton title="Previous" disabled={!offset||busy} onPress={()=>setOffset(Math.max(0,offset-50))}/><CustomButton title="Next" disabled={next===null||busy} onPress={()=>setOffset(next||0)}/><Text style={{color:theme.colors.textPrimary}}>{chosen.length} selected · {marks} marks</Text></View>
    <ScrollView horizontal style={{maxHeight:75}} contentContainerStyle={styles.actions}>{assessments.filter(a=>a.status==='draft').map(a=><CustomButton key={a.id} title={`${assessment===a.id?'✓ ':''}${a.title}`} onPress={()=>setAssessment(a.id)}/>)}</ScrollView>
    {!assessments.some(a=>a.status==='draft')?<Text style={{color:theme.colors.textSecondary}}>Create a draft assessment in the curriculum workspace before selecting a paper.</Text>:null}
    {conflicts.length?<ScrollView style={{maxHeight:150}}>{conflicts.map(c=><Text key={c.groupId} style={{color:theme.colors.danger}}>{c.codes.join(', ')}: {c.reason}</Text>)}<TextInput accessibilityLabel="Selection review reason" multiline value={reason} onChangeText={setReason} placeholder="Explain why these overlapping questions are independent (at least 10 characters)" placeholderTextColor={theme.colors.textMuted} style={[styles.input,{color:theme.colors.textPrimary,borderColor:theme.colors.border}]}/></ScrollView>:null}
    <CustomButton title="Review selection and publish paper" disabled={busy||!assessment||!chosen.length} onPress={()=>void publish()}/>
  </View>;
}
const styles=StyleSheet.create({page:{flex:1,padding:16,gap:12},actions:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:8},row:{flexDirection:'row',alignItems:'center',paddingVertical:14,gap:12,borderBottomWidth:StyleSheet.hairlineWidth},input:{borderWidth:1,padding:12,minHeight:48,borderRadius:12}});
