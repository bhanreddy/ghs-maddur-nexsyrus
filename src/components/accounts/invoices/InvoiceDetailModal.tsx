import React, { useEffect, useMemo, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Invoice } from '../../../types/invoices';
import { accountsPalette } from '../../../styles/clayTokens';
import { SCHOOL_CONFIG } from '../../../constants/schoolConfig';
import { copyToClipboard } from '../../../utils/copyToClipboard';
import { invoiceSweep } from './InvoiceHoverStyles';
import { INVOICE_STATUS_META } from './InvoiceStatusTokens';
import {
  formatBillingPeriod,
  formatInvoiceCurrency,
  formatInvoiceDate,
  getEffectiveInvoiceStatus,
  getInvoiceAmounts,
  getInvoiceFeeName,
  getInvoiceNumber,
  getInvoiceStudentName,
  getStudentInitials,
  isInvoicePastDue,
} from '../../../utils/invoicePresentation';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;

interface InvoiceDetailModalProps {
  invoice: Invoice | null;
  isDark: boolean;
  todayIso: string;
  downloading: boolean;
  onClose: () => void;
  onDownload: (invoice: Invoice) => void;
  onOpenLedger?: (invoice: Invoice) => void;
}

export function InvoiceDetailModal({
  invoice,
  isDark,
  todayIso,
  downloading,
  onClose,
  onDownload,
  onOpenLedger,
}: InvoiceDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const styles = useMemo(() => getStyles(isDark), [isDark]);

  useEffect(() => {
    setCopied(false);
  }, [invoice?.id]);

  if (!invoice) return null;

  const invoiceNo = getInvoiceNumber(invoice);
  const studentName = getInvoiceStudentName(invoice);
  const initials = getStudentInitials(studentName);
  const admissionNo = invoice.student?.admission_no?.trim();
  const feeName = getInvoiceFeeName(invoice);
  const feeCode = invoice.fee_structure?.fee_type?.code?.trim();
  const feeDesc = invoice.fee_structure?.fee_type?.description?.trim();
  const periodLabel = formatBillingPeriod(invoice.period_month, invoice.period_year);
  const issuedDate = formatInvoiceDate(invoice.created_at);
  const dueDate = invoice.due_date ? formatInvoiceDate(invoice.due_date) : '—';

  const amounts = getInvoiceAmounts(invoice);
  const effectiveStatus = getEffectiveInvoiceStatus(invoice, todayIso);
  const pastDue = isInvoicePastDue(invoice, todayIso);
  const statusMeta = INVOICE_STATUS_META[effectiveStatus];
  const badgeColors = isDark ? statusMeta.dark : statusMeta.light;

  const handleCopyInvoiceNo = async () => {
    const ok = await copyToClipboard(invoiceNo);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <Modal
      visible={Boolean(invoice)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close invoice preview" />
        <View style={styles.sheet}>
          {/* Header Banner */}
          <LinearGradient
            colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.banner}
          >
            <View style={styles.bannerTop}>
              <View style={styles.bannerTitleGroup}>
                <Text style={styles.schoolEyebrow} numberOfLines={1}>
                  {SCHOOL_CONFIG.name}
                </Text>
                <View style={styles.invoiceRefRow}>
                  <Text style={styles.invoiceTitle}>{invoiceNo}</Text>
                  <Pressable
                    {...invoiceSweep('btn-gold')}
                    onPress={handleCopyInvoiceNo}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Copy invoice number"
                    style={[styles.copyChip, webCursor]}
                  >
                    <Ionicons
                      name={copied ? 'checkmark' : 'copy-outline'}
                      size={12}
                      color={accountsPalette.gold}
                    />
                    <Text style={styles.copyChipText}>{copied ? 'Copied' : 'Copy'}</Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                {...invoiceSweep('btn-violet')}
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close invoice details"
                style={[styles.closeBtn, webCursor]}
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            <View style={styles.bannerStatusRow}>
              <View style={[styles.statusBadge, { backgroundColor: badgeColors.bg, borderColor: badgeColors.border }]}>
                <Ionicons name={statusMeta.icon} size={12} color={badgeColors.text} />
                <Text style={[styles.statusBadgeText, { color: badgeColors.text }]}>{statusMeta.label}</Text>
              </View>
              <Text style={styles.bannerDateText}>
                Issued {issuedDate}
                {periodLabel ? ` · ${periodLabel}` : ''}
              </Text>
            </View>
          </LinearGradient>

          <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
            {/* Student Summary */}
            <View style={styles.studentCard}>
              <View style={[styles.avatar, { backgroundColor: badgeColors.bg, borderColor: badgeColors.border }]}>
                <Text style={[styles.avatarText, { color: badgeColors.text }]}>{initials}</Text>
              </View>
              <View style={styles.studentCopy}>
                <Text style={styles.microLabel}>Billed to student</Text>
                <Text style={styles.studentName}>{studentName}</Text>
                <Text style={styles.studentMeta}>
                  {admissionNo ? `Admission No: #${admissionNo}` : 'Admission No: Not recorded'}
                </Text>
              </View>
            </View>

            {/* Metadata Grid */}
            <View style={styles.metaGrid}>
              <View style={styles.metaBox}>
                <Text style={styles.microLabel}>Fee category</Text>
                <Text style={styles.metaValue} numberOfLines={2}>
                  {feeName}
                  {feeCode ? ` (${feeCode})` : ''}
                </Text>
                {feeDesc ? (
                  <Text style={styles.metaSub} numberOfLines={2}>
                    {feeDesc}
                  </Text>
                ) : null}
              </View>

              <View style={styles.metaBox}>
                <Text style={styles.microLabel}>Due date</Text>
                <Text style={[styles.metaValue, pastDue && styles.pastDueText]}>
                  {dueDate}
                </Text>
                <Text style={[styles.metaSub, pastDue && styles.pastDueText]}>
                  {pastDue ? 'Payment overdue' : effectiveStatus === 'paid' ? 'Settled' : 'Scheduled due date'}
                </Text>
              </View>
            </View>

            {/* Financial Breakdown */}
            <View style={styles.ledgerBox}>
              <View style={styles.ledgerHeader}>
                <Text style={styles.ledgerTitle}>Amount breakdown</Text>
                <Text style={styles.ledgerPct}>{amounts.paidPct}% collected</Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.max(amounts.paidRatio * 100, amounts.paid > 0 ? 4 : 0)}%`,
                      backgroundColor: statusMeta.accent,
                    },
                  ]}
                />
              </View>

              <View style={styles.ledgerRows}>
                <View style={styles.ledgerRow}>
                  <Text style={styles.ledgerLabel}>Fee amount</Text>
                  <Text style={styles.ledgerVal}>{formatInvoiceCurrency(amounts.gross)}</Text>
                </View>

                {amounts.discount > 0 ? (
                  <View style={styles.ledgerRow}>
                    <Text style={styles.ledgerLabel}>Discount / waiver</Text>
                    <Text style={[styles.ledgerVal, styles.positiveVal]}>
                      − {formatInvoiceCurrency(amounts.discount)}
                    </Text>
                  </View>
                ) : null}

                {amounts.discount > 0 ? (
                  <View style={styles.ledgerRow}>
                    <Text style={styles.ledgerLabel}>Net payable</Text>
                    <Text style={styles.ledgerVal}>{formatInvoiceCurrency(amounts.netPayable)}</Text>
                  </View>
                ) : null}

                <View style={styles.ledgerRow}>
                  <Text style={styles.ledgerLabel}>Amount paid</Text>
                  <Text style={[styles.ledgerVal, amounts.paid > 0 && styles.positiveVal]}>
                    {amounts.paid > 0 ? `− ${formatInvoiceCurrency(amounts.paid)}` : formatInvoiceCurrency(0)}
                  </Text>
                </View>

                <View style={styles.balanceRow}>
                  <Text style={styles.balanceLabel}>
                    {effectiveStatus === 'paid' ? 'Remaining balance' : 'Balance due'}
                  </Text>
                  <Text
                    style={[
                      styles.balanceVal,
                      effectiveStatus === 'paid' && styles.positiveVal,
                      effectiveStatus === 'overdue' && styles.pastDueText,
                    ]}
                  >
                    {formatInvoiceCurrency(amounts.balanceDue)}
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            {onOpenLedger && invoice.student_id ? (
              <Pressable
                {...invoiceSweep('btn-gold')}
                onPress={() => onOpenLedger(invoice)}
                accessibilityRole="button"
                accessibilityLabel={`Open fee ledger for ${studentName}`}
                style={({ pressed }) => [styles.secondaryBtn, webCursor, pressed && styles.pressed]}
              >
                <Ionicons
                  name="wallet-outline"
                  size={16}
                  color={isDark ? '#DFC2F3' : accountsPalette.plum}
                />
                <Text style={styles.secondaryBtnText}>Student Ledger</Text>
              </Pressable>
            ) : null}

            <Pressable
              {...(!downloading ? invoiceSweep('btn-ink') : {})}
              onPress={() => onDownload(invoice)}
              disabled={downloading}
              accessibilityRole="button"
              accessibilityLabel={`Print or download PDF for ${invoiceNo}`}
              accessibilityState={{ busy: downloading, disabled: downloading }}
              style={({ pressed }) => [
                styles.primaryBtn,
                webCursor,
                (downloading || pressed) && styles.pressed,
              ]}
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name={IS_WEB ? 'print-outline' : 'download-outline'}
                  size={17}
                  color={accountsPalette.gold}
                />
              )}
              <Text style={styles.primaryBtnText}>
                {downloading ? 'Preparing PDF…' : IS_WEB ? 'Print / Save PDF' : 'Download PDF'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const getStyles = (isDark: boolean) => {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : '#191120';
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const selected = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 10, 24, 0.56)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    sheet: {
      width: '100%',
      maxWidth: 540,
      maxHeight: '90%',
      backgroundColor: surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: border,
      overflow: 'hidden',
      ...(IS_WEB
        ? { boxShadow: '0 24px 60px rgba(15, 10, 24, 0.35)' }
        : { elevation: 12 }),
    },
    banner: {
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      gap: 10,
      borderBottomWidth: 2,
      borderBottomColor: accountsPalette.accent,
    },
    bannerTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    bannerTitleGroup: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    schoolEyebrow: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.7,
      color: 'rgba(255,255,255,0.78)',
    },
    invoiceRefRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    invoiceTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.3,
    },
    copyChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    },
    copyChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: accountsPalette.gold,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    bannerStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    bannerDateText: {
      fontSize: 12,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.88)',
    },
    scrollBody: {
      flexGrow: 0,
    },
    scrollContent: {
      padding: 16,
      gap: 12,
    },
    studentCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 14,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: 14,
      fontWeight: '800',
    },
    studentCopy: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    microLabel: {
      fontSize: 10,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      color: muted,
    },
    studentName: {
      fontSize: 16,
      fontWeight: '800',
      color: textStrong,
    },
    studentMeta: {
      fontSize: 12,
      fontWeight: '600',
      color: muted,
    },
    metaGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    metaBox: {
      flex: 1,
      minWidth: 160,
      padding: 12,
      borderRadius: 14,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      gap: 3,
    },
    metaValue: {
      fontSize: 14,
      fontWeight: '700',
      color: textStrong,
    },
    metaSub: {
      fontSize: 11,
      color: muted,
      lineHeight: 16,
    },
    pastDueText: {
      color: isDark ? '#FCA5A5' : '#DC2626',
    },
    ledgerBox: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      gap: 10,
    },
    ledgerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    ledgerTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: textStrong,
    },
    ledgerPct: {
      fontSize: 12,
      fontWeight: '700',
      color: accent,
      fontVariant: ['tabular-nums'],
    },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(107,47,160,0.1)',
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
    },
    ledgerRows: {
      gap: 8,
      paddingTop: 2,
    },
    ledgerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    ledgerLabel: {
      fontSize: 13,
      fontWeight: '500',
      color: muted,
    },
    ledgerVal: {
      fontSize: 13,
      fontWeight: '700',
      color: textStrong,
      fontVariant: ['tabular-nums'],
    },
    positiveVal: {
      color: isDark ? '#6EE7B7' : '#087856',
    },
    balanceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 10,
      marginTop: 2,
      borderTopWidth: 1,
      borderTopColor: border,
    },
    balanceLabel: {
      fontSize: 14,
      fontWeight: '800',
      color: textStrong,
    },
    balanceVal: {
      fontSize: 20,
      fontWeight: '800',
      color: textStrong,
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.4,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderTopWidth: 1,
      borderTopColor: border,
      backgroundColor: surface,
    },
    secondaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 46,
      paddingHorizontal: 14,
      borderRadius: 13,
      backgroundColor: selected,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(223,194,243,0.22)' : 'rgba(107,47,160,0.18)',
    },
    secondaryBtnText: {
      fontSize: 13,
      fontWeight: '800',
      color: accent,
    },
    primaryBtn: {
      flex: 1.25,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      minHeight: 46,
      paddingHorizontal: 16,
      borderRadius: 13,
      backgroundColor: accountsPalette.plum,
      borderBottomWidth: 2,
      borderBottomColor: accountsPalette.ink,
    },
    primaryBtnText: {
      fontSize: 13,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    pressed: {
      opacity: 0.78,
    },
  });
};
