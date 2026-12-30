import { cameraModule } from './camera';
import React, { useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { readPageQR } from './worksheet';

export function PageScanner({ close, scan }: { close: () => void; scan: (code: string) => void }) {
  const { CameraView, useCameraPermissions }=cameraModule();
  const [permission,request] = useCameraPermissions();
  const [message,setMessage] = useState('');
  const lock = useRef(false);
  const button = (title: string, action: () => void) =>
    <Pressable accessibilityRole="button" onPress={action} style={{backgroundColor:'#EFF6FF',borderRadius:12,padding:16}}>
      <Text style={{color:'#1E3A8A',fontWeight:'700',textAlign:'center'}}>{title}</Text>
    </Pressable>;
  return <Modal visible onRequestClose={close}>
    <View style={{flex:1,padding:24,backgroundColor:'#0F172A',justifyContent:'center',gap:18}}>
      <Text style={{color:'white',fontSize:24,fontWeight:'700'}}>Scan textbook page</Text>
      {permission?.granted && !message ?
        <CameraView style={{height:'52%',width:'100%'}} facing="back" barcodeScannerSettings={{barcodeTypes:['qr']}}
          onMountError={()=>setMessage('Camera unavailable. Enter the printed code instead.')}
          onBarcodeScanned={({data})=>{
            if (lock.current) return;
            lock.current = true;
            const code = readPageQR(data);
            if (code) scan(code);
            else setMessage('This is not a NEXMAXX textbook page code.');
          }} /> :
        !message && button('Allow camera access',async()=>{
          try { if (!(await request()).granted) setMessage('Camera access denied. You can enter the printed code.'); }
          catch { setMessage('Camera unavailable. You can enter the printed code.'); }
        })}
      {!!message && <Text accessibilityRole="alert" style={{color:'#FFE4B9',fontSize:17}}>{message}</Text>}
      {!!message && button('Retry scan',()=>{lock.current=false;setMessage('');})}
      {button('Enter code instead',close)}
    </View>
  </Modal>;
}
