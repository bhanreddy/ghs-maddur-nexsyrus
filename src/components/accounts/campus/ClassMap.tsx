import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Courtyard, { MAP_HEIGHT, MAP_WIDTH, wings } from './Courtyard';
import { type Colors, mapPage, money } from './model';
import type { CampusMotion } from './useCampusMotion';

type Props = {
  dark: boolean;
  colors: Colors;
  group: ReturnType<typeof mapPage>;
  select: (id: string) => void;
  motion: CampusMotion;
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export default function ClassMap({ dark, colors, group, select, motion }: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const fit = Math.min(size.width / MAP_WIDTH, size.height / MAP_HEIGHT);
  const width = MAP_WIDTH * fit,
    height = MAP_HEIGHT * fit;
  const [zoom, setZoom] = useState(1);
  const [camera] = useState(() => ({
    scale: new Animated.Value(1),
    x: new Animated.Value(0),
    y: new Animated.Value(0),
  }));
  const pos = useRef({ x: 0, y: 0 });
  const start = useRef(pos.current);
  const moveCamera = React.useCallback(
    (level: number, x: number, y: number, animate = true) => {
      const dx = Math.max(0, (width * level - size.width) / 2);
      const dy = Math.max(0, (height * level - size.height) / 2);
      pos.current = { x: clamp(x, -dx, dx), y: clamp(y, -dy, dy) };
      const target = { ...pos.current, scale: level };
      for (const key of ['x', 'y', 'scale'] as const) {
        if (animate && motion.duration) {
          Animated.timing(camera[key], {
            toValue: target[key],
            duration: motion.duration,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }).start();
        } else camera[key].setValue(target[key]);
      }
    },
    [height, width, size, motion.duration, camera],
  );
  useEffect(() => {
    const target = wings[group.slot];
    moveCamera(
      zoom,
      target ? (width / 2 - target.x * fit) * zoom : 0,
      target ? (height / 2 - target.y * fit) * zoom : 0,
    );
  }, [zoom, group.slot, moveCamera, fit, width, height]);
  const drag = Gesture.Pan()
    .enabled(zoom > 1)
    .runOnJS(true)
    .minDistance(5)
    .onStart(() => {
      start.current = pos.current;
    })
    .onUpdate((e) =>
      moveCamera(zoom, start.current.x + e.translationX, start.current.y + e.translationY, false),
    );

  const small = width < 620;
  return (
    <View
      style={s.stage}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setSize((v) => (w === v.width && h === v.height ? v : { width: w, height: h }));
      }}
    >
      <GestureDetector gesture={drag} touchAction={zoom > 1 ? 'none' : 'pan-y'}>
        <View style={[StyleSheet.absoluteFill, s.center]} collapsable={false}>
          {fit > 0 && (
            <Animated.View
              style={{
                width,
                height,
                transform: [{ translateX: camera.x }, { translateY: camera.y }, { scale: camera.scale }],
              }}
            >
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Courtyard dark={dark} selected={group.slot} />
              </View>
              {group.page.map(({ item, slot }) => {
                const p = wings[slot],
                  active = group.slot === slot;
                const showAmount = active && width >= 740 && item.amount != null;
                const pinWidth = showAmount ? width * 0.25 : Math.min(width * 0.28, small ? 116 : 176);
                const h = small ? 27 : 35;
                const line = Math.max(3, Math.min(clamp(fit * 44, 10, 42), p.y * fit - h - 2));
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={
                      item.label + (item.amount != null ? ', ' + money(item.amount) + ' due' : '')
                    }
                    accessibilityState={{ selected: active }}
                    onPress={() => select(item.id)}
                    style={[
                      s.hit,
                      {
                        left: p.x * fit - pinWidth / 2,
                        top: p.y * fit - line - h,
                        width: pinWidth,
                        height: h + line + height * 0.16,
                      },
                    ]}
                  >
                    {({ pressed }) => (
                      <Animated.View style={[s.pinWrap, active && motion.lift, pressed && s.down]}>
                        <View
                          style={[
                            s.label,
                            {
                              minHeight: h,
                              backgroundColor: active ? '#161617' : '#fff',
                              borderColor: active ? '#fff' : '#b4afa9',
                              paddingHorizontal: small ? 7 : 13,
                            },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.25}
                            style={{
                              fontSize: small ? 12 : 16,
                              fontWeight: '700',
                              color: active ? '#fff' : '#171717',
                            }}
                          >
                            {item.label}
                            {showAmount ? '  ·  ' + money(item.amount!) : ''}
                          </Text>
                        </View>
                        <View style={{ height: line, width: 2, backgroundColor: '#fff' }} />
                        <View style={s.point} />
                      </Animated.View>
                    )}
                  </Pressable>
                );
              })}
            </Animated.View>
          )}
        </View>
      </GestureDetector>
      <View style={[s.zoom, { backgroundColor: colors.paper, borderColor: colors.border }]}>
        {[1, -1].map((dir) => {
          const next = clamp(Math.round((zoom + dir * 0.4) * 10) / 10, 1, 2.2);
          return (
            <Pressable
              key={dir}
              accessibilityLabel={dir > 0 ? 'Zoom in' : 'Zoom out'}
              accessibilityRole="button"
              disabled={next === zoom}
              onPress={() => {
                motion.move();
                setZoom(next);
              }}
              style={({ pressed }) => [
                s.center,
                {
                  width: small ? 35 : 42,
                  height: small ? 35 : 42,
                  opacity: next === zoom ? 0.3 : pressed ? 0.6 : 1,
                },
              ]}
            >
              <Text style={{ fontSize: 22, fontWeight: '600', color: colors.ink }}>
                {dir === 1 ? '+' : '−'}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  hit: { position: 'absolute', alignItems: 'center' },
  pinWrap: { alignItems: 'center', maxWidth: '100%' },
  down: { opacity: 0.75 },
  label: {
    maxWidth: '100%',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    boxShadow: '0px 2px 5px #28170529',
  },
  point: {
    width: 10,
    height: 10,
    borderRadius: 6,
    borderColor: 'white',
    borderWidth: 2,
    backgroundColor: '#171717',
    marginTop: -4,
  },
  zoom: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    borderRadius: 9,
    borderWidth: 1,
    boxShadow: '0px 2px 5px #28170516',
  },
});
