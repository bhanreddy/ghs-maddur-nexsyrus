import { useCallback, useRef } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { cancelEntrance, playCampusGlide } from '../../../../modules/entrance-haptics';
import * as Haptics from '../../../utils/haptics';

const duration = 240;
const mobile = Platform.OS === 'ios' || Platform.OS === 'android';

export function useCampusMotion() {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const playing = useRef(false);
  useFocusEffect(
    useCallback(
      () => () => {
        progress.stopAnimation();
        progress.setValue(1);
        if (playing.current) cancelEntrance();
        playing.current = false;
      },
      [progress],
    ),
  );

  const move = useCallback(() => {
    if (reduced) return;
    progress.stopAnimation();
    progress.setValue(0);
    if (mobile) {
      const fallback = () => Haptics.selectionAsync().catch(() => {});
      const pattern = playCampusGlide(duration);
      playing.current = !!pattern;
      if (pattern) void pattern.catch(fallback);
      else void fallback();
    }
    Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: mobile,
    }).start(({ finished }) => {
      if (finished) playing.current = false;
    });
  }, [progress, reduced]);

  return {
    move,
    duration: reduced ? 0 : duration,
    reveal: {
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
    },
    lift: {
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -5, 0] }) }],
    },
  };
}
export type CampusMotion = ReturnType<typeof useCampusMotion>;
