import React, { useEffect } from 'react';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = ErrorBoundaryProps & {
  title?: string;
  message?: string;
  logLabel?: string;
  onBack?: () => void;
};

/** Expo Router passes an error as a prop; it does not render children here. */
export default function RouteErrorBoundary({
  error,
  retry,
  title = 'Unable to open the app',
  message = 'Please try again. Your saved login is still on this device.',
  logLabel = 'APP_STARTUP_ERROR',
  onBack,
}: Props) {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
    console.error(`[${logLabel}]`, error);
  }, [error, logLabel]);

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      <Pressable accessibilityRole="button" onPress={() => { void retry().catch(() => {}); }} style={styles.button}>
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
      {onBack ? (
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>Go back</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF', padding: 28, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', textAlign: 'center' },
  message: { fontSize: 16, color: '#4B5563', textAlign: 'center', marginTop: 12, marginBottom: 24 },
  button: { backgroundColor: '#3535A8', borderRadius: 12, paddingHorizontal: 28, paddingVertical: 16 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  backButton: { marginTop: 8, paddingHorizontal: 28, paddingVertical: 12 },
  backButtonText: { color: '#3535A8', fontSize: 16, fontWeight: '600' },
});
