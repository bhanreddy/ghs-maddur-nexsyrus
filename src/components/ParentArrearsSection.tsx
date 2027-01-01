import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../hooks/useTheme';
import type { ArrearsDue } from '../types/models';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const paymentDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});

export default function ParentArrearsSection({ dues }: { dues?: readonly ArrearsDue[] }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const colors = theme.colors;
  if (!dues?.length) return null;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary }]}>
        {t('previousYearFees', 'Previous-year fees')}
      </Text>
      {dues.map((due) => (
        <View key={due.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.heading, { color: colors.textPrimary }]}>{due.due_academic_year}</Text>
          <View style={styles.amounts}>
            {[
              { label: t('totalFee', 'Total Fee'), amount: due.original_amount, color: colors.textPrimary },
              { label: t('paid', 'Paid'), amount: due.paid_amount, color: colors.success },
              { label: t('balance', 'Balance'), amount: due.balance, color: colors.textPrimary },
            ].map(({ label, amount, color }) => (
              <View key={label}>
                <Text style={{ color: colors.textSecondary }}>{label}</Text>
                <Text style={[styles.amount, { color }]}>{currency.format(amount)}</Text>
              </View>
            ))}
          </View>
          {!!due.payments?.length && (
            <View>
              <Text accessibilityRole="header" style={[styles.amount, { color: colors.textPrimary }]}>
                {t('paymentHistory', 'Payment history')}
              </Text>
              {due.payments.map((payment) => (
                <View key={payment.id} style={[styles.payment, { borderColor: colors.border }]}>
                  <Text style={[styles.paymentDate, { color: colors.textSecondary }]}>
                    {paymentDate.format(new Date(payment.paid_at))} · {payment.payment_method.replace(/_/g, ' ').toUpperCase()}
                  </Text>
                  <Text style={[styles.amount, { color: colors.textPrimary }]}>{currency.format(payment.amount)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, marginVertical: 16 },
  heading: { fontSize: 17, fontWeight: '700' },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  amounts: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  amount: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  payment: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4 },
  paymentDate: { flex: 1 },
});
