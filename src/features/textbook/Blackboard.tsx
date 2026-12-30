import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { SubtractionModel } from './client';
import { blocks, move, moves, validPair, type Move } from './subtraction';

interface Props {
  model: SubtractionModel; title: string; close: () => void;
  print: (numbers: [number,number]) => void;
}

export function Blackboard({ model, title, close, print }: Props) {
  const [left,setLeft] = useState(String(model.minuend));
  const [right,setRight] = useState(String(model.subtrahend));
  const [history,setHistory] = useState([blocks(model.minuend)]);
  const [show,setShow] = useState(false);
  const a = Number(left), b = Number(right);
  const valid = validPair(a,b), current = history[history.length-1];
  const allowed = moves(current,b);
  function reset(value = a) {
    setShow(false);
    setHistory([blocks(value)]);
  }
  function change(value: string, first: boolean) {
    const digits = value.replace(/[^0-9]/g,'').slice(0,2);
    if (first) setLeft(digits); else setRight(digits);
    reset(first ? Number(digits) : a);
  }
  function doMove(action: Move) {
    const next = move(current,b,action);
    if (next !== current) setHistory([...history,next]);
    setShow(false);
  }
  function button(label: string, onPress: () => void, enabled = true, primary = false) {
    return <Pressable accessibilityRole="button" disabled={!enabled} onPress={onPress}
      style={[s.button,primary && s.primary,!enabled && s.disabled]}>
      <Text style={[s.text,primary && s.primaryText]}>{label}</Text>
    </Pressable>;
  }
  return <Modal visible onRequestClose={close} animationType="slide">
    <ScrollView style={s.canvas} contentContainerStyle={s.inner} keyboardShouldPersistTaps="handled">
      <View style={s.row}>
        <Text style={s.eyebrow}>NEXMAXX  /  LIVE BLACKBOARD</Text>
        {button('Close board',close)}
      </View>
      <Text style={s.title}>{title}</Text>
      <View style={s.equation}>
        <TextInput style={s.number} accessibilityLabel="Starting number" value={left} onChangeText={v=>change(v,true)}
          keyboardType="number-pad" maxLength={2} selectTextOnFocus />
        <Text style={s.sign}>−</Text>
        <TextInput style={s.number} accessibilityLabel="Subtract" value={right} onChangeText={v=>change(v,false)}
          keyboardType="number-pad" maxLength={2} selectTextOnFocus />
        <Text style={s.sign}>=</Text>
        <Text style={s.answer} accessibilityLiveRegion="polite">{valid && show ? a-b : '?'}</Text>
      </View>
      {!valid ? <Text accessibilityRole="alert" style={s.hint}>Use two numbers from 10 to 99. The first must be at least as large as the second.</Text> :
        <>
          <View style={s.place}>
            <View style={s.column}>
              <Text style={s.text}>{current.tens} tens</Text>
              <View style={s.pile}>{Array.from({length:current.tens},(_,i) =>
                <View key={i} style={s.rod}>{Array.from({length:10},(_,j)=><View key={j} style={s.segment}/>)}</View>)}</View>
            </View>
            <View style={[s.column,s.divider]}>
              <Text style={s.text}>{current.ones} ones</Text>
              <View style={s.pile}>{Array.from({length:current.ones},(_,i)=><View key={i} style={s.cube}/>)}</View>
            </View>
          </View>
          <Text style={s.hint} accessibilityLiveRegion="polite">
            {allowed.exchange ? 'Exchange one ten for ten ones. The total stays the same.' :
              allowed.done ? 'Count the remaining blocks, then check your answer.' :
              `Taken away  ·  ${current.removedTens} tens and ${current.removedOnes} ones`}
          </Text>
          <View style={s.row}>
            {button('Exchange a ten',()=>doMove('exchange'),allowed.exchange,allowed.exchange)}
            {button('Take 1 one',()=>doMove('one'),allowed.one,allowed.one)}
            {button('Take 1 ten',()=>doMove('ten'),allowed.ten,!allowed.one && !allowed.exchange && allowed.ten)}
          </View>
          <View style={s.row}>
            {button('Undo',()=>{setHistory(history.slice(0,-1));setShow(false);},history.length>1)}
            {button('Reset',()=>reset())}
            {button(show?'Hide answer':'Reveal answer',()=>setShow(!show))}
          </View>
          <View style={s.row}>
            {button('Original problem',()=>{setLeft(String(model.minuend));setRight(String(model.subtrahend));reset(model.minuend);})}
            {button('Print worksheet',()=>print([a,b]))}
          </View>
        </>}
    </ScrollView>
  </Modal>;
}

const s = StyleSheet.create({
  canvas:{flex:1,backgroundColor:'#092F32'},inner:{width:'100%',maxWidth:820,alignSelf:'center',padding:18,paddingVertical:42,gap:16},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,flexWrap:'wrap'},
  eyebrow:{color:'#A0E7CF',fontWeight:'700',letterSpacing:1,flexGrow:1,fontSize:12},
  title:{color:'#FFFFFF',fontSize:25,fontWeight:'700'},
  text:{color:'#F2FFFA',fontSize:16,fontWeight:'600'},
  equation:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9},
  sign:{fontSize:28,color:'#FFFFFF'},answer:{fontSize:33,color:'#FFDD82',fontWeight:'700',minWidth:43,textAlign:'center'},
  number:{fontSize:31,fontWeight:'700',width:68,padding:6,borderRadius:10,color:'#FFFFFF',backgroundColor:'#1B4A4D',textAlign:'center'},
  button:{minHeight:46,justifyContent:'center',paddingHorizontal:14,borderRadius:12,borderWidth:1,borderColor:'#669695'},
  primary:{backgroundColor:'#8CE4C2',borderColor:'#8CE4C2'},primaryText:{color:'#07382E'},disabled:{opacity:0.42},
  place:{flexDirection:'row',backgroundColor:'#124246',borderRadius:16,paddingVertical:16,minHeight:195},
  column:{flex:1,alignItems:'center',gap:16,paddingHorizontal:10},divider:{borderLeftWidth:1,borderColor:'#62898A'},
  pile:{flexDirection:'row',flexWrap:'wrap',gap:6,justifyContent:'center'},
  rod:{backgroundColor:'#83E0C0',width:13,borderRadius:3,overflow:'hidden'},
  segment:{height:12,borderBottomWidth:1,borderColor:'#276857'},cube:{height:20,width:20,borderRadius:4,backgroundColor:'#FFDD82'},
  hint:{color:'#E4F8EC',fontSize:17,lineHeight:24,textAlign:'center'},
});
