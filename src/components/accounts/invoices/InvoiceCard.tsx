import React, { useMemo } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Invoice } from '../../../types/invoices';
import { accountsPalette } from '../../../styles/clayTokens';
import { INVOICE_STATUS_META } from './InvoiceStatusTokens';
import {
  CARD_SWEEP_CYCLE,
  invBarData,
  invBodyData,
  invChipData,
  invSubData,
  invoiceSweep,
} from './InvoiceHoverStyles';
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

interface InvoiceCardProps {
  invoice: Invoice;
  index?: number;
  isDark: boolean;
  wide: boolean;
  todayIso: string;
  downloading: boolean;
  onPreview: (invoice: Invoice) => void;
  onDownload: (invoice: Invoice) => void;
}

/**
 * List-safe memoized invoice row card (no elevation inside FlatList per 60fps rules).
 * Cycles across School Colour left-to-right hover fills while keeping sibling action
 * buttons independently animated in contrasting School Colours.
 */
export const InvoiceCard = React.memo(function InvoiceCard({
  invoice,
  index = 0,
  isDark,
  wide,
  todayIso,
  downloading,
  onPreview,
  onDownload,
}: InvoiceCardProps) {
  const pressScale = useSharedValue(1);
  const bodyAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const styles = useMemo(() => getStyles(isDark), [isDark]);

  const invoiceNo = getInvoiceNumber(invoice);
  const studentName = getInvoiceStudentName(invoice);
  const initials = getStudentInitials(studentName);
  const admissionNo = invoice.student?.admission_no?.trim();
  const feeName = getInvoiceFeeName(invoice);
  const periodLabel = formatBillingPeriod(invoice.period_month, invoice.period_year);
  const issuedLabel = formatInvoiceDate(invoice.created_at);
  const dueDateLabel = invoice.due_date ? formatInvoiceDate(invoice.due_date) : null;

  const amounts = getInvoiceAmounts(invoice);
  const effectiveStatus = getEffectiveInvoiceStatus(invoice, todayIso);
  const pastDue = isInvoicePastDue(invoice, todayIso);
  const statusMeta = INVOICE_STATUS_META[effectiveStatus];
  const badgeColors = isDark ? statusMeta.dark : statusMeta.light;
  const cardSweepVariant = CARD_SWEEP_CYCLE[index % CARD_SWEEP_CYCLE.length];

  const isSettled = effectiveStatus === 'paid' || effectiveStatus === 'waived';
  const primaryAmount = isSettled ? amounts.netPayable : amounts.balanceDue;
  const amountLabel =
    effectiveStatus === 'paid'
      ? 'Paid in full'
      : effectiveStatus === 'waived'
        ? 'Waived'
        : 'Balance due';
  const amountColor =
    effectiveStatus === 'paid'
      ? isDark
        ? '#6EE7B7'
        : '#087856'
      : effectiveStatus === 'overdue'
        ? isDark
          ? '#FCA5A5'
          : '#DC2626'
        : effectiveStatus === 'waived'
          ? isDark
            ? '#DFC2F3'
            : accountsPalette.plum
          : isDark
            ? '#F8F4FB'
            : accountsPalette.ink;

  const progressColor =
    effectiveStatus === 'paid' || effectiveStatus === 'waived'
      ? '#087856'
      : effectiveStatus === 'overdue'
        ? '#DC2626'
        : amounts.paid > 0
          ? accountsPalette.accent
          : accountsPalette.primary;

  const progressCaption =
    effectiveStatus === 'paid'
      ? `Settled · ${formatInvoiceCurrency(amounts.paid)} received`
      : effectiveStatus === 'waived'
        ? `Discount ${formatInvoiceCurrency(amounts.discount)}`
        : amounts.paid > 0
          ? `${formatInvoiceCurrency(amounts.paid)} of ${formatInvoiceCurrency(amounts.netPayable)} (${amounts.paidPct}%)`
          : `Unpaid · Total ${formatInvoiceCurrency(amounts.netPayable)}`;

  return (
    <View
      {...invoiceSweep(cardSweepVariant)}
      style={[styles.card, { borderLeftColor: statusMeta.accent }]}
    >
      <View style={[styles.cardInner, wide && styles.cardInnerWide]}>
        <Pressable
          {...invBodyData}
          onPress={() => onPreview(invoice)}
          onPressIn={() => {
            pressScale.value = withTiming(0.988, { duration: 90 });
          }}
          onPressOut={() => {
            pressScale.value = withTiming(1, { duration: 120 });
          }}
          accessibilityRole="button"
          accessibilityLabel={`Preview invoice ${invoiceNo} for ${studentName}, ${statusMeta.label}, ${amountLabel} ${formatInvoiceCurrency(primaryAmount)}`}
          style={[styles.bodyPressable, wide && styles.bodyPressableWide, webCursor]}
        >
          <Animated.View style={[styles.bodyGrid, wide && styles.bodyGridWide, bodyAnimStyle]}>
            {/* Zone 1: Identity & Invoice Reference */}
            <View style={[styles.identityCol, wide && styles.identityColWide]}>
              <View
                {...invChipData}
                style={[styles.avatarOrb, { backgroundColor: badgeColors.bg, borderColor: badgeColors.border }]}
              >
                <Text style={[styles.avatarText, { color: badgeColors.text }]}>{initials}</Text>
              </View>
              <View style={styles.identityMeta}>
                <View style={styles.nameRow}>
                  <Text style={styles.studentName} numberOfLines={1}>
                    {studentName}
                  </Text>
                  {admissionNo ? (
                    <View {...invChipData} style={styles.admBadge}>
                      <Text style={styles.admBadgeText}>#{admissionNo}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.refRow}>
                  <Text style={styles.invoiceNo} numberOfLines={1}>
                    {invoiceNo}
                  </Text>
                  <View {...invSubData} style={styles.subInline}>
                    <Text style={styles.dotSep}>·</Text>
                    <Text style={styles.metaText} numberOfLines={1}>
                      {issuedLabel}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Zone 2: Fee Category, Status & Due Date */}
            <View style={[styles.feeCol, wide && styles.feeColWide]}>
              <View style={styles.feeTagRow}>
                <View {...invChipData} style={styles.feeTag}>
                  <Ionicons
                    name="pricetag-outline"
                    size={11}
                    color={isDark ? '#DFC2F3' : accountsPalette.plum}
                  />
                  <Text style={styles.feeTagText} numberOfLines={1}>
                    {feeName}
                  </Text>
                </View>
                {periodLabel ? (
                  <View {...invSubData}>
                    <Text style={styles.periodText} numberOfLines={1}>
                      {periodLabel}
                    </Text>
                  </View>
                ) : null}
                <View
                  {...invChipData}
                  style={[styles.statusPill, { backgroundColor: badgeColors.bg, borderColor: badgeColors.border }]}
                >
                  <Ionicons name={statusMeta.icon} size={11} color={badgeColors.text} />
                  <Text style={[styles.statusText, { color: badgeColors.text }]}>{statusMeta.label}</Text>
                </View>
              </View>

              <View {...invSubData} style={styles.dueRow}>
                <Ionicons
                  name={pastDue ? 'warning-outline' : 'calendar-outline'}
                  size={12}
                  color={pastDue ? (isDark ? '#FCA5A5' : '#DC2626') : styles.metaText.color}
                />
                <Text style={[styles.metaText, pastDue && styles.dueWarning]} numberOfLines={1}>
                  {dueDateLabel
                    ? `${pastDue ? 'Past due · ' : 'Due '}${dueDateLabel}`
                    : 'No due date set'}
                </Text>
              </View>
            </View>

            {/* Zone 3: Payment Progress */}
            <View style={[styles.progressCol, wide && styles.progressColWide]}>
              <View style={styles.progressTrack}>
                <View
                  {...invBarData}
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.max(amounts.paidRatio * 100, amounts.paid > 0 || isSettled ? 6 : 0)}%`,
                      backgroundColor: progressColor,
                    },
                  ]}
                />
              </View>
              <View {...invSubData} style={styles.progressMetaRow}>
                <Text style={styles.progressCaption} numberOfLines={1}>
                  {progressCaption}
                </Text>
                {amounts.discount > 0 && effectiveStatus !== 'waived' ? (
                  <Text style={styles.discountHint} numberOfLines={1}>
                    -{formatInvoiceCurrency(amounts.discount)} disc.
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Zone 4: Amount */}
            <View style={[styles.amountCol, wide && styles.amountColWide]}>
              <View {...invSubData}>
                <Text style={styles.amountMicroLabel}>{amountLabel}</Text>
              </View>
              <Text style={[styles.amountValue, { color: amountColor }]} numberOfLines={1}>
                {formatInvoiceCurrency(primaryAmount)}
              </Text>
            </View>
          </Animated.View>
        </Pressable>

        {/* Sibling Actions — each with its own independent left-to-right School Colour sweep */}
        <View style={[styles.actionsRow, wide && styles.actionsRowWide]}>
          <Pressable
            {...invoiceSweep('btn-gold')}
            onPress={() => onPreview(invoice)}
            accessibilityRole="button"
            accessibilityLabel={`View details for invoice ${invoiceNo}`}
            hitSlop={4}
            style={({ pressed }) => [
              styles.previewBtn,
              webCursor,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="eye-outline"
              size={16}
              color={isDark ? '#DFC2F3' : accountsPalette.plum}
            />
            {!wide ? <Text style={styles.previewBtnText}>Details</Text> : null}
          </Pressable>

          <Pressable
            {...(!downloading ? invoiceSweep('btn-ink') : {})}
            onPress={() => onDownload(invoice)}
            disabled={downloading}
            accessibilityRole="button"
            accessibilityLabel={`Download PDF for invoice ${invoiceNo}`}
            accessibilityState={{ busy: downloading, disabled: downloading }}
            style={({ pressed }) => [
              styles.pdfBtn,
              webCursor,
              (downloading || pressed) && styles.pressed,
            ]}
          >
            <View style={styles.pdfBtnIcon}>
              {downloading ? (
                <ActivityIndicator size="small" color={isDark ? '#DFC2F3' : accountsPalette.plum} />
              ) : (
                <Ionicons
                  name={IS_WEB ? 'print-outline' : 'download-outline'}
                  size={15}
                  color={isDark ? '#DFC2F3' : accountsPalette.plum}
                />
              )}
            </View>
            <Text style={styles.pdfBtnText}>
              {downloading ? 'Preparing…' : IS_WEB ? 'Print / PDF' : 'PDF'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

const getStyles = (isDark: boolean) => {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const selected = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  return StyleSheet.create({
    card: {
      backgroundColor: surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: border,
      borderLeftWidth: 4,
      marginBottom: 10,
      overflow: 'hidden',
    },
    cardInner: {
      padding: 12,
      gap: 10,
    },
    cardInnerWide: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 12,
    },
    bodyPressable: {
      minWidth: 0,
    },
    bodyPressableWide: {
      flex: 1,
    },
    bodyGrid: {
      gap: 10,
    },
    bodyGridWide: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },
    identityCol: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      minWidth: 0,
    },
    identityColWide: {
      flex: 1.3,
    },
    avatarOrb: {
      width: 42,
      height: 42,
      borderRadius: 13,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    avatarText: {
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    identityMeta: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minWidth: 0,
    },
    studentName: {
      fontSize: 15,
      fontWeight: '700',
      color: textStrong,
      flexShrink: 1,
    },
    admBadge: {
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 1,
      flexShrink: 0,
    },
    admBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: muted,
      fontVariant: ['tabular-nums'],
    },
    refRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minWidth: 0,
    },
    subInline: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      flexShrink: 1,
    },
    invoiceNo: {
      fontSize: 12,
      fontWeight: '700',
      color: accent,
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    dotSep: {
      fontSize: 12,
      color: muted,
    },
    metaText: {
      fontSize: 12,
      fontWeight: '500',
      color: muted,
      flexShrink: 1,
    },
    feeCol: {
      gap: 5,
      minWidth: 0,
    },
    feeColWide: {
      flex: 1.15,
    },
    feeTagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
    feeTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: selected,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      maxWidth: '100%',
    },
    feeTagText: {
      fontSize: 12,
      fontWeight: '700',
      color: accent,
      flexShrink: 1,
    },
    periodText: {
      fontSize: 11,
      fontWeight: '600',
      color: muted,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.2,
    },
    dueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    dueWarning: {
      color: isDark ? '#FCA5A5' : '#DC2626',
      fontWeight: '700',
    },
    progressCol: {
      gap: 5,
      minWidth: 0,
    },
    progressColWide: {
      flex: 1,
    },
    progressTrack: {
      height: 6,
      borderRadius: 999,
      backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(107,47,160,0.1)',
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
    },
    progressMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    progressCaption: {
      fontSize: 11,
      fontWeight: '600',
      color: muted,
      flex: 1,
      fontVariant: ['tabular-nums'],
    },
    discountHint: {
      fontSize: 11,
      fontWeight: '700',
      color: isDark ? '#6EE7B7' : '#087856',
      fontVariant: ['tabular-nums'],
    },
    amountCol: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      paddingTop: 2,
    },
    amountColWide: {
      flexDirection: 'column',
      alignItems: 'flex-end',
      justifyContent: 'center',
      minWidth: 112,
      paddingTop: 0,
      gap: 2,
    },
    amountMicroLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: muted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    amountValue: {
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: -0.4,
      fontVariant: ['tabular-nums'],
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 8,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: border,
      zIndex: 2,
    },
    actionsRowWide: {
      paddingTop: 0,
      borderTopWidth: 0,
      flexShrink: 0,
    },
    previewBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minWidth: 44,
      minHeight: 42,
      paddingHorizontal: 10,
      borderRadius: 12,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
    },
    previewBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: accent,
    },
    pdfBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 42,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: selected,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(223,194,243,0.22)' : 'rgba(107,47,160,0.2)',
    },
    pdfBtnIcon: {
      width: 22,
      height: 22,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pdfBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: accent,
    },
    pressed: {
      opacity: 0.72,
    },
  });
};
