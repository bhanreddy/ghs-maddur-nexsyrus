import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import type { SchoolTheme } from '../../theme/types';
import { GlassSurfaces } from '../../theme/themes';
import { schoolColorWithAlpha } from '../../constants/schoolConfig';
import LiquidGlassWebFluid from './LiquidGlassWebFluid';

// Real backdrop blur only on static surfaces on iOS; Android uses high-opacity frosted glass.
export const ALLOW_REAL_BLUR = Platform.OS === 'ios';

export interface GlassPalette {
  isDark: boolean;
  primary: string;
  primarySoft: string;
  primaryBorder: string;
  // Shared fluid world colors
  worldGradient: readonly [string, string, string];
  orbA: string;
  orbB: string;
  orbC: string;
  // Glass card optics (translucent face + Fresnel rim + inner bevel + prismatic sheen)
  cardFill: string;
  cardFillStrong: string;
  cardFillSubtle: string;
  cardBorder: string;
  cardBorderStrong: string;
  cardBottomBevel: string;
  specularTop: readonly [string, string, string];
  sheen: readonly [string, string, string];
  sheenStrong: readonly [string, string, string];
  dockFill: string;
  dockFallback: string;
  dockBorder: string;
  // High-contrast typography on glass (>= 4.5:1)
  ink: string;
  body: string;
  muted: string;
  // Semantic accents tuned for glass legibility
  emerald: string;
  emeraldSoft: string;
  emeraldBorder: string;
  amber: string;
  amberSoft: string;
  amberBorder: string;
  coral: string;
  coralSoft: string;
  coralBorder: string;
  cyan: string;
  cyanSoft: string;
  // Web bevel shadow tokens
  cardShadow: ViewStyle;
  cardShadowStrong: ViewStyle;
}

