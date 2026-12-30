import React, { useCallback, useReducer, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTheme } from '../../hooks/useTheme';
import { FeeService, type PreviousCollection } from '../../services/feeService';
import { showConfirm } from '../CustomAlert';

type Warning = {
  title: string;
  message: string;
  today: boolean;
  receiptNo?: string;
};

function findWarning(receipts: PreviousCollection[] | null, amount: number): Warning | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!Array.isArray(receipts)) return {
    title: 'Payment history unavailable',
    message: 'Check the student’s receipts before collecting this amount.',
    today: false,
  };

  // Compare in paise so combined totals such as 0.10 + 0.20 match exactly.
  const paise = Math.round(amount * 100);
  const match = receipts.find(row => Math.round(Number(row.total_amount) * 100) === paise);
  if (!match) return null;
  const value = (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0 });
  const collector = match.collected_by ? ` by ${match.collected_by}.` : '. Collector unknown.';
  return {
    title: match.is_today ? 'Already collected today' : 'Same amount collected before',
    message: `₹${value} was collected on ${match.collection_date} at ${match.collection_time}${collector}`,
    today: match.is_today,
    receiptNo: match.receipt_no,
  };
}

/** Fetch once per open form, then match typed amounts and quick-fill choices locally. */
export function useFeeCollectionWarning(studentId: string | undefined, amount: number) {
  const [history, setHistory] = useState<{ studentId: string; revision: number; receipts: PreviousCollection[] | null }>();
  // A timed-out POST can still have issued a receipt. Reload before a retry.
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);
  useFocusEffect(useCallback(() => {
    setHistory(undefined);
    if (!studentId) return;
    let active = true;
    const load = async () => {
      const receipts = await FeeService.getPreviousCollections(studentId).catch(() => null);
      if (active) setHistory({ studentId, revision, receipts });
    };
    void load();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [studentId, revision]));

  const current = history?.studentId === studentId && history?.revision === revision ? history : undefined;
  return {
    checking: !!studentId && !current,
    warning: current ? findWarning(current.receipts, amount) : null,
    refresh,
  };
}

export function confirmFeeCollection(title: string, message: string, warning: Warning | null) {
  const receipt = warning?.receiptNo ? `\nReceipt ${warning.receiptNo}` : '';
  return showConfirm({
    title: warning?.title ?? title,
    message: warning ? `${warning.message}${receipt}\n\n${message}` : message,
    confirmText: warning?.receiptNo ? 'Record again' : 'Confirm & Record',
    cancelText: 'Cancel',
    type: warning?.today ? 'danger' : warning ? 'warning' : 'confirm',
  });
}

export function FeeCollectionWarning({ warning }: { warning: Warning | null }) {
  const { isDark } = useTheme();
  if (!warning) return null;
  const color = warning.today ? '#FFFFFF' : isDark ? '#FDE68A' : '#854D0E';
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion={warning.today ? 'assertive' : 'polite'}
      style={[styles.banner, warning.today ? styles.today : isDark ? styles.dark : styles.light]}>
      <Ionicons name={warning.today ? 'alert-circle' : 'warning'} color={color} size={19} />
      <View style={styles.copy}>
        <Text style={[styles.title, { color }]}>{warning.title}</Text>
        <Text style={[styles.message, { color }]}>{warning.message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: 8, marginTop: 8, padding: 10, borderRadius: 10, borderWidth: 1 },
  today: { backgroundColor: '#B91C1C', borderColor: '#B91C1C' },
  light: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  dark: { backgroundColor: '#422E10', borderColor: '#B45309' },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '800', lineHeight: 19 },
  message: { fontSize: 13, lineHeight: 18 },
});
