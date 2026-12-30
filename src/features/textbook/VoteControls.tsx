import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

type ButtonProps = {title:string; onPress:()=>void; selected?:boolean; disabled?:boolean; small?:boolean; label?:string};
export function VoteButton({title,onPress,disabled,selected,small,label}:ButtonProps) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{selected,disabled}}
    disabled={disabled} onPress={onPress} style={[s.button,small && s.small,selected && s.selected,disabled && s.disabled]}>
    <Text style={[s.buttonText,selected && s.white]}>{title}</Text>
  </Pressable>;
}

export const s=StyleSheet.create({
  outer:{flex:1,backgroundColor:'#F3F6FC'},body:{flex:1,width:'100%',maxWidth:700,alignSelf:'center',paddingHorizontal:16,
    paddingTop:38,paddingBottom:26,gap:10},
  flex:{flex:1},line:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8,justifyContent:'space-between'},
  stack:{gap:14,paddingBottom:12},answers:{flexDirection:'row',gap:6,flexWrap:'wrap'},
  button:{padding:12,borderRadius:10,backgroundColor:'#E3E9FA',justifyContent:'center',minHeight:46},
  small:{paddingHorizontal:10,paddingVertical:8,minHeight:42,flexGrow:1},
  selected:{backgroundColor:'#3932B6'},buttonText:{color:'#303184',fontWeight:'600',fontSize:14,textAlign:'center'},
  disabled:{opacity:0.42},card:{backgroundColor:'#FFFFFF',borderRadius:14,padding:12,gap:8,marginBottom:10},
  eyebrow:{fontSize:12,color:'#5145BC',fontWeight:'700',letterSpacing:1},heading:{fontSize:23,fontWeight:'700',color:'#14204B'},
  text:{color:'#1C2B4D',fontSize:16,lineHeight:23},muted:{color:'#4A5D7C',fontSize:14,lineHeight:20},
  name:{color:'#1C2B4D',fontSize:17,fontWeight:'700'},alert:{color:'#AB302C'},
  center:{flex:1,alignItems:'center',justifyContent:'center',gap:26},
  display:{flex:1,padding:36,alignItems:'center',justifyContent:'center',gap:36,backgroundColor:'#092F32'},
  large:{fontSize:36,textAlign:'center',fontWeight:'700'},white:{color:'white'},
  choice:{color:'#8CE4C2',fontSize:28,padding:10,fontWeight:'600'},
});
