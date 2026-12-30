import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

// Older installed APKs may receive JS before their native camera dependency.
export const cameraAvailable=()=>Platform.OS==='android' && !!requireOptionalNativeModule('ExpoCamera');

// A static import throws on older builds before the manual fallback can render.
export function cameraModule():typeof import('expo-camera') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-camera');
}
