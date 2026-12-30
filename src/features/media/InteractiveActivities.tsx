import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, PanResponder } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { buildModel, describeModel, projectModel, type Model } from './mathModel';

const s = StyleSheet.create({
  wrap: { gap: 12 },
  panel: { borderRadius: 20, padding: 8, backgroundColor: '#F0F6FD', gap: 4 },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  control: {
    borderRadius: 15,
    minHeight: 46,
    backgroundColor: '#E2EDF9',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  label: { fontWeight: '700', fontSize: 16, color: '#153858', textAlign: 'center' },
  heading: { fontWeight: '700', fontSize: 21, color: '#163858', lineHeight: 29, textAlign: 'center' },
  note: { fontWeight: '600', fontSize: 14, color: '#46627A', textAlign: 'center' },
});
function Control({
  label,
  press,
  disabled = false,
  primary = false,
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={({ pressed }) => [
        s.control,
        primary && { backgroundColor: '#105C59' },
        { opacity: disabled ? 0.48 : pressed ? 0.7 : 1 },
      ]}
      onPress={press}
    >
      <Text style={[s.label, primary && { color: 'white' }]}>{label}</Text>
    </Pressable>
  );
}
const initial = { yaw: -0.53, pitch: 0.57 };
export function ModelExplorer({ model, onStage }: { model: Model; onStage: (complete: boolean) => void }) {
  const [stage, setStage] = useState(0),
    [angle, setAngle] = useState(initial);
  const anchor = useRef(initial),
    current = useRef(initial);
  current.current = angle;
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 7,
        onPanResponderGrant: () => {
          anchor.current = current.current;
        },
        onPanResponderMove: (_, g) =>
          setAngle({
            yaw: anchor.current.yaw - g.dx / 75,
            pitch: Math.max(-1.45, Math.min(1.45, anchor.current.pitch + g.dy / 85)),
          }),
      }),
    [],
  );
  const pieces = useMemo(() => buildModel(model, stage), [model, stage]);
  const faces = useMemo(() => projectModel(pieces, angle.yaw, angle.pitch), [pieces, angle]);
  const caption = describeModel(model, stage);
  function step(n: number) {
    setStage(n);
    onStage(n === 2);
    if (model.mode === 'solid')
      setAngle({ yaw: initial.yaw + n * 0.86, pitch: n === 1 ? -0.68 : initial.pitch });
  }
  return (
    <View style={s.wrap}>
      <View style={s.panel}>
        <Text style={s.note}>3D · Step {stage + 1} of 3</Text>
        <View {...drag.panHandlers} accessible accessibilityRole="image" accessibilityLabel={caption}>
          <Svg width="100%" height={212} viewBox="0 0 320 224">
            {faces.map((f, i) => (
              <Polygon key={i} {...f} strokeWidth={f.fill === f.stroke ? 0.55 : 1.2} strokeLinejoin="round" />
            ))}
          </Svg>
        </View>
        <Text style={s.note}>Drag to turn the model</Text>
      </View>
      <View style={s.line}>
        <Control label="Turn left" press={() => setAngle({ ...angle, yaw: angle.yaw - 0.55 })} />
        <Control label="Reset" press={() => setAngle(initial)} />
        <Control label="Turn right" press={() => setAngle({ ...angle, yaw: angle.yaw + 0.55 })} />
      </View>
      <Text style={s.heading} accessibilityLiveRegion="polite">
        {caption}
      </Text>
      <View style={s.line}>
        <Control label="Previous" disabled={stage === 0} press={() => step(stage - 1)} />
        {stage === 2 ? (
          <Control label="Try again" press={() => step(0)} />
        ) : (
          <Control primary label={stage === 0 ? 'Next step' : 'Show result'} press={() => step(stage + 1)} />
        )}
      </View>
    </View>
  );
}
export function BuildAnswer({
  options,
  prompts,
  submit,
  busy,
}: {
  options: string[];
  prompts?: string[];
  submit: (answer: number[]) => void;
  busy: boolean;
}) {
  const [order, setOrder] = useState<number[]>([]);
  const full = order.length === options.length;
  return (
    <View style={s.wrap}>
      <View style={s.panel}>
        {prompts ? (
          prompts.map((prompt, i) => (
            <Text
              key={i}
              style={[s.label, { paddingVertical: 6, color: i === order.length ? '#006354' : '#274868' }]}
            >
              {prompt} → {options[order[i]] || '…'}
            </Text>
          ))
        ) : (
          <Text style={[s.heading, { padding: 9 }]}>
            {order.length ? order.map((i) => options[i]).join('  →  ') : 'Tap the first step'}
          </Text>
        )}
      </View>
      {prompts && !full && (
        <Text accessibilityLiveRegion="polite" style={s.heading}>
          What goes with {prompts[order.length]}?
        </Text>
      )}
      <View style={s.line}>
        {options.map((label, i) => (
          <Control
            key={i}
            label={label}
            press={() => setOrder((old) => (old.includes(i) ? old : [...old, i]))}
            disabled={busy || order.includes(i)}
          />
        ))}
      </View>
      <View style={s.line}>
        <Control label="Undo" disabled={busy || !order.length} press={() => setOrder(order.slice(0, -1))} />
        <Control label="Start over" disabled={busy || !order.length} press={() => setOrder([])} />
        <Control label="Check answer" primary disabled={busy || !full} press={() => submit(order)} />
      </View>
    </View>
  );
}
