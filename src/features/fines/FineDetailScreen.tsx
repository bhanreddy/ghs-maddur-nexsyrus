import React, { useCallback, useEffect, useState } from 'react';
import AppTextInput from '@/src/components/AppTextInput';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import AdminHeader from '../../components/AdminHeader';
import { useAccountsWebChrome } from '../../contexts/AccountsWebChromeContext';
import LogoLoader from '../../components/LogoLoader';
import { FineService, type FineDetailResponse } from '../../services/fineService';
import { alertCompat } from '../../utils/crossPlatformAlert';
import { usePermissions } from '../../hooks/usePermissions';
import { useTheme } from '../../hooks/useTheme';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import { accountsPalette } from '../../styles/clayTokens';
import { styles as ds } from '@/src/theme/styles';
import { FINE_STATUS_LABELS, WAIVER_REASONS } from '../../types/fines';
import { generateUUID } from '../../../app/accounts/fees/collect';
import {
  FINE_CARD_SWEEP_CYCLE,
  FineControlSweepVariant,
  FinesHoverStyles,
  fineSubData,
  fineSweep,
} from './FinesHoverStyles';
import {
  formatFineCurrency,
  formatFineSource,
  sanitizeFineReason,
} from './finePresentation';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;

export default function FineDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDark } = useTheme();
  const { shellActive, openMobileNav } = useAccountsWebChrome();
  const { hasAnyPermission } = usePermissions();
  const [fine, setFine] = useState<FineDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<null | 'waive' | 'pay' | 'cancel' | 'approve' | 'reject'>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<string>(WAIVER_REASONS[0]);
  const [busy, setBusy] = useState(false);

  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;

  const load = useCallback(async () => {
    if (!id) return;
    const data = await FineService.getFineById(String(id));
    setFine(data);
    setAmount(String(data.outstanding_amount || ''));
  }, [id]);

  useEffect(() => {
    load()
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [load]);

  const canApprove = hasAnyPermission(['fine.approve', 'approvals.manage']);
  const canWaive = hasAnyPermission(['fine.waive', 'fees.manage']);
  const canCollect = hasAnyPermission(['fine.collect', 'fees.collect']);
  const canCancel = hasAnyPermission(['fine.cancel', 'fine.create', 'fees.manage']);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      setModal(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading || !fine) {
    return (
      <View style={[st.root, { backgroundColor: canvas }]}>
        <FinesHoverStyles />
        {!shellActive && <AdminHeader title="Fine details" showBackButton />}
        <View style={st.center}>
          <LogoLoader size={48} color={accent} />
        </View>
      </View>
    );
  }

  const calc = fine.calculation_details;
  const cleanReason = sanitizeFineReason(fine.reason, calc) || '—';
  const sourceValue = `${formatFineSource(fine.source_type)}${fine.source_id ? ` · ${fine.source_id}` : ''}`;
  const detailRows = [
    { label: 'Category', value: fine.category_name || '—' },
    { label: 'Policy', value: fine.policy_name || '—' },
    { label: 'Original', value: formatFineCurrency(fine.original_amount) },
    { label: 'Adjustment', value: formatFineCurrency(fine.adjustment_amount || 0) },
    { label: 'Waived', value: formatFineCurrency(fine.waived_amount) },
    { label: 'Paid', value: formatFineCurrency(fine.paid_amount) },
    { label: 'Outstanding', value: formatFineCurrency(fine.outstanding_amount), highlight: true },
    { label: 'Source', value: sourceValue },
  ];

  return (
    <View style={[st.root, { backgroundColor: canvas }]}>
      <FinesHoverStyles />
      {!shellActive && (
        <AdminHeader
          title={fine.fine_no}
          showBackButton
          showMenuButton
          onMenuPress={openMobileNav}
        />
      )}
      <ScrollView contentContainerStyle={st.scrollContent}>
        {/* Hero Student Banner */}
        <LinearGradient
          colors={SCHOOL_CONFIG.theme.ribbonGradient}
          locations={SCHOOL_CONFIG.theme.ribbonGradientLocations}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={st.heroCard}
        >
          <View style={st.heroTop}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={st.heroEyebrow}>{fine.fine_no}</Text>
              <Text style={st.heroName}>{fine.student_name}</Text>
              <Text style={st.heroMeta}>
                {fine.admission_no || '—'}
                {fine.class_name ? ` · ${fine.class_name} ${fine.section_name || ''}`.trimEnd() : ''}
              </Text>
            </View>
            <View style={st.statusPill}>
              <Text style={st.statusPillText}>{FINE_STATUS_LABELS[fine.status] || fine.status}</Text>
            </View>
          </View>
          <View style={st.heroBalanceBox}>
            <Text style={st.heroBalanceLabel}>Outstanding Balance</Text>
            <Text style={st.heroBalanceVal}>{formatFineCurrency(fine.outstanding_amount)}</Text>
          </View>
        </LinearGradient>

        {/* Breakdown Rows */}
        <View style={[st.card, { backgroundColor: surface, borderColor: border }]}>
          {detailRows.map((row, idx) => (
            <View
              key={row.label}
              {...fineSweep(FINE_CARD_SWEEP_CYCLE[idx % FINE_CARD_SWEEP_CYCLE.length])}
              style={[
                st.kv,
                { borderBottomColor: border },
                idx === detailRows.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View {...fineSubData}>
                <Text style={[st.k, { color: muted }]}>{row.label}</Text>
              </View>
              <Text
                style={[
                  st.v,
                  { color: row.highlight ? accent : textStrong },
                ]}
              >
                {row.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={[st.sectionCard, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[st.h2, { color: textStrong }]}>Reason</Text>
          <Text style={[st.body, { color: textStrong }]}>{cleanReason}</Text>
          {calc?.formula ? (
            <Text style={[st.meta, { color: muted }]}>Calculation: {calc.formula}</Text>
          ) : null}
          {fine.internal_note ? (
            <Text style={[st.note, { color: accent }]}>Internal: {fine.internal_note}</Text>
          ) : null}
        </View>

        <View style={st.actions}>
          {canApprove && fine.status === 'PENDING_APPROVAL' && (
            <>
              <Btn label="Approve" sweep="btn-emerald" onPress={() => setModal('approve')} />
              <Btn label="Reject" ghost sweep="btn-crimson" onPress={() => setModal('reject')} />
            </>
          )}
          {canCollect &&
            ['POSTED', 'PARTIALLY_PAID', 'PARTIALLY_WAIVED', 'DISPUTED'].includes(fine.status) &&
            Number(fine.outstanding_amount) > 0 && (
              <Btn label="Collect payment" sweep="btn-ink" onPress={() => setModal('pay')} />
            )}
          {canWaive &&
            ['POSTED', 'PARTIALLY_PAID', 'PARTIALLY_WAIVED', 'DISPUTED'].includes(fine.status) &&
            Number(fine.outstanding_amount) > 0 && (
              <Btn label="Waive" ghost sweep="btn-gold" onPress={() => setModal('waive')} />
            )}
          {canCancel &&
            !['PAID', 'CANCELLED', 'REJECTED'].includes(fine.status) &&
            Number(fine.paid_amount) === 0 && (
              <Btn label="Cancel fine" ghost sweep="btn-violet" onPress={() => setModal('cancel')} />
            )}
        </View>

        <View style={[st.sectionCard, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[st.h2, { color: textStrong }]}>Payments</Text>
          {(fine.payments || []).length === 0 && (
            <Text style={[st.meta, { color: muted }]}>No payments yet.</Text>
          )}
          {(fine.payments || []).map((p, idx) => (
            <View
              key={p.id}
              {...fineSweep(FINE_CARD_SWEEP_CYCLE[idx % FINE_CARD_SWEEP_CYCLE.length])}
              style={[st.historyRow, { backgroundColor: canvas, borderColor: border }]}
            >
              <Text style={[st.body, { color: textStrong }]}>
                {formatFineCurrency(p.amount)} · {p.receipt_no} · {p.payment_method}
              </Text>
            </View>
          ))}

          <Text style={[st.h2, { color: textStrong, marginTop: 14 }]}>Waivers</Text>
          {(fine.waivers || []).length === 0 && (
            <Text style={[st.meta, { color: muted }]}>No waivers.</Text>
          )}
          {(fine.waivers || []).map((w, idx) => (
            <View
              key={w.id}
              {...fineSweep(FINE_CARD_SWEEP_CYCLE[(idx + 1) % FINE_CARD_SWEEP_CYCLE.length])}
              style={[st.historyRow, { backgroundColor: canvas, borderColor: border }]}
            >
              <Text style={[st.body, { color: textStrong }]}>
                {formatFineCurrency(w.amount)} · {w.reason}
              </Text>
            </View>
          ))}

          <Text style={[st.h2, { color: textStrong, marginTop: 14 }]}>Disputes</Text>
          {(fine.disputes || []).length === 0 && (
            <Text style={[st.meta, { color: muted }]}>No review requests.</Text>
          )}
          {(fine.disputes || []).map((d, idx) => (
            <View
              key={d.id}
              {...fineSweep(FINE_CARD_SWEEP_CYCLE[(idx + 2) % FINE_CARD_SWEEP_CYCLE.length])}
              style={[st.historyRow, { backgroundColor: canvas, borderColor: border }]}
            >
              <Text style={[st.body, { color: textStrong }]}>
                {d.status} · {d.reason_type || d.reason}
              </Text>
            </View>
          ))}

          <Text style={[st.h2, { color: textStrong, marginTop: 14 }]}>Audit trail</Text>
          {(fine.audit_logs || []).map((a) => (
            <Text key={a.id} style={[st.meta, { color: muted }]}>
              {a.action} · {a.user_name || 'System'} ·{' '}
              {new Date(a.created_at).toLocaleString('en-IN')}
            </Text>
          ))}
        </View>
      </ScrollView>

      <Modal visible={!!modal} transparent animationType="fade">
        <View style={st.backdrop}>
          <View style={[st.sheet, { backgroundColor: surface, borderColor: border }]}>
            <LinearGradient
              colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={st.sheetHead}
            >
              <Text style={st.sheetTitle}>
                {modal === 'waive'
                  ? 'Confirm waiver'
                  : modal === 'pay'
                    ? 'Collect payment'
                    : modal === 'cancel'
                      ? 'Cancel this fine?'
                      : modal === 'approve'
                        ? 'Approve request'
                        : 'Reject request'}
              </Text>
            </LinearGradient>
            <View style={st.sheetBody}>
              {(modal === 'pay' || modal === 'waive' || modal === 'approve') && (
                <AppTextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  placeholder="Amount"
                  placeholderTextColor={muted}
                  style={[ds.input, { backgroundColor: canvas, borderColor: border, color: textStrong }]}
                />
              )}
              {modal !== 'pay' && (
                <AppTextInput
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Reason"
                  placeholderTextColor={muted}
                  style={[ds.input, { backgroundColor: canvas, borderColor: border, color: textStrong, marginTop: 10 }]}
                />
              )}
              <Text style={[st.meta, { color: muted, marginTop: 10 }]}>
                This action is permanently recorded on the student ledger.
              </Text>
              <View style={st.sheetActions}>
                <Pressable
                  {...fineSweep('btn-gold')}
                  onPress={() => setModal(null)}
                  style={[st.btn, st.btnGhost, { backgroundColor: canvas, borderColor: border }, webCursor]}
                >
                  <Text style={[st.btnText, { color: accent }]}>Back</Text>
                </Pressable>
                <Pressable
                  {...(!busy ? fineSweep('btn-ink') : {})}
                  style={[st.btn, webCursor, busy && { opacity: 0.7 }]}
                  disabled={busy}
                  onPress={() =>
                    run(async () => {
                      if (modal === 'pay') {
                        await FineService.recordPayment(fine.id, {
                          amount: Number(amount),
                          payment_method: 'cash',
                          transaction_ref: generateUUID(),
                        });
                        alertCompat('Payment recorded', 'A receipt has been generated.');
                      } else if (modal === 'waive') {
                        await FineService.waiveFine(fine.id, { amount: Number(amount), reason });
                      } else if (modal === 'cancel') {
                        await FineService.cancelFine(fine.id, reason);
                      } else if (modal === 'approve') {
                        await FineService.approveFine(fine.id, {
                          approved_amount: Number(amount) || undefined,
                          review_note: reason,
                        });
                      } else if (modal === 'reject') {
                        await FineService.rejectFine(fine.id, reason);
                      }
                    })
                  }
                >
                  {busy ? (
                    <ActivityIndicator color={accountsPalette.ink} />
                  ) : (
                    <Text style={st.btnText}>Confirm</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Btn({
  label,
  onPress,
  ghost,
  sweep,
}: {
  label: string;
  onPress: () => void;
  ghost?: boolean;
  sweep: FineControlSweepVariant;
}) {
  return (
    <Pressable
      {...fineSweep(sweep)}
      onPress={onPress}
      style={[st.btn, ghost && st.btnGhost, webCursor]}
    >
      <Text style={[st.btnText, ghost && { color: accountsPalette.plum }]}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    gap: 14,
  },
  heroCard: {
    borderRadius: 18,
    borderTopWidth: 2,
    borderTopColor: SCHOOL_CONFIG.theme.accent,
    padding: 18,
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: accountsPalette.gold,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  heroName: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  heroMeta: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.84)' },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  statusPillText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF', textTransform: 'uppercase' },
  heroBalanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  heroBalanceLabel: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  heroBalanceVal: {
    fontSize: 20,
    fontWeight: '800',
    color: accountsPalette.gold,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  k: { fontWeight: '600', fontSize: 13 },
  v: { fontWeight: '800', fontSize: 14, fontVariant: ['tabular-nums'] },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  h2: { fontWeight: '800', fontSize: 15 },
  meta: { fontSize: 12, marginTop: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  note: { marginTop: 4, fontSize: 13, fontStyle: 'italic' },
  historyRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    marginTop: 4,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  btn: {
    backgroundColor: accountsPalette.gold,
    borderWidth: 1,
    borderColor: SCHOOL_CONFIG.theme.accent,
    borderRadius: 12,
    minHeight: 42,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnGhost: {
    backgroundColor: accountsPalette.selected,
    borderColor: accountsPalette.border,
  },
  btnText: { color: accountsPalette.ink, fontWeight: '800', fontSize: 13 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,10,24,0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHead: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 2,
    borderBottomColor: SCHOOL_CONFIG.theme.accent,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  sheetBody: { padding: 18 },
  sheetActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
});
