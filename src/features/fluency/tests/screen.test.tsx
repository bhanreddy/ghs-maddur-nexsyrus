/* eslint @typescript-eslint/no-require-imports: off -- Jest hoists mock factories before module imports. */
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {TextInput} from 'react-native';
import FluencyScreen from '../FluencyScreen';
jest.mock('../../../hooks/useTheme',()=>({useTheme:()=>({theme:require('../../../theme/types').defaultLightTheme})}));
jest.mock('../../../components/StudentHeader',()=> 'StudentHeader');
jest.mock('../../../components/LogoLoader',()=> 'LogoLoader');
jest.mock('../../../components/AppTextInput',()=>require('react-native').TextInput);
jest.mock('react-native-reanimated',()=>({useReducedMotion:()=>true}));
jest.mock('../../../hooks/useFeatures',()=>({useFeatureGuard:()=>true}));
jest.mock('../../../hooks/useStudentQuery',()=>({useStudentQuery:()=>({data:{profile:{id:'child'}}})}));
jest.mock('../../../hooks/useAuth',()=>({useAuth:()=>({user:{userId:'owner',schoolId:1},session:{supabaseSession:{user:{id:'auth'}}},portalContexts:null})}));
jest.mock('../../intelligence-compiler/androidAnswerVoice',()=>({androidAnswerVoice:{stop:jest.fn(),available:jest.fn().mockResolvedValue(false)}}));
jest.mock('expo-crypto',()=>({randomUUID:()=>`id-${Math.random()}`,CryptoDigestAlgorithm:{SHA256:'SHA256'},digestStringAsync:async()=> 'test-only-content-hash'}));
jest.mock('../application/client',()=>({fluencyClient:()=>({bootstrap:async()=>({studentId:'child',schoolId:1,grade:'C3',configVersion:'fluency-1.0.0',leaseExpiresAt:new Date(Date.now()+60000).toISOString(),chapters:[],microphoneConsentEligible:true}),send:async()=>{},history:async()=>({items:[],next:null})})}));
test('parent can enter My Text, practise with taps and see an honest report without microphone access',async()=>{
  let tree!:renderer.ReactTestRenderer;
  await act(async()=>{tree=renderer.create(<FluencyScreen/>);});
  const press=async(label:string)=>{let button=tree.root.findAll(n=>n.children.includes(label))[0];while(button&&!button.props.onPress)button=button.parent!;if(!button)throw new Error(`Missing button: ${label}`);await act(async()=>{button.props.onPress();});};
  await press('My Text');
  await act(async()=>{tree.root.findByType(TextInput).props.onChangeText('The red bird flies.');});
  await press('Start parent Tap-along');
  const word=tree.root.findAll(n=>n.props.accessibilityLabel==='red'&&typeof n.props.onPress==='function')[0];
  await act(async()=>{word!.props.onPress();});
  await press('Finish and see report');
  expect(JSON.stringify(tree.toJSON())).toContain('Parent-reported progress');
  expect(JSON.stringify(tree.toJSON())).toContain('Accuracy, acoustic pauses and pronunciation: unavailable');
  await act(async()=>{tree.unmount();});
});

test('a saved parent draft resumes as Tap-along after switching modes',async()=>{
  let tree!:renderer.ReactTestRenderer;
  await act(async()=>{tree=renderer.create(<FluencyScreen/>);});
  const press=async(label:string)=>{let button=tree.root.findAll(n=>n.children.includes(label))[0];while(button&&!button.props.onPress)button=button.parent!;if(!button)throw new Error(`Missing button: ${label}`);await act(async()=>{button.props.onPress();});};
  await press('My Text');
  await act(async()=>{tree.root.findByType(TextInput).props.onChangeText('The bright bird sings.');});
  await act(async()=>{tree.root.findAll(n=>n.props.accessibilityLabel==='Save progress for device resume'&&typeof n.props.onValueChange==='function')[0].props.onValueChange(true);});
  await press('Start parent Tap-along');await press('Save and resume later');await press('Talk');await press('Resume saved device practice');
  expect(JSON.stringify(tree.toJSON())).toContain('Tap the last word read.');
  await press('Finish and see report');expect(JSON.stringify(tree.toJSON())).toContain('Parent Tap-along report');
  await press('Next practice');expect(JSON.stringify(tree.toJSON())).not.toContain('Start offline reading');
  await act(async()=>{tree.unmount();});
});