export function getGlassPalette(theme: SchoolTheme): GlassPalette {
  const isDark = theme.dark;
  const primary = theme.colors.primary;
  const glass = isDark ? GlassSurfaces.dark : GlassSurfaces.light;

  return {
    isDark,
    primary,
    primarySoft: schoolColorWithAlpha(primary, isDark ? 0.22 : 0.11),
    primaryBorder: schoolColorWithAlpha(primary, isDark ? 0.42 : 0.28),
    worldGradient: isDark
      ? (['#060B18', '#0D1530', '#0A1E2B'] as const)
      : (['#EAF2FF', '#F3EEFF', '#E6F7F5'] as const),
    orbA: schoolColorWithAlpha(primary, isDark ? 0.34 : 0.17),
    orbB: isDark ? 'rgba(14,165,233,0.22)' : 'rgba(56,189,248,0.19)',
    orbC: isDark ? 'rgba(16,185,129,0.16)' : 'rgba(45,212,191,0.16)',
    cardFill: isDark ? 'rgba(255,255,255,0.065)' : glass.card,
    cardFillStrong: isDark ? 'rgba(255,255,255,0.105)' : glass.cardStrong,
    cardFillSubtle: isDark ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.52)',
    cardBorder: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.88)',
    cardBorderStrong: isDark ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.96)',
    cardBottomBevel: isDark ? 'rgba(0,0,0,0.28)' : 'rgba(15,23,42,0.09)',
    specularTop: isDark
      ? (['rgba(255,255,255,0.04)', 'rgba(255,255,255,0.55)', 'rgba(125,211,252,0.16)'] as const)
      : (['rgba(255,255,255,0.35)', 'rgba(255,255,255,1.0)', 'rgba(186,230,253,0.45)'] as const),
    sheen: isDark
      ? (['rgba(255,255,255,0.11)', 'rgba(255,255,255,0.02)', schoolColorWithAlpha(primary, 0.08)] as const)
      : (['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.12)', schoolColorWithAlpha(primary, 0.05)] as const),
    sheenStrong: isDark
      ? (['rgba(255,255,255,0.18)', 'rgba(125,211,252,0.06)', schoolColorWithAlpha(primary, 0.14)] as const)
      : (['rgba(255,255,255,0.82)', 'rgba(224,242,254,0.26)', schoolColorWithAlpha(primary, 0.07)] as const),
    dockFill: isDark ? 'rgba(10,16,32,0.68)' : 'rgba(255,255,255,0.72)',
    dockFallback: isDark ? 'rgba(11,17,34,0.92)' : 'rgba(248,251,255,0.94)',
    dockBorder: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.95)',
    ink: isDark ? '#F8FAFC' : '#0F172A',
    body: isDark ? '#E2E8F0' : '#334155',
    muted: isDark ? 'rgba(226,232,240,0.72)' : '#475569',
    emerald: isDark ? '#34D399' : '#047857',
    emeraldSoft: isDark ? 'rgba(16,185,129,0.18)' : 'rgba(16,185,129,0.13)',
    emeraldBorder: isDark ? 'rgba(52,211,153,0.40)' : 'rgba(5,150,105,0.28)',
    amber: isDark ? '#FBBF24' : '#B45309',
    amberSoft: isDark ? 'rgba(245,158,11,0.18)' : 'rgba(245,158,11,0.14)',
    amberBorder: isDark ? 'rgba(251,191,36,0.40)' : 'rgba(217,119,6,0.28)',
    coral: isDark ? '#FB7185' : '#BE123C',
    coralSoft: isDark ? 'rgba(244,63,94,0.18)' : 'rgba(225,29,72,0.11)',
    coralBorder: isDark ? 'rgba(251,113,133,0.42)' : 'rgba(190,18,60,0.26)',
    cyan: isDark ? '#38BDF8' : '#0369A1',
    cyanSoft: isDark ? 'rgba(56,189,248,0.18)' : 'rgba(14,165,233,0.12)',
    cardShadow: Platform.select({
      web: {
        boxShadow: isDark
          ? '0 10px 28px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.16), inset 0 -1px 0 rgba(0,0,0,0.28)'
          : '0 8px 24px rgba(15,23,42,0.06), inset 0 1px 0 rgba(255,255,255,0.92), inset 0 -1px 0 rgba(15,23,42,0.05)',
      } as ViewStyle,
      ios: {
        shadowColor: isDark ? '#000000' : '#334155',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.34 : 0.08,
        shadowRadius: 18,
      },
      android: { elevation: isDark ? 2 : 3 },
    }) as ViewStyle,
    cardShadowStrong: Platform.select({
      web: {
        boxShadow: isDark
          ? `0 18px 42px rgba(0,0,0,0.42), 0 0 0 1px ${schoolColorWithAlpha(primary, 0.14)}, inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.32)`
          : `0 14px 36px rgba(15,23,42,0.09), 0 2px 6px ${schoolColorWithAlpha(primary, 0.08)}, inset 0 1px 0 rgba(255,255,255,1), inset 0 -1px 0 rgba(15,23,42,0.07)`,
      } as ViewStyle,
      ios: {
        shadowColor: isDark ? '#000000' : '#1E293B',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: isDark ? 0.42 : 0.11,
        shadowRadius: 24,
      },
      android: { elevation: isDark ? 3 : 4 },
    }) as ViewStyle,
  };
}

/** Shared static fluid world painted once behind the glass surfaces. */
export function LiquidGlassBackdrop({ palette }: { palette: GlassPalette }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={palette.worldGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {Platform.OS === 'web' ? (
        <LiquidGlassWebFluid isDark={palette.isDark} primaryHex={palette.primary} />
      ) : (
        <>
          <View style={[styles.orbLarge, { top: -110, left: -90, backgroundColor: palette.orbA }]} />
          <View style={[styles.orbMid, { top: '28%', right: -110, backgroundColor: palette.orbB }]} />
          <View style={[styles.orbBottom, { bottom: -90, left: -60, backgroundColor: palette.orbC }]} />
        </>
      )}
    </View>
  );
}

