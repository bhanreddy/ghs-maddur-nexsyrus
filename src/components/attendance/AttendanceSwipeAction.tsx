import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import type { AttendanceActionProps } from './AttendanceActionButton';

const HANDLE_SIZE = 48;
const TRACK_INSET = 6;
const RETURN_SPRING = { damping: 24, stiffness: 260, mass: 0.7, overshootClamping: true, reduceMotion: ReduceMotion.System };

export default function AttendanceSwipeAction({ label, onPress, disabled = false, loading = false, foreground }: AttendanceActionProps & { foreground: string }) {
  const { theme } = useTheme();
  const [screenReader, setScreenReader] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const current = useRef({ disabled, loading, onPress });
  current.current = { disabled, loading, onPress };
  const x = useSharedValue(0);
  const origin = useSharedValue(0);
  const touchStartX = useSharedValue(0);
  const travel = useSharedValue(0);
  const gestureTravel = useSharedValue(0);
  const committed = useSharedValue(false);
  const busy = loading || submitting;
  const unavailable = disabled || busy;

  useEffect(() => {
    mounted.current = true;
    let readerChanged = false;
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', enabled => {
      readerChanged = true;
      setScreenReader(enabled);
    });
    void AccessibilityInfo.isScreenReaderEnabled().then(enabled => {
      if (mounted.current && !readerChanged) setScreenReader(enabled);
    }).catch(() => {});
    return () => { mounted.current = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if ((unavailable || screenReader) && !committed.value) {
      x.value = withTiming(0, { duration: 140, reduceMotion: ReduceMotion.System });
    }
  }, [unavailable, screenReader, committed, x]);

  const confirm = useCallback(async () => {
    // Policy may change between releasing the handle and this JS callback.
    if (!mounted.current || current.current.disabled || current.current.loading || inFlight.current) {
      if (!inFlight.current) {
        committed.value = false;
        x.value = withSpring(0, RETURN_SPRING);
      }
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    try {
      await current.current.onPress();
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        committed.value = false;
        x.value = withTiming(0, { duration: 180, reduceMotion: ReduceMotion.System });
        setSubmitting(false);
      }
    }
  }, [committed, x]);

  const pan = Gesture.Pan()
    .enabled(!unavailable && !screenReader)
    .maxPointers(1)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onBegin(event => {
      if (committed.value) return;
      cancelAnimation(x);
      origin.value = x.value;
      touchStartX.value = event.absoluteX;
      gestureTravel.value = travel.value;
    })
    .onUpdate(event => {
      if (committed.value || gestureTravel.value !== travel.value) return;
      x.value = Math.max(0, Math.min(travel.value, origin.value + event.absoluteX - touchStartX.value));
    })
    .onEnd(() => {
      if (committed.value || gestureTravel.value !== travel.value) return;
      // Distance, never velocity: a short flick must not start a biometric punch.
      if (travel.value > 0 && x.value >= travel.value * 0.92) {
        committed.value = true;
        x.value = withTiming(travel.value, { duration: 120, reduceMotion: ReduceMotion.System });
        runOnJS(confirm)();
      }
    })
    .onFinalize(() => {
      if (!committed.value) x.value = withSpring(0, RETURN_SPRING);
    });

  const handleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: unavailable ? 1 : 1 - Math.min(1, x.value / Math.max(1, travel.value) * 2) }));
  const c = theme.colors;
  const textStyle = { fontSize: theme.typography.fontSizeMD, fontWeight: '700' as const, textAlign: 'center' as const, flexShrink: 1 };
  const trackStyle = {
    minHeight: HANDLE_SIZE + TRACK_INSET * 2,
    borderRadius: theme.shape.borderRadiusFull,
    backgroundColor: disabled && !busy ? c.borderLight : c.primary,
    borderColor: disabled && !busy ? c.border : c.primary,
    borderWidth: 1,
  };

  if (screenReader) return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint="Starts location and biometric verification. Attendance is recorded after school confirmation."
    accessibilityState={{ disabled: unavailable, busy }} disabled={unavailable} onPress={confirm}
    style={[trackStyle, styles.fallback, { padding: theme.spacing.md, gap: theme.spacing.sm }]}>
    {busy && <ActivityIndicator color={foreground} />}
    <Text style={[textStyle, { color: disabled && !busy ? c.textSecondary : foreground }]}>{label}</Text>
  </Pressable>;

  return <View accessibilityRole="button" accessible accessibilityLabel={unavailable ? label : `Swipe to ${label.toLowerCase()}`}
    accessibilityHint={unavailable ? undefined : 'Drag the handle all the way to the right and release. Then verify your location and biometrics.'}
    accessibilityState={{ disabled: unavailable, busy }} onAccessibilityTap={confirm}
    onLayout={event => {
      const next = Math.max(0, event.nativeEvent.layout.width - HANDLE_SIZE - TRACK_INSET * 2);
      if (next === travel.value) return;
      travel.value = next;
      // Resizing cancels a partial swipe instead of confirming it.
      cancelAnimation(x);
      x.value = committed.value ? next : 0;
    }} style={[trackStyle, styles.track]}>
    <Animated.View pointerEvents="none" style={[styles.caption, { paddingHorizontal: HANDLE_SIZE + TRACK_INSET * 2 }, labelStyle]}>
      <Text style={[textStyle, { color: disabled && !busy ? c.textSecondary : foreground }]}>{unavailable ? label : `Swipe to ${label.toLowerCase()}`}</Text>
    </Animated.View>
    <GestureDetector gesture={pan}>
      <Animated.View testID="attendance-swipe-handle" accessible={false} style={[styles.handle, {
        backgroundColor: disabled && !busy ? c.surface : foreground,
        borderRadius: theme.shape.borderRadiusFull,
      }, handleStyle]}>
        {busy ? <ActivityIndicator color={c.primary} /> : <Ionicons name={disabled ? 'lock-closed-outline' : 'arrow-forward'} size={22} color={disabled ? c.textSecondary : c.primary} />}
      </Animated.View>
    </GestureDetector>
    {!unavailable && <View pointerEvents="none" style={styles.endMark}><Ionicons name="chevron-forward" size={18} color={foreground} /></View>}
  </View>;
}

const styles = StyleSheet.create({
  track: { justifyContent: 'center', overflow: 'hidden' },
  caption: { minHeight: HANDLE_SIZE + TRACK_INSET * 2, alignItems: 'center', justifyContent: 'center' },
  handle: { position: 'absolute', left: TRACK_INSET - 1, width: HANDLE_SIZE, height: HANDLE_SIZE, alignItems: 'center', justifyContent: 'center' },
  endMark: { position: 'absolute', right: TRACK_INSET + 12, opacity: 0.65 },
  fallback: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
