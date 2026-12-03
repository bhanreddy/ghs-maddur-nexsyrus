import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { accountsPalette } from '../../styles/clayTokens';

function useShimmerClock() {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
  }, [pulse]);
  return pulse;
}

function SkeletonBlock({
  shimmer,
  width,
  height,
  radius = 10,
  isDark,
}: {
  shimmer: SharedValue<number>;
  width: number | `${number}%`;
  height: number;
  radius?: number;
  isDark: boolean;
}) {
  const animStyle = useAnimatedStyle(() => ({
    opacity: 0.42 + 0.34 * Math.sin(shimmer.value * Math.PI),
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(107,47,160,0.10)',
        },
        animStyle,
      ]}
    />
  );
}

/**
 * Single-clock shimmer skeleton mirroring StudentQrRowCard geometry at 60fps.
 */
export function StudentQrSkeleton({ isDark, wide }: { isDark: boolean; wide: boolean }) {
  const shimmer = useShimmerClock();
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;

  return (
    <View style={styles.wrap} accessibilityLabel="Loading student login QR records">
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            wide && styles.cardWide,
            { backgroundColor: surface, borderColor: border },
          ]}
        >
          <View style={styles.leftRow}>
            <SkeletonBlock shimmer={shimmer} width={24} height={24} radius={7} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={44} height={44} radius={14} isDark={isDark} />
            <View style={styles.copyCol}>
              <SkeletonBlock shimmer={shimmer} width="54%" height={15} radius={6} isDark={isDark} />
              <SkeletonBlock shimmer={shimmer} width="40%" height={11} radius={6} isDark={isDark} />
            </View>
          </View>

          <View style={styles.midRow}>
            <SkeletonBlock shimmer={shimmer} width={88} height={28} radius={9} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={118} height={32} radius={10} isDark={isDark} />
          </View>

          <View style={styles.rightRow}>
            <SkeletonBlock shimmer={shimmer} width={120} height={44} radius={12} isDark={isDark} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  leftRow: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  copyCol: {
    flex: 1,
    gap: 6,
  },
  midRow: {
    flex: 1.8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rightRow: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
