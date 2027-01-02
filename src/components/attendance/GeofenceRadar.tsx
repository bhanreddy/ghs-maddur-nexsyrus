import React, { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { AttendanceLocationState } from '../../services/attendanceLocation';
import type { GlassPalette } from './LiquidGlassPrimitives';

interface GeofenceRadarProps {
  palette: GlassPalette;
  size?: number;
  state?: AttendanceLocationState;
  distance?: number | null;
  accuracy?: number | null;
  radius?: number | null;
  /** Admin configuration preview mode draws radius vs max accuracy buffer. */
  mode?: 'live' | 'preview';
  maxAccuracy?: number | null;
}

export default function GeofenceRadar({
  palette,
  size = 104,
  state = 'idle',
  distance = null,
  accuracy = null,
  radius = null,
  mode = 'live',
  maxAccuracy = null,
}: GeofenceRadarProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = size / 2;
  const outerR = c - 4;
  const campusR = outerR * 0.68;
  const innerR = outerR * 0.34;

  const isInside = state === 'inside';
  const isOutside = state === 'outside';
  const isWarn = state === 'boundary_uncertain' || state === 'poor_accuracy' || state === 'services_disabled';
  const isAcquiring = state === 'acquiring';

  const toneColor =
    mode === 'preview'
      ? maxAccuracy != null && radius != null && radius > 0 && maxAccuracy >= radius
        ? palette.coral
        : palette.primary
      : isInside
        ? palette.emerald
        : isOutside
          ? palette.coral
          : isWarn
            ? palette.amber
            : palette.primary;

  // Pulse ring runs strictly on UI thread and only while GPS is actively acquiring.
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (isAcquiring && mode === 'live') {
      pulse.value = withRepeat(
        withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }),
        -1,
        false,
      );
    } else {
      pulse.value = 0;
    }
  }, [isAcquiring, mode, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: isAcquiring && mode === 'live' ? (1 - pulse.value) * 0.55 : 0,
    transform: [{ scale: 0.35 + pulse.value * 0.65 }],
  }));

  const safeRadius = radius != null && Number.isFinite(radius) && radius > 0 ? radius : null;
  const safeDistance = distance != null && Number.isFinite(distance) && distance >= 0 ? distance : null;
  const safeAccuracy = accuracy != null && Number.isFinite(accuracy) && accuracy > 0 ? accuracy : null;

  // User position rendered cleanly on a steady 32-degree bearing so distance reads at a glance.
  const showUser = mode === 'live' && safeDistance != null && safeRadius != null;
  const ratio = showUser ? Math.min(safeDistance / safeRadius, 1.32) : 0;
  const bearing = -0.58;
  const userX = c + Math.cos(bearing) * (ratio * campusR);
  const userY = c + Math.sin(bearing) * (ratio * campusR);
  const uncertaintyR =
    showUser && safeAccuracy != null ? Math.max(7, Math.min(outerR * 0.44, (safeAccuracy / safeRadius) * campusR)) : 9;

  // Admin preview: safe inner zone = radius - maxAccuracy.
  const previewMaxAcc = maxAccuracy != null && Number.isFinite(maxAccuracy) && maxAccuracy >= 0 ? maxAccuracy : 0;
  const safeInnerFraction =
    mode === 'preview' && safeRadius != null ? Math.max(0.08, Math.min(1, (safeRadius - previewMaxAcc) / safeRadius)) : 0.5;
  const safeZoneR = campusR * safeInnerFraction;
  const ringStrokeMuted = palette.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)';
  const crosshairStroke = palette.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';

  return (
    <View
      accessible={false}
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: palette.cardBorderStrong,
          backgroundColor: palette.isDark ? 'rgba(15,23,42,0.44)' : 'rgba(255,255,255,0.52)',
        },
      ]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <RadialGradient id={`rg_${uid}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={toneColor} stopOpacity={palette.isDark ? 0.34 : 0.22} />
            <Stop offset="70%" stopColor={toneColor} stopOpacity={palette.isDark ? 0.12 : 0.08} />
            <Stop offset="100%" stopColor={toneColor} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {/* Crosshair ticks */}
        <Line x1={c} y1={8} x2={c} y2={size - 8} stroke={crosshairStroke} strokeWidth={1} />
        <Line x1={8} y1={c} x2={size - 8} y2={c} stroke={crosshairStroke} strokeWidth={1} />

        {/* Ambient glow fill */}
        <Circle cx={c} cy={c} r={campusR} fill={`url(#rg_${uid})`} />

        {/* Range rings */}
        <Circle cx={c} cy={c} r={outerR} fill="none" stroke={ringStrokeMuted} strokeWidth={1} />
        <Circle
          cx={c}
          cy={c}
          r={campusR}
          fill="none"
          stroke={toneColor}
          strokeWidth={1.75}
          strokeDasharray={isOutside || isWarn ? '4 4' : undefined}
          opacity={0.92}
        />

        {mode === 'preview' ? (
          <>
            <Circle
              cx={c}
              cy={c}
              r={safeZoneR}
              fill={palette.emerald}
              fillOpacity={palette.isDark ? 0.16 : 0.12}
              stroke={palette.emerald}
              strokeWidth={1.25}
              strokeDasharray="3 3"
            />
          </>
        ) : (
          <Circle cx={c} cy={c} r={innerR} fill="none" stroke={ringStrokeMuted} strokeWidth={1} />
        )}

        {/* Campus center pin */}
        <Circle cx={c} cy={c} r={7.5} fill={toneColor} fillOpacity={0.2} />
        <Circle cx={c} cy={c} r={4} fill={palette.isDark ? '#F8FAFC' : '#FFFFFF'} stroke={toneColor} strokeWidth={2} />

        {/* User reading + accuracy uncertainty halo */}
        {showUser && (
          <>
            <Circle
              cx={userX}
              cy={userY}
              r={uncertaintyR}
              fill={toneColor}
              fillOpacity={0.18}
              stroke={toneColor}
              strokeOpacity={0.45}
              strokeWidth={1}
            />
            <Circle
              cx={userX}
              cy={userY}
              r={4.2}
              fill={toneColor}
              stroke={palette.isDark ? '#0F172A' : '#FFFFFF'}
              strokeWidth={1.6}
            />
          </>
        )}
      </Svg>

      {mode === 'live' && isAcquiring && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            {
              width: campusR * 2,
              height: campusR * 2,
              borderRadius: campusR,
              borderColor: toneColor,
            },
            pulseStyle,
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  pulseRing: {
    position: 'absolute',
    borderWidth: 2,
  },
});
