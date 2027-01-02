import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { Surfaces } from '../../theme/themes';
import { schoolColorWithAlpha } from '../../constants/schoolConfig';
import AttendanceSwipeAction from './AttendanceSwipeAction';

export interface AttendanceActionProps {
  label: string;
  onPress: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  interaction?: 'press' | 'swipe';
}

export default function AttendanceActionButton({ interaction = 'press', ...props }: AttendanceActionProps) {
  const { theme } = useTheme();
  const hex = theme.colors.primary.replace('#', '');
  const channels = hex.length === 6 ? [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) : [0, 0, 0];
  const luminance = channels
    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const foreground = luminance > 0.179 ? Surfaces.dark.base : Surfaces.light.raised;
  return interaction === 'swipe'
    ? <AttendanceSwipeAction {...props} foreground={foreground} />
    : <PressAction {...props} foreground={foreground} />;
}

function PressAction({ label, onPress, disabled = false, loading = false, foreground }: AttendanceActionProps & { foreground: string }) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const primary = theme.colors.primary;
  const primaryDark = theme.colors.primaryDark || primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => { scale.value = withTiming(0.97, { duration: 90, reduceMotion: ReduceMotion.System }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 18, stiffness: 220, reduceMotion: ReduceMotion.System }); }}
    >
      <Animated.View
        style={[
          styles.pill,
          {
            backgroundColor: primary,
            borderColor: 'rgba(255,255,255,0.42)',
            borderBottomColor: 'rgba(15,23,42,0.22)',
            opacity: disabled ? 0.45 : 1,
          },
          Platform.OS === 'web'
            ? ({
                boxShadow: `0 10px 26px ${schoolColorWithAlpha(primary, 0.34)}, inset 0 1px 0 rgba(255,255,255,0.52), inset 0 -1.5px 0 rgba(0,0,0,0.22)`,
              } as ViewStyle)
            : Platform.OS === 'ios'
              ? { shadowColor: primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 14 }
              : { elevation: 4 },
          animated,
        ]}
      >
        <LinearGradient
          colors={[schoolColorWithAlpha(primary, 0.92), primaryDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.1)', 'rgba(255,255,255,0.9)', 'rgba(186,230,253,0.4)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.topRim}
          pointerEvents="none"
        />
        {loading && <ActivityIndicator color={foreground} />}
        <Text
          style={{
            color: foreground,
            fontSize: theme.typography.fontSizeMD,
            fontWeight: '700',
            letterSpacing: 0.2,
            textAlign: 'center',
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 58,
    paddingHorizontal: 22,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  topRim: {
    position: 'absolute',
    top: 0,
    left: 22,
    right: 22,
    height: 1.5,
    borderRadius: 2,
  },
});
