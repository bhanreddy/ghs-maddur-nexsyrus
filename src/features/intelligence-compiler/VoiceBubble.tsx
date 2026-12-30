import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';

export type VoicePhase = 'starting' | 'listening' | 'transcribing' | 'review';

const violet = '#482880';
const teal = '#096064';
const ink = '#F6FAFF';
export const copilotAccent = { violet, teal, ink };
const waveform = [0.45, 0.78, 1, 0.67, 0.42] as const;

function enterBubble() {
  'worklet';
  const timing = { duration: 230, easing: Easing.out(Easing.cubic) };
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.96 }] },
    animations: { opacity: withTiming(1, timing), transform: [{ scale: withTiming(1, timing) }] },
  };
}

function VoiceBar({ height, index, pulse }: { height: number; index: number; pulse: { value: number } }) {
  const motion = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 + 0.38 * Math.sin(Math.PI * pulse.value - index * 0.74) * pulse.value }],
  }));
  return <Animated.View style={[styles.bar, { height: height * 24 }, motion]} />;
}

export function VoiceBubble({ phase, label, transcript, children }: {
  phase: VoicePhase; label: string; transcript: string; children?: React.ReactNode;
}) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  const heard = !!transcript;
  const animate = !reduced && (phase === 'listening' || phase === 'transcribing');
  useEffect(() => {
    if (animate) pulse.value = withRepeat(withTiming(1, {
      duration: phase === 'transcribing' ? 1000 : heard ? 600 : 870, easing: Easing.inOut(Easing.sin),
    }), -1, true);
    else pulse.value = 0;
    return () => cancelAnimation(pulse);
  }, [animate, heard, phase, pulse]);

  return (
    <Animated.View entering={reduced ? undefined : enterBubble}
      style={[styles.bubble, { borderRadius: theme.shape.borderRadiusXL, padding: theme.spacing.md, gap: theme.spacing.sm }]}>
      <LinearGradient pointerEvents="none" colors={[violet, teal]} end={{ x: 1, y: 0.8 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.row, { gap: theme.spacing.md }]}>
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.signal}>
          {phase === 'review' ? <Ionicons name="checkmark" size={22} color={ink} /> : waveform.map((height, index) =>
            <VoiceBar key={index} height={height} index={index} pulse={pulse} />)}
        </View>
        <View style={styles.words}>
          <Text accessibilityLiveRegion="polite" style={{ color: ink, fontSize: theme.typography.fontSizeMD, fontWeight: '700' }}>{label}</Text>
          {phase !== 'review' && transcript ? <Text numberOfLines={2} style={{ color: ink }}>{transcript}</Text> : null}
        </View>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: { overflow: 'hidden', backgroundColor: violet },
  row: { flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1 },
  signal: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF22', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  bar: { width: 3, borderRadius: 3, backgroundColor: ink },
});
