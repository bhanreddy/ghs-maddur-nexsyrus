import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import AppTextInput from '../AppTextInput';
import AdminHeader from '../AdminHeader';
import { useAccountsWebChrome } from '../../contexts/AccountsWebChromeContext';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { FeeCollectionAccess, FeeCollectionAccessService } from '../../services/feeCollectionAccessService';

/** Only collection screens mount this gate; the rest of Accounts stays usable. */
export default function FeeCollectionAccessGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.userId;
  const { theme } = useTheme();
  const { shellActive } = useAccountsWebChrome();
  const router = useRouter();
  const [result, setResult] = useState<{ userId: string; access: FeeCollectionAccess } | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [retry, setRetry] = useState(0);
  const requestSequence = useRef(0);
  const focusSequence = useRef(0);
  // Never reuse a previous account's decision during an account switch.
  const access = result?.userId === userId ? result?.access : undefined;

  useFocusEffect(useCallback(() => {
    let active = true;
    ++focusSequence.current;
    setSending(false);
    setSent(false);
    setNote('');
    const check = async () => {
      const sequence = ++requestSequence.current;
      if (!userId) return;
      setChecking(true);
      try {
        const next = await FeeCollectionAccessService.check();
        if (active && sequence === requestSequence.current) {
          setResult({ userId, access: next });
          setError('');
        }
      } catch {
        if (active && sequence === requestSequence.current) {
          setResult(null);
          setError('Unable to check fee collection access. Please try again.');
        }
      } finally {
        if (active && sequence === requestSequence.current) setChecking(false);
      }
    };
    void check();
    const timer = setInterval(() => { void check(); }, 60_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      ++requestSequence.current;
      ++focusSequence.current;
      clearInterval(timer);
      subscription.remove();
    };
  }, [userId, retry]));

  if (access?.allowed) return <>{children}</>;

  const requestAccess = async () => {
    if (sending || !note.trim()) return;
    const sequence = focusSequence.current;
    setSending(true);
    setError('');
    try {
      await FeeCollectionAccessService.request(note.trim());
      if (sequence === focusSequence.current) setSent(true);
    } catch {
      if (sequence === focusSequence.current) setError('Unable to send your request. Please try again.');
    } finally {
      if (sequence === focusSequence.current) setSending(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      {!shellActive && <AdminHeader title="Collect Fee" showBackButton />}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          {!access && !error ? <>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={{ color: theme.colors.text }}>Checking fee collection access…</Text>
          </> : <>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>
              {access?.code === 'FEE_COLLECTION_OUT_OF_HOURS' ? 'Collect Fee is closed' : 'Fee collection unavailable'}
            </Text>
            {!!access?.message && <Text style={[styles.message, { color: theme.colors.text }]}>{access.message}</Text>}
            <Text style={[styles.message, { color: theme.colors.text }]}>You can continue using the other Accounts screens.</Text>
            {access?.code === 'FEE_COLLECTION_OUT_OF_HOURS' && (sent ? (
              <Text accessibilityRole="alert" style={{ color: theme.colors.text }}>Request sent. Your administrator can approve after-hours fee collection. Tap Check again after approval.</Text>
            ) : <>
              <AppTextInput
                accessibilityLabel="Reason for after-hours fee collection"
                placeholder="Why do you need to collect fees after hours?"
                placeholderTextColor={theme.colors.textSecondary}
                value={note}
                onChangeText={setNote}
                maxLength={1000}
                multiline
                style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.textSecondary }]}
              />
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: sending || !note.trim() }}
                disabled={sending || !note.trim()} onPress={requestAccess}
                style={[styles.button, { backgroundColor: theme.colors.primary, opacity: sending || !note.trim() ? 0.5 : 1 }]}>
                <Text style={styles.buttonText}>{sending ? 'Sending…' : 'Request collection access'}</Text>
              </TouchableOpacity>
            </>)}
            {!!error && <Text accessibilityRole="alert" style={{ color: theme.colors.text }}>{error}</Text>}
            <TouchableOpacity accessibilityRole="button" disabled={checking} onPress={() => setRetry(value => value + 1)} style={styles.secondary}>
              <Text style={{ color: theme.colors.primary }}>{checking ? 'Checking…' : 'Check again'}</Text>
            </TouchableOpacity>
          </>}
          <TouchableOpacity accessibilityRole="button" onPress={() => router.replace('/accounts/dashboard')} style={styles.secondary}>
            <Text style={{ color: theme.colors.primary }}>Back to Accounts</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 480, gap: 18 },
  title: { fontSize: 24, fontWeight: '700' },
  message: { fontSize: 16, lineHeight: 24 },
  input: { borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 88, textAlignVertical: 'top' },
  button: { padding: 16, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
  secondary: { padding: 12, alignItems: 'center' },
});