/** Optical bevel-edge liquid glass surface (fake glass — safe inside ScrollView / FlatList). */
export function LiquidGlassCard({
  children,
  palette,
  strong = false,
  subtle = false,
  radius = 22,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  palette: GlassPalette;
  strong?: boolean;
  subtle?: boolean;
  radius?: number;
  style?: ViewStyle | ViewStyle[];
  padded?: boolean;
}) {
  const fill = strong ? palette.cardFillStrong : subtle ? palette.cardFillSubtle : palette.cardFill;
  const borderColor = strong ? palette.cardBorderStrong : palette.cardBorder;

  return (
    <View
      style={[
        {
          borderRadius: radius,
          backgroundColor: fill,
          borderWidth: 1,
          borderColor,
          borderBottomColor: palette.cardBottomBevel,
          overflow: 'hidden',
        },
        strong ? palette.cardShadowStrong : subtle ? undefined : palette.cardShadow,
        padded ? styles.cardPad : undefined,
        style,
      ]}
    >
      <LinearGradient
        colors={strong ? palette.sheenStrong : palette.sheen}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={palette.specularTop}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.specularRim}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

/** Static bottom dock with real blur gated strictly to iOS / web CSS backdrop-filter. */
export function LiquidGlassDock({
  children,
  palette,
  style,
}: {
  children: React.ReactNode;
  palette: GlassPalette;
  style?: ViewStyle | ViewStyle[];
}) {
  const baseStyle: ViewStyle = {
    borderTopWidth: 1,
    borderTopColor: palette.dockBorder,
    overflow: 'hidden',
  };

  if (ALLOW_REAL_BLUR) {
    return (
      <BlurView
        intensity={palette.isDark ? 55 : 70}
        tint={palette.isDark ? 'dark' : 'light'}
        style={[baseStyle, style]}
      >
        <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.dockFill }]} pointerEvents="none" />
        <LinearGradient
          colors={palette.specularTop}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.specularRim}
          pointerEvents="none"
        />
        {children}
      </BlurView>
    );
  }

  return (
    <View
      style={[
        baseStyle,
        { backgroundColor: Platform.OS === 'web' ? palette.dockFill : palette.dockFallback },
        Platform.OS === 'web'
          ? ({ backdropFilter: 'blur(22px) saturate(165%)', WebkitBackdropFilter: 'blur(22px) saturate(165%)' } as ViewStyle)
          : undefined,
        style,
      ]}
    >
      <LinearGradient
        colors={palette.specularTop}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.specularRim}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

export function GlassPressScale({
  children,
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
  hitSlop = 6,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel: string;
  style?: ViewStyle | ViewStyle[];
  hitSlop?: number;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withTiming(0.96, { duration: 85, reduceMotion: ReduceMotion.System });
      }}
      onPressOut={() => {
        scale.value = withTiming(1, { duration: 120, reduceMotion: ReduceMotion.System });
      }}
      style={style}
    >
      <Animated.View style={animated}>{children}</Animated.View>
    </Pressable>
  );
}

export function GlassIconButton({
  label,
  icon,
  onPress,
  disabled = false,
  palette,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  disabled?: boolean;
  palette: GlassPalette;
}) {
  return (
    <GlassPressScale accessibilityLabel={label} onPress={onPress} disabled={disabled}>
      <View
        style={[
          styles.iconBtn,
          {
            backgroundColor: palette.cardFillStrong,
            borderColor: palette.cardBorderStrong,
            borderBottomColor: palette.cardBottomBevel,
            opacity: disabled ? 0.42 : 1,
          },
          Platform.OS === 'web'
            ? ({ boxShadow: palette.isDark ? 'inset 0 1px 0 rgba(255,255,255,0.22)' : 'inset 0 1px 0 rgba(255,255,255,0.96), 0 4px 12px rgba(15,23,42,0.06)' } as ViewStyle)
            : undefined,
        ]}
      >
        <Ionicons name={icon} size={20} color={palette.ink} />
      </View>
    </GlassPressScale>
  );
}

