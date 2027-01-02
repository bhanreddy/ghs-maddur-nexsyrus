import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { schoolColorWithAlpha } from '../../constants/schoolConfig';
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
  const progressFillStyle = useAnimatedStyle(() => {
    const ratio = travel.value > 0 ? Math.min(1, x.value / travel.value) : 0;
    return {
      opacity: unavailable ? 0 : Math.min(0.38, ratio * 0.45),
      transform: [{ scaleX: ratio }],
    };
  });
  const labelStyle = useAnimatedStyle(() => ({
    opacity: unavailable ? 1 : 1 - Math.min(1, (x.value / Math.max(1, travel.value)) * 2),
  }));

  const c = theme.colors;
  const isDark = theme.dark;
  const primary = c.primary;
  const primaryDark = c.primaryDark || primary;
  const disabledVisual = disabled && !busy;

  const textStyle = {
    fontSize: theme.typography.fontSizeMD,
    fontWeight: '700' as const,
    letterSpacing: 0.15,
    textAlign: 'center' as const,
    flexShrink: 1,
  };

  const trackStyle: ViewStyle = {
    minHeight: HANDLE_SIZE + TRACK_INSET * 2,
    borderRadius: theme.shape.borderRadiusFull,
    backgroundColor: disabledVisual
      ? (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)')
      : primary,
    borderColor: disabledVisual
      ? (isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)')
      : 'rgba(255,255,255,0.44)',
    borderBottomColor: disabledVisual
      ? (isDark ? 'rgba(0,0,0,0.22)' : 'rgba(15,23,42,0.14)')
      : 'rgba(15,23,42,0.24)',
    borderWidth: 1,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: disabledVisual
            ? (isDark ? 'inset 0 1px 0 rgba(255,255,255,0.12)' : 'inset 0 1px 0 rgba(255,255,255,0.85)')
            : `0 12px 28px ${schoolColorWithAlpha(primary, 0.34)}, inset 0 1px 0 rgba(255,255,255,0.52), inset 0 -1.5px 0 rgba(0,0,0,0.24)`,
        } as ViewStyle)
      : Platform.OS === 'ios' && !disabledVisual
        ? { shadowColor: primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16 }
        : !disabledVisual
          ? { elevation: 4 }
          : {}),
  };

  if (screenReader) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Starts location and biometric verification. Attendance is recorded after school confirmation."
        accessibilityState={{ disabled: unavailable, busy }}
        disabled={unavailable}
        onPress={confirm}
        style={[trackStyle, styles.fallback, { padding: theme.spacing.md, gap: theme.spacing.sm }]}
      >
        {!disabledVisual && (
          <LinearGradient
            colors={[primary, primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        )}
        {busy && <ActivityIndicator color={foreground} />}
        <Text style={[textStyle, { color: disabledVisual ? (isDark ? 'rgba(226,232,240,0.68)' : '#475569') : foreground }]}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <View
      accessibilityRole="button"
      accessible
      accessibilityLabel={unavailable ? label : `Swipe to ${label.toLowerCase()}`}
      accessibilityHint={unavailable ? undefined : 'Drag the handle all the way to the right and release. Then verify your location and biometrics.'}
      accessibilityState={{ disabled: unavailable, busy }}
      onAccessibilityTap={confirm}
      onLayout={event => {
        const next = Math.max(0, event.nativeEvent.layout.width - HANDLE_SIZE - TRACK_INSET * 2);
        if (next === travel.value) return;
        travel.value = next;
        // Resizing cancels a partial swipe instead of confirming it.
        cancelAnimation(x);
        x.value = committed.value ? next : 0;
      }}
      style={[trackStyle, styles.track]}
    >
      {/* Crystal liquid pill body gradient & specular bevel */}
      {!disabledVisual && (
        <>
          <LinearGradient
            colors={[schoolColorWithAlpha(primary, 0.96), primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.03)', 'rgba(125,211,252,0.12)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.progressFill, { transformOrigin: 'left' } as ViewStyle, progressFillStyle]}
          />
        </>
      )}

      {/* Top Fresnel specular rim line */}
      <LinearGradient
        colors={
          disabledVisual
            ? ['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0.05)']
            : ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.92)', 'rgba(186,230,253,0.42)']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topRim}
        pointerEvents="none"
      />

      <Animated.View pointerEvents="none" style={[styles.caption, { paddingHorizontal: HANDLE_SIZE + TRACK_INSET * 2 }, labelStyle]}>
        <Text
          style={[
            textStyle,
            { color: disabledVisual ? (isDark ? 'rgba(226,232,240,0.72)' : '#475569') : foreground },
          ]}
        >
          {unavailable ? label : `Swipe to ${label.toLowerCase()}`}
        </Text>
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View
          testID="attendance-swipe-handle"
          accessible={false}
          style={[
            styles.handle,
            {
              backgroundColor: disabledVisual ? (isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.82)') : foreground,
              borderRadius: theme.shape.borderRadiusFull,
              borderWidth: 1,
              borderColor: disabledVisual ? (isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.08)') : 'rgba(255,255,255,0.92)',
            },
            Platform.OS === 'web' && !disabledVisual
              ? ({ boxShadow: '0 4px 12px rgba(15,23,42,0.22), inset 0 1.5px 0 rgba(255,255,255,1), inset 0 -1px 0 rgba(15,23,42,0.12)' } as ViewStyle)
              : undefined,
            handleStyle,
          ]}
        >
          {!disabledVisual && (
            <LinearGradient
              colors={['rgba(255,255,255,0.85)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.handleSheen}
              pointerEvents="none"
            />
          )}
          {busy ? (
            <ActivityIndicator color={primary} />
          ) : (
            <Ionicons
              name={disabled ? 'lock-closed-outline' : 'arrow-forward'}
              size={22}
              color={disabledVisual ? (isDark ? 'rgba(226,232,240,0.68)' : '#475569') : primary}
            />
          )}
        </Animated.View>
      </GestureDetector>

      {!unavailable && (
        <View pointerEvents="none" style={styles.endMark}>
          <Ionicons name="chevron-forward" size={16} color={foreground} style={{ opacity: 0.42 }} />
          <Ionicons name="chevron-forward" size={16} color={foreground} style={{ opacity: 0.82, marginLeft: -9 }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { justifyContent: 'center', overflow: 'hidden' },
  topRim: { position: 'absolute', top: 0, left: 22, right: 22, height: 1.5, borderRadius: 2 },
  progressFill: { ...StyleSheet.absoluteFillObject, backgroundColor: '#FFFFFF' },
  caption: { minHeight: HANDLE_SIZE + TRACK_INSET * 2, alignItems: 'center', justifyContent: 'center' },
  handle: {
    position: 'absolute',
    left: TRACK_INSET - 1,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  handleSheen: { position: 'absolute', top: 0, left: 0, right: 0, height: '55%' },
  endMark: { position: 'absolute', right: TRACK_INSET + 12, flexDirection: 'row', alignItems: 'center' },
  fallback: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
