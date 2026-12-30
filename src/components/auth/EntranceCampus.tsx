import React, { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Path, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { campusArt, gateArt } from './campusArt';
import type { CampusPalette } from './entrancePalette';

type Clock = SharedValue<number>;
interface SceneProps {
  progress: Clock;
  intro: Clock;
  unit: number;
  trim: number;
  sceneScale: number;
  dark: boolean;
  colors: CampusPalette;
}
export function smooth(t: number, start: number, end: number) {
  'worklet';
  const a = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return a * a * (3 - 2 * a);
}
function out(t: number, start: number, end: number) {
  'worklet';
  return 1 - (1 - Math.min(1, Math.max(0, (t - start) / (end - start)))) ** 3;
}

// Use fixed layers so the drawing stays still while the camera moves.
// Native SVG retains its display list for the duration of the zoom.
const Courtyard = memo(function Courtyard({ dark, unit, colors }: Pick<SceneProps, 'dark' | 'unit' | 'colors'>) {
  const xml = useMemo(() => campusArt(dark, colors), [dark, colors]);
  // Cache just the static drawing. The animated doorway light must stay
  // outside this layer or it invalidates the courtyard on every frame.
  return (
    <View renderToHardwareTextureAndroid>
      <SvgXml xml={xml} width={400 * unit} height={500 * unit} />
    </View>
  );
});

function Gate({
  right,
  colors,
  progress,
  intro,
  unit,
}: Pick<SceneProps, 'progress' | 'intro' | 'unit' | 'colors'> & { right: boolean }) {
  const xml = useMemo(() => gateArt(right ? 'R' : 'L', colors), [right, colors]);
  const style = useAnimatedStyle(() => {
    const angle = 56.5 * smooth(intro.value, 30, 1210) + 21 * smooth(progress.value, 0, 0.39);
    return { transform: [{ perspective: 520 * unit }, { rotateY: (angle + 'deg') as `${number}deg` }] };
  });
  return (
    <View
      style={{ position: 'absolute', left: (right ? 201 : -19) * unit, transform: [{ scaleX: right ? -1 : 1 }] }}
    >
      <Animated.View style={[{ transformOrigin: [0, 75 * unit, 0] }, style]}>
        <SvgXml xml={xml} width={218 * unit} height={224 * unit} />
      </Animated.View>
    </View>
  );
}

// Sample the four Bézier curves once by distance, so the plane banks at
// a steady speed even where the loop doubles back on itself.
const curves = [
  [-10, 162, 51, 189, 153, 129, 144, 102],
  [144, 102, 133, 71, 97, 124, 162, 123],
  [162, 123, 203, 123, 219, 90, 255, 90],
  [255, 90, 311, 90, 333, 172, 437, 72],
];
function flightTrack() {
  const x: number[] = [],
    y: number[] = [],
    heading: number[] = [],
    distance: number[] = [];
  let length = 0;
  for (const curve of curves) {
    for (let i = x.length ? 1 : 0; i <= 32; i++) {
      const t = i / 32,
        k = 1 - t;
      const at = (a: number) =>
        k * k * k * curve[a] +
        3 * k * k * t * curve[a + 2] +
        3 * k * t * t * curve[a + 4] +
        t * t * t * curve[a + 6];
      const X = at(0),
        Y = at(1);
      const dx = X - (x[x.length - 1] ?? X),
        dy = Y - (y[y.length - 1] ?? Y);
      length += Math.hypot(dx, dy);
      let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const last = heading[heading.length - 1] ?? 0;
      while (angle - last > 180) angle -= 360;
      while (angle - last < -180) angle += 360;
      x.push(X);
      y.push(Y);
      heading.push(angle);
      distance.push(length);
    }
  }
  return { x, y, heading, distance: distance.map((v) => v / length) };
}
const track = flightTrack();

function PaperPlane({ progress, intro, unit, trim, colors }: SceneProps) {
  const body = useAnimatedStyle(() => {
    const p = progress.value,
      t = intro.value;
    const d =
      0.575 * (1 - (1 - Math.min(1, Math.max(0, (t - 88) / 1377))) ** 1.8) +
      0.425 * Math.min(1, p * 2.055) ** 1.45;
    const x = interpolate(d, track.distance, track.x);
    const y = interpolate(d, track.distance, track.y);
    const a = interpolate(d, track.distance, track.heading);
    return {
      transform: [
        { translateX: (x - 22) * unit },
        { translateY: (y - 15) * unit },
        { scale: 0.78 + 0.21 * out(t, 380, 1450) + 0.62 * smooth(p, 0, 0.57) },
        { rotate: (a + 'deg') as `${number}deg` },
      ],
    };
  });
  const layer = useAnimatedStyle(() => ({
    opacity: 1 - smooth(progress.value, 0.17, 0.45),
    transform: [{ translateY: -67 * unit * smooth(progress.value, 0.067, 0.5) }],
  }));
  const trail = useAnimatedStyle(() => ({ opacity: 0.91 * smooth(intro.value, 670, 1450) }));
  return (
    <Animated.View style={[{ position: 'absolute', top: -56 * trim * unit }, layer]}>
      <Animated.View style={trail}>
        <Svg viewBox="0 0 400 200" width={400 * unit} height={200 * unit}>
          <Path
            d="M45 156C91 151 150 120 144 102C133 71 97 124 162 123C183 123 194 114 204 104"
            fill="none"
            stroke="#fff"
            strokeWidth="1.7"
            strokeDasharray="3.2 6.3"
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, body]}>
        <Svg viewBox="0 0 52 36" width={46 * unit} height={32 * unit}>
          <Path d="M2 3 51 14 18 32 12 18Z" fill="#fff0cc" />
          <Path d="M12 18 2 3 51 14Z" fill="#fffdf2" />
          <Path d="M12 18 51 14 18 32Z" fill={colors.foldShadow} />
          <Path d="M18 32 22 22 51 14Z" fill={colors.foldEdge} />
          <Path d="M18 21 51 14 32 34Z" fill="#fff" />
          <Path d="M12 18 51 14 18 21 18 32Z" fill={colors.fold} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}
