import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

interface EntranceHaptics {
  prepare(): Promise<void>;
  play(times: number[], strengths: number[]): Promise<void>;
  cancel(): Promise<void>;
  glide?(duration: number): Promise<void>;
}

// Browsers, Expo Go and pre-module builds must still open Login normally.
const native = Platform.OS === 'android' || Platform.OS === 'ios'
  ? requireOptionalNativeModule<EntranceHaptics>('EntranceHaptics')
  : null;

export function prepareEntrance() {
  void native?.prepare().catch(() => {});
}

export function playEntrance(times: number[], strengths: number[]) {
  void native?.play(times, strengths).catch(() => {});
}

export function cancelEntrance() {
  void native?.cancel().catch(() => {});
}

// An older binary may have just the transient player, or no module at all.
export function playCampusGlide(duration: number): Promise<void> | undefined {
  if (native?.glide) return native.glide(duration);
  return native?.play([0, 35, 75, 120, duration - 30], [0.09, 0.16, 0.2, 0.12, 0.08]);
}
