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
import { accountsPalette } from '../../../styles/clayTokens';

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
  style,
}: {
  shimmer: SharedValue<number>;
  width: number | `${number}%`;
  height: number;
  radius?: number;
  isDark: boolean;
  style?: object;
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
          backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(100,88,111,0.12)',
        },
        animStyle,
        style,
      ]}
    />
  );
}

/**
 * Single-clock shimmer skeleton mirroring InvoiceCard geometry so load completion does not jump.
 */
export function InvoicesSkeleton({ isDark, wide }: { isDark: boolean; wide: boolean }) {
  const shimmer = useShimmerClock();
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;

  return (
    <View style={styles.wrap} accessibilityLabel="Loading invoices">
      {[0, 1, 2, 3, 4].map((idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            wide && styles.cardWide,
            { backgroundColor: surface, borderColor: border },
          ]}
        >
          <View style={styles.leftRow}>
            <SkeletonBlock shimmer={shimmer} width={42} height={42} radius={13} isDark={isDark} />
            <View style={styles.leftCopy}>
              <SkeletonBlock shimmer={shimmer} width="58%" height={15} radius={6} isDark={isDark} />
              <SkeletonBlock shimmer={shimmer} width="42%" height={12} radius={6} isDark={isDark} />
            </View>
          </View>

          <View style={wide ? styles.midWide : styles.midCompact}>
            <SkeletonBlock shimmer={shimmer} width={110} height={22} radius={8} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={92} height={12} radius={6} isDark={isDark} />
          </View>

          {wide ? (
            <View style={styles.progressWide}>
              <SkeletonBlock shimmer={shimmer} width="100%" height={6} radius={999} isDark={isDark} />
              <SkeletonBlock shimmer={shimmer} width="72%" height={11} radius={5} isDark={isDark} />
            </View>
          ) : null}

          <View style={styles.rightRow}>
            <SkeletonBlock shimmer={shimmer} width={78} height={20} radius={6} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={92} height={38} radius={12} isDark={isDark} />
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
    gap: 16,
  },
  leftRow: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  leftCopy: {
    flex: 1,
    gap: 6,
  },
  midWide: {
    flex: 1.1,
    gap: 6,
  },
  midCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressWide: {
    flex: 1,
    gap: 6,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
});
