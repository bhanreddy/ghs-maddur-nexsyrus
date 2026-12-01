import React, { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/hooks/useTheme';
import { extractMediaToken } from '../../src/features/media/contracts';
export default function LearningScanner() {
    const router = useRouter(), { theme } = useTheme(), [permission, request] = useCameraPermissions(), [torch, setTorch] = useState(false), [message, setMessage] = useState('Place the learning code inside the frame.'), lock = useRef(false);
    const c = theme.colors;
    return <View style={{ flex: 1, backgroundColor: c.background, padding: 20 }}><Text style={{ fontSize: 24, fontWeight: '700', color: c.textPrimary, marginBottom: 12 }}>NEX MAXX · Scan to learn</Text><Text accessibilityLiveRegion="polite" style={{ color: c.textSecondary, marginBottom: 16 }}>{message}</Text>{permission?.granted ? <View style={{ flex: 1, borderRadius: 24, overflow: 'hidden' }}><CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { if (lock.current)
        return; lock.current = true; try {
        const token = extractMediaToken(data);
        setMessage('Recognized. Opening lesson…');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        router.replace({ pathname: '/q/[token]', params: { token, scanContext: 'camera' } } as never);
    }
    catch {
        setMessage("This isn't a NEX MAXX learning code. Tap Retry to scan again.");
    } }}/><View pointerEvents="none" style={{ position: 'absolute', top: '25%', left: '12%', width: '76%', aspectRatio: 1, borderWidth: 2, borderColor: c.primary, borderRadius: 24 }}/></View> : <Pressable accessibilityRole="button" onPress={() => void request()} style={{ padding: 20, backgroundColor: c.card, borderRadius: 16 }}><Text style={{ color: c.textPrimary }}>Allow camera access to scan your book.</Text></Pressable>}<View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>{[['Close', () => router.back()], ['Torch', () => setTorch(!torch)], ['Retry', () => { lock.current = false; setMessage('Place the learning code inside the frame.'); }]].map(([title, action]) => <Pressable key={String(title)} accessibilityRole="button" accessibilityLabel={String(title)} onPress={action as () => void} style={{ minHeight: 48, padding: 12 }}><Text style={{ color: c.primary, fontWeight: '600' }}>{String(title)}</Text></Pressable>)}</View></View>;
}