const blossoms = [
  [130, 163, 7, 29],
  [345, 221, 9, 76],
  [273, 130, 6, -33],
  [74, 202, 7, -10],
  [324, 316, 5, 62],
  [52, 311, 10, 25],
  [304, 399, 8, -41],
  [112, 365, 5, 11],
  [388, 186, 5, 56],
  [172, 237, 4, 4],
  [214, 71, 4, 42],
  [80, 123, 5, 9],
  [254, 444, 5, 69],
  [110, 257, 5, -11],
  [21, 239, 8, 33],
  [349, 117, 5, 66],
  [166, 323, 4, 3],
  [228, 179, 4, -57],
  [374, 363, 9, 6],
  [9, 418, 6, -41],
];
function Petal({ i, colors, progress, intro, unit }: SceneProps & { i: number }) {
  const [x, y, w, r] = blossoms[i];
  const gold = i % 3 === 1 || w < 5;
  const pose = useAnimatedStyle(() => {
    const b = 1 - out(intro.value, 0, 1650),
      z = smooth(progress.value, (i % 4) * 0.025, 0.48 + 0.043 * (i % 6));
    const dx = ((x - 200) * 1.8 * z * w) / 7 + ((22 * w) / 7) * Math.sin((i + 3) * z);
    const dy = ((y - 270) * z * 1.45 * w) / 7 - 96 * z + Math.sin(i * 23) * 26 * z;
    return {
      opacity: (1 - smooth(progress.value, 0.33, 0.64)) * (w >= 6 ? 0.87 : 0.73),
      transform: [
        { translateX: (dx - 32 * b + 14 * b * Math.sin(i + intro.value / 150)) * unit },
        { translateY: (dy - (132 * b * w) / 7) * unit },
        { scale: 1 + 0.95 * z },
        { rotate: (r + 270 * b + z * (r + 25) * 4 + 'deg') as `${number}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * unit,
          top: y * unit,
          width: w * unit,
          height: w * 0.64 * unit,
          backgroundColor: gold ? colors.trim : colors.petal,
          borderRadius: unit,
          borderTopLeftRadius: w * unit,
          borderBottomRightRadius: w * unit,
        },
        pose,
      ]}
    />
  );
}
export const EntranceCampus = memo(function EntranceCampus(props: SceneProps) {
  const { progress, intro, unit, trim, sceneScale, dark, colors } = props;
  const dolly = useAnimatedStyle(() => {
    const p = progress.value,
      drift = 1 - out(intro.value, 0, 1410);
    const anticipation = smooth(p, 0, 0.1875) - smooth(p, 0.1875, 0.558);
    return {
      transform: [
        { translateY: (-140 * p + 14 * anticipation - 6 * drift) * unit },
        { scale: 1 + 0.046 * drift + 0.84 * p },
      ],
    };
  });
  const gates = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: 1 - smooth(p, 0.339, 0.482),
      transform: [{ translateY: 8 * unit * smooth(p, 0, 0.39) }, { scale: 1 + 0.46 * smooth(p, 0, 0.47) }],
    };
  });
  const glow = useAnimatedStyle(() => {
    const p = progress.value,
      t = intro.value;
    return {
      opacity:
        0.68 * (smooth(p, 0.05, 0.366) - smooth(p, 0.366, 0.78)) +
        0.25 * (smooth(t, 0, 430) - smooth(t, 430, 1050)),
      transform: [{ scale: 0.76 + smooth(p, 0, 0.58) * 1.12 }],
    };
  });
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        top: 0,
        width: 400 * unit,
        height: 640 * unit,
        overflow: 'hidden',
        transformOrigin: 'top center',
        transform: [{ scale: sceneScale }],
      }}
    >
      <Animated.View
        style={[
          {
            width: 400 * unit,
            height: 500 * unit,
            top: -45 * trim * unit,
            transformOrigin: [200 * unit, 365 * unit, 0],
          },
          dolly,
        ]}
      >
        <Courtyard unit={unit} dark={dark} colors={colors} />
        <Animated.View style={[{ position: 'absolute', top: 235 * unit, left: 83 * unit }, glow]}>
          <Svg viewBox="0 0 234 260" width={234 * unit} height={260 * unit}>
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor="#fffde0" />
                <Stop offset="0.65" stopColor="#ffdc79" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#glow)" />
          </Svg>
        </Animated.View>
      </Animated.View>
      <PaperPlane {...props} />
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: (280 - 72 * trim) * unit,
            width: 400 * unit,
            height: 224 * unit,
            transformOrigin: [200 * unit, 75 * unit, 0],
          },
          gates,
        ]}
      >
        <Gate {...props} right={false} />
        <Gate {...props} right />
      </Animated.View>
      {blossoms.map((_, i) => (
        <Petal key={i} i={i} {...props} />
      ))}
      <LinearGradient colors={colors.scrim} style={[StyleSheet.absoluteFill, { height: 64 * unit }]} />
    </View>
  );
});
