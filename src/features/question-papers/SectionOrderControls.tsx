import React, { useMemo, useRef } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';
import { Radii, Spacing } from '../../theme/themes';

export default function SectionOrderControls({
  section, disabled, canMoveUp, canMoveDown, onMove, onDrag,
}: {
  section: string;
  disabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  onDrag: (offset: number, state: 'move' | 'release' | 'cancel') => void;
}) {
  const { theme: { colors } } = useTheme();
  const latest = useRef({ disabled, onDrag });
  latest.current = { disabled: disabled || !(canMoveUp || canMoveDown), onDrag };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !latest.current.disabled,
    onPanResponderGrant: () => latest.current.onDrag(0, 'move'),
    onPanResponderMove: (_, gesture) => latest.current.onDrag(gesture.dy, 'move'),
    onPanResponderRelease: (_, gesture) => latest.current.onDrag(gesture.dy, 'release'),
    onPanResponderTerminate: () => latest.current.onDrag(0, 'cancel'),
    onPanResponderTerminationRequest: () => false,
  }), []);

  return (
    <View style={styles.controls}>
      <View
        {...pan.panHandlers}
        accessibilityLabel={`Drag section ${section} to reorder`}
        style={[styles.target, { borderColor: colors.border }, !latest.current.disabled && webDragStyle]}
      >
        <Ionicons name="reorder-three" size={22} color={colors.textSecondary} />
      </View>
      {([-1, 1] as const).map(direction => {
        const unavailable = disabled || !(direction < 0 ? canMoveUp : canMoveDown);
        return (
          <Pressable
            key={direction}
            accessibilityRole="button"
            accessibilityLabel={`Move section ${section} ${direction < 0 ? 'up' : 'down'}`}
            accessibilityState={{ disabled: unavailable }}
            disabled={unavailable}
            onPress={() => onMove(direction)}
            style={({ pressed }) => [styles.target, { borderColor: colors.border, opacity: unavailable ? 0.35 : pressed ? 0.65 : 1 }]}
          >
            <Ionicons name={direction < 0 ? 'arrow-up' : 'arrow-down'} size={16} color={colors.navIconActive} />
          </Pressable>
        );
      })}
    </View>
  );
}

const webDragStyle = Platform.OS === 'web' ? { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle : undefined;
const styles = StyleSheet.create({
  controls: { flexDirection: 'row', gap: Spacing.xxs },
  target: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: Radii.sm },
});
