import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useRoute } from '@react-navigation/native';
import {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { cancelEntrance, playEntrance, prepareEntrance } from '../../../modules/entrance-haptics';
import {
  ENTRANCE_GAINS,
  ENTRANCE_MS,
  ENTRANCE_ONSETS,
  springProgress,
  welcomeBehindLogin,
} from './entranceMotion';

// Keep the shared clock local to this navigator. Nothing is serialized into
// the URL, so reloading a link, account switching and deep links stay silent.
interface Request {
  from: string;
  progress: SharedValue<number>;
  animate: boolean;
}
const Pending = createContext<React.RefObject<Request | null> | null>(null);

export function WelcomeTransitionProvider({ children }: React.PropsWithChildren) {
  const pending = useRef<Request | null>(null);
  return <Pending.Provider value={pending}>{children}</Pending.Provider>;
}

export function useWelcomeZoom(motionEnabled: boolean) {
  const pending = useContext(Pending);
  const { key } = useRoute();
  const router = useRouter();
  const progress = useSharedValue(0);
  const opening = useRef(false);

  useFocusEffect(
    useCallback(() => {
      opening.current = false;
      if (pending?.current?.from === key) pending.current = null;
      // The campus stays mounted under the transparent login route. Zoom out
      // again on back without replaying the entrance buzz.
      progress.value =
        motionEnabled && progress.value > 0 ? withTiming(0, { duration: 356, easing: springProgress }) : 0;
    }, [key, motionEnabled, pending, progress]),
  );

  const openLogin = useCallback(() => {
    if (opening.current) return;
    opening.current = true;
    if (pending) pending.current = { from: key, progress, animate: motionEnabled };
    try {
      router.push('/login');
    } catch (error) {
      opening.current = false;
      if (pending) pending.current = null;
      throw error;
    }
  }, [key, motionEnabled, pending, progress, router]);

  return { openLogin, progress, prepare: motionEnabled ? prepareEntrance : undefined };
}

export function useLoginZoom(reduceMotion: boolean) {
  const pending = useContext(Pending);
  const navigation = useNavigation();
  const { key } = useRoute();
  const [request] = useState(() => {
    const candidate = pending?.current;
    if (!candidate || candidate.from !== welcomeBehindLogin(navigation.getState()?.routes ?? [], key)) return null;
    return candidate;
  });
  const progress = request?.animate && !reduceMotion ? request.progress : null;
  const seated = useSharedValue(1);
  const started = useRef(false);
  const frame = useRef<number | null>(null);

  // Layout is the first point at which both live views are ready. A slow
  // route mount must never consume the vibration while Welcome is still idle.
  const onLayout = useCallback(() => {
    if (!request || started.current || !navigation.isFocused()) return;
    started.current = true;
    if (pending?.current === request) pending.current = null;
    if (!progress) {
      request.progress.value = 1;
      return;
    }
    if (AppState.currentState && AppState.currentState !== 'active') {
      progress.value = 1;
      return;
    }
    const start = () => {
      frame.current = null;
      if (!navigation.isFocused() || (AppState.currentState && AppState.currentState !== 'active')) {
        progress.value = 1;
        return;
      }
      progress.value = withTiming(1, { duration: ENTRANCE_MS, easing: springProgress });
      playEntrance(ENTRANCE_ONSETS, ENTRANCE_GAINS);
    };
    if (Platform.OS === 'android') {
      // Fabric reports layout before Android draws the new screen. Let that
      // first frame finish so its mounting cost cannot swallow the zoom.
      frame.current = requestAnimationFrame(() => {
        frame.current = requestAnimationFrame(start);
      });
    } else {
      start();
    }
  }, [navigation, pending, progress, request]);

  useFocusEffect(
    useCallback(() => {
      if (!progress) return;
      const finish = () => {
        started.current = true;
        if (frame.current !== null) {
          cancelAnimationFrame(frame.current);
          frame.current = null;
        }
        cancelAnimation(progress);
        progress.value = 1;
        cancelEntrance();
      };
      const listener = AppState.addEventListener('change', (state) => {
        if (state !== 'active') finish();
      });
      return () => {
        listener.remove();
        finish();
      };
    }, [progress]),
  );

  const surface = useAnimatedStyle(() => {
    const p = progress?.value ?? 1;
    const fade = Math.max(0, Math.min(1, (p - 0.18) / 0.12));
    return { opacity: fade * fade * (3 - 2 * fade) };
  });
  return { onLayout, surface, progress: progress ?? seated, sharesCampus: !!request };
}