export function GlassPillButton({
  label,
  onPress,
  disabled = false,
  icon,
  palette,
  tone = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  palette: GlassPalette;
  tone?: 'primary' | 'neutral' | 'amber' | 'coral';
}) {
  const colors =
    tone === 'amber'
      ? { bg: palette.amberSoft, border: palette.amberBorder, text: palette.amber }
      : tone === 'coral'
        ? { bg: palette.coralSoft, border: palette.coralBorder, text: palette.coral }
        : tone === 'neutral'
          ? { bg: palette.cardFillSubtle, border: palette.cardBorder, text: palette.body }
          : { bg: palette.primarySoft, border: palette.primaryBorder, text: palette.isDark ? '#E0E7FF' : palette.primary };

  return (
    <GlassPressScale accessibilityLabel={label} onPress={onPress} disabled={disabled}>
      <View
        style={[
          styles.pillBtn,
          {
            backgroundColor: colors.bg,
            borderColor: colors.border,
            opacity: disabled ? 0.42 : 1,
          },
        ]}
      >
        <LinearGradient
          colors={palette.isDark ? ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)'] : ['rgba(255,255,255,0.65)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {icon && <Ionicons name={icon} size={16} color={colors.text} />}
        <Text
          style={{
            color: colors.text,
            fontSize: 13,
            fontWeight: '700',
            letterSpacing: 0.1,
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
      </View>
    </GlassPressScale>
  );
}

export function GlassStatusPill({
  label,
  tone,
  icon,
  palette,
  dot = false,
}: {
  label: string;
  tone: 'emerald' | 'amber' | 'coral' | 'primary' | 'cyan' | 'neutral';
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  palette: GlassPalette;
  dot?: boolean;
}) {
  const toneMap = {
    emerald: { bg: palette.emeraldSoft, border: palette.emeraldBorder, fg: palette.emerald },
    amber: { bg: palette.amberSoft, border: palette.amberBorder, fg: palette.amber },
    coral: { bg: palette.coralSoft, border: palette.coralBorder, fg: palette.coral },
    primary: { bg: palette.primarySoft, border: palette.primaryBorder, fg: palette.isDark ? '#C7D2FE' : palette.primary },
    cyan: { bg: palette.cyanSoft, border: palette.cardBorderStrong, fg: palette.cyan },
    neutral: { bg: palette.cardFillSubtle, border: palette.cardBorder, fg: palette.muted },
  }[tone];

  return (
    <View style={[styles.statusPill, { backgroundColor: toneMap.bg, borderColor: toneMap.border }]}>
      {dot ? (
        <View style={[styles.statusDot, { backgroundColor: toneMap.fg }]} />
      ) : icon ? (
        <Ionicons name={icon} size={13} color={toneMap.fg} />
      ) : null}
      <Text style={[styles.statusPillText, { color: toneMap.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function useGlassShimmer() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1150, easing: Easing.inOut(Easing.ease), reduceMotion: ReduceMotion.System }),
      -1,
      false,
    );
  }, [progress]);
  return progress;
}

export function GlassSkeletonBar({
  shimmer,
  width,
  height,
  radius = 10,
  palette,
}: {
  shimmer: SharedValue<number>;
  width: number | `${number}%`;
  height: number;
  radius?: number;
  palette: GlassPalette;
}) {
  const anim = useAnimatedStyle(() => ({
    opacity: 0.42 + 0.34 * Math.sin(shimmer.value * Math.PI),
  }));
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: palette.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.09)',
        },
        anim,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  orbLarge: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 340,
  },
  orbMid: {
    position: 'absolute',
    width: 290,
    height: 290,
    borderRadius: 290,
  },
  orbBottom: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 300,
  },
  cardPad: {
    padding: 18,
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 1.5,
    borderRadius: 2,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
});
