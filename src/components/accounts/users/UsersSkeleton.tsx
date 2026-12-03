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
          backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(100,88,111,0.12)',
        },
        animStyle,
      ]}
    />
  );
}

/**
 * Single-clock shimmer skeleton mirroring UserDirectoryCard rows.
 */
export function UsersSkeleton({ isDark, wide }: { isDark: boolean; wide: boolean }) {
  const shimmer = useShimmerClock();
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;

  return (
    <View style={styles.wrap} accessibilityLabel="Loading users">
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
            <SkeletonBlock shimmer={shimmer} width={44} height={44} radius={14} isDark={isDark} />
            <View style={styles.copyCol}>
              <SkeletonBlock shimmer={shimmer} width="52%" height={15} radius={6} isDark={isDark} />
              <SkeletonBlock shimmer={shimmer} width="36%" height={12} radius={6} isDark={isDark} />
            </View>
          </View>

          <View style={styles.pillsRow}>
            <SkeletonBlock shimmer={shimmer} width={64} height={24} radius={8} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={52} height={24} radius={8} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={52} height={24} radius={8} isDark={isDark} />
          </View>

          <View style={styles.actionsRow}>
            <SkeletonBlock shimmer={shimmer} width={38} height={38} radius={11} isDark={isDark} />
            <SkeletonBlock shimmer={shimmer} width={38} height={38} radius={11} isDark={isDark} />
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
    padding: 12,
    gap: 10,
  },
  cardWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  leftRow: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  copyCol: {
    flex: 1,
    gap: 6,
  },
  pillsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
