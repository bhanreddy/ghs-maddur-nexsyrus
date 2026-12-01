import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, ReduceMotion } from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { Surfaces } from '../../theme/themes';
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
  const luminance = channels.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const foreground = luminance > 0.179 ? Surfaces.dark.base : Surfaces.light.raised;
  return interaction === 'swipe'
    ? <AttendanceSwipeAction {...props} foreground={foreground} />
    : <PressAction {...props} foreground={foreground} />;
}

function PressAction({ label, onPress, disabled = false, loading = false, foreground }: AttendanceActionProps & { foreground: string }) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || loading, busy: loading }}
    disabled={disabled || loading} onPress={onPress}
    onPressIn={() => { scale.value = withTiming(0.97, { duration: 90, reduceMotion: ReduceMotion.System }); }}
    onPressOut={() => { scale.value = withSpring(1, { damping: 18, stiffness: 220, reduceMotion: ReduceMotion.System }); }}>
    <Animated.View style={[{ minHeight: 56, padding: theme.spacing.lg, borderRadius: theme.shape.borderRadiusLG,
      backgroundColor: theme.colors.primary, opacity: disabled ? 0.45 : 1, flexDirection: 'row', gap: theme.spacing.sm,
      alignItems: 'center', justifyContent: 'center' }, animated]}>
      {loading && <ActivityIndicator color={foreground} />}
      <Text style={{ color: foreground,
        fontSize: theme.typography.fontSizeLG, fontWeight: '700', textAlign: 'center', flexShrink: 1 }}>{label}</Text>
    </Animated.View>
  </Pressable>;
}
