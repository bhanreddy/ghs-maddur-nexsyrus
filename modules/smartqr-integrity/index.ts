import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
interface Integrity {
  prepare(project: string): Promise<string>;
  evidence(id: string, body: string, enrol: boolean): Promise<Record<string, string>>;
}
export const integrity =
  Platform.OS === 'android' || Platform.OS === 'ios'
    ? requireOptionalNativeModule<Integrity>('SmartQrIntegrity')
    : null;
