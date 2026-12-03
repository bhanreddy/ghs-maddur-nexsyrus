import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import { accountsPalette } from '../../styles/clayTokens';
import { alertCompat } from '../../utils/crossPlatformAlert';
import { resolveApiAssetUrl } from '../../utils/toBase64Uri';
import { qrSweep } from './StudentQrHoverStyles';
import { brandedLoginQrSchool, formatQrExpiry } from './studentQrPresentation';
import { printStudentQrPdf, saveStudentQrPdf, studentQrPngDataUrl } from './qrPdfGenerator';
import { StudentLoginQrApi } from './studentQrApi';
import type { IssuedLoginQr, LoginQrSchool } from './types';

const webCursor = Platform.OS === 'web' ? ({ cursor: 'pointer' } as const) : undefined;

export interface StudentQrPreviewModalProps {
  credential: IssuedLoginQr | null;
  school: LoginQrSchool | null;
  academicYear: string;
  isDark: boolean;
  embedded?: boolean;
  primaryAccent: string;
  onClose: () => void;
  onRegenerated: (credential: IssuedLoginQr) => void;
  onToast?: (message: string) => void;
}

/**
 * Interactive preview modal for printing, saving, or regenerating an individual student QR card.
 * Printable card surface intentionally preserves white paper and dark ink in all themes.
 */
export function StudentQrPreviewModal({
  credential,
  school,
  academicYear,
  isDark,
  embedded = false,
  primaryAccent,
  onClose,
  onRegenerated,
  onToast,
}: StudentQrPreviewModalProps) {
  const qrRef = useRef<{ toDataURL: (callback: (data: string) => void) => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('Working…');
  const [logoFailed, setLogoFailed] = useState(false);

  const brand = brandedLoginQrSchool(school);
  const remoteLogo = resolveApiAssetUrl(brand.logo_url);

  useEffect(() => {
    setLogoFailed(false);
  }, [remoteLogo, credential?.credentialId]);

  if (!credential) return null;

  const printOptions = {
    school: brand,
    academicYear,
    className: credential.student.className || '-',
    sectionName: credential.student.sectionName || '-',
    credentials: [credential],
  };

  const audit = (exportType: 'png' | 'single_card_pdf' | 'print') =>
    StudentLoginQrApi.auditExport({
      exportType,
      studentIds: [credential.student.id],
    }).catch(() => undefined);

  const expiry = formatQrExpiry(credential.expiresAt);
  const showRemoteLogo = Boolean(remoteLogo) && !logoFailed;
  const classLabel =
    [credential.student.className, credential.student.sectionName].filter(Boolean).join('-') || '-';

  const run = async (label: string, task: () => Promise<void>) => {
    setBusyLabel(label);
    setBusy(true);
    try {
      await task();
    } catch (error) {
      alertCompat('Could not finish', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const downloadPng = () =>
    run('Saving QR image…', async () => {
      const filename = `${credential.student.name.replace(/[^a-z0-9]+/gi, '-')}_Class-${credential.student.className || ''}-${credential.student.sectionName || ''}_Login-QR.png`;
      if (Platform.OS === 'web') {
        const anchor = document.createElement('a');
        anchor.href = await studentQrPngDataUrl(credential.qrPayload);
        anchor.download = filename;
        document.body.appendChild(anchor);
        try {
          anchor.click();
        } finally {
          anchor.remove();
        }
      } else {
        const base64 = await new Promise<string>((resolve, reject) => {
          if (!qrRef.current) return reject(new Error('QR preview is not ready.'));
          const timeout = setTimeout(
            () => reject(new Error('QR image export timed out. Please try again.')),
            10000,
          );
          try {
            qrRef.current.toDataURL((data) => {
              clearTimeout(timeout);
              resolve(data);
            });
          } catch (error) {
            clearTimeout(timeout);
            reject(error);
          }
        });
        const uri = `${FileSystem.cacheDirectory}${filename}`;
        await FileSystem.writeAsStringAsync(uri, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Save Student Login QR',
        });
      }
      await audit('png');
      onToast?.(`Saved QR image for ${credential.student.name}`);
    });

  const regenerate = () =>
    alertCompat(
      'Replace this login QR?',
      'Any printed or saved copy of the current QR will stop working immediately. The student password does not change.',
      [
        { text: 'Keep current QR', style: 'cancel' },
        {
          text: 'Replace QR',
          style: 'destructive',
          onPress: async () => {
            setBusyLabel('Replacing QR…');
            setBusy(true);
            try {
              const next = await StudentLoginQrApi.regenerate(credential.student.id);
              onRegenerated(next);
              onToast?.(`Issued a fresh QR card for ${credential.student.name}`);
            } catch (error) {
              alertCompat(
                'Could not replace QR',
                error instanceof Error ? error.message : 'Try again.',
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );

  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const secondaryBg = isDark ? 'rgba(255,255,255,0.06)' : '#FAF7FD';
  const secondaryBorder = isDark ? accountsPalette.nightBorder : '#E2D4F0';
  const secondaryFg = isDark ? '#F3E8FF' : accountsPalette.plum;

  const headerColors = embedded
    ? ([primaryAccent, primaryAccent] as const)
    : ([accountsPalette.ink, accountsPalette.plum, accountsPalette.primary] as const);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.card, { backgroundColor: surface, borderColor: border }]}
          onPress={(event) => event.stopPropagation()}
        >
          <LinearGradient
            colors={headerColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerGradient}
          >
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>PRIVATE LOGIN QR CARD</Text>
              <Text style={styles.title} numberOfLines={1}>
                {credential.student.name}
              </Text>
              <Text style={styles.meta}>
                Class {classLabel} · Admission {credential.student.admissionNo}
              </Text>
            </View>
            <Pressable
              {...qrSweep('btn-modal-close')}
              onPress={onClose}
              hitSlop={8}
              accessibilityLabel="Close QR preview"
              style={[styles.closeBtn, webCursor]}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </LinearGradient>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Paper QR card intentionally keeps crisp white background and dark ink in all themes */}
            <View style={styles.qrCardPaper}>
              {showRemoteLogo ? (
                <Image
                  source={{ uri: remoteLogo as string }}
                  style={styles.previewLogo}
                  resizeMode="contain"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <Image source={SCHOOL_CONFIG.logo} style={styles.previewLogo} resizeMode="contain" />
              )}
              <Text style={styles.previewSchool}>{brand.name}</Text>
              <Text style={[styles.previewScanHint, { color: embedded ? primaryAccent : accountsPalette.primary }]}>
                Open SchoolIMS, then scan to sign in
              </Text>
              <View style={styles.qrPreviewWrap}>
                <QRCode value={credential.qrPayload} size={212} ecl="M" quietZone={24} />
              </View>
              <View style={styles.validityRow}>
                <View
                  style={[
                    styles.createdChip,
                    credential.created ? styles.createdChipNew : styles.createdChipExisting,
                  ]}
                >
                  <Text
                    style={[
                      styles.createdChipText,
                      credential.created
                        ? styles.createdChipTextNew
                        : { color: embedded ? primaryAccent : accountsPalette.plum },
                    ]}
                  >
                    {credential.created ? 'New QR issued' : 'Current QR'}
                  </Text>
                </View>
                {expiry ? <Text style={styles.previewExpiry}>Works until {expiry}</Text> : null}
              </View>
            </View>

            <View
              style={[
                styles.privacyBox,
                {
                  backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#FFFBEB',
                  borderColor: isDark ? 'rgba(245,158,11,0.34)' : '#FDE68A',
                },
              ]}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color="#D97706" />
              <Text style={[styles.privacyText, { color: isDark ? '#FDE68A' : '#78350F' }]}>
                Treat this card like a password. Anyone who scans this QR signs in directly as{' '}
                {credential.student.name}.
              </Text>
            </View>

            <Text style={[styles.actionGroupLabel, { color: muted }]}>Share or print this card</Text>

            <Pressable
              {...qrSweep('btn-modal-card')}
              disabled={busy}
              style={[
                styles.primaryPreviewButton,
                { backgroundColor: embedded ? primaryAccent : accountsPalette.primary },
                webCursor,
              ]}
              onPress={() => {
                void run('Preparing printable card…', async () => {
                  await saveStudentQrPdf(printOptions, true);
                  await audit('single_card_pdf');
                  onToast?.(`Downloaded printable card PDF for ${credential.student.name}`);
                });
              }}
            >
              <Ionicons name="id-card-outline" size={20} color="#FFFFFF" />
              <View style={styles.actionCopy}>
                <Text style={styles.primaryPreviewButtonText}>Download printable card</Text>
                <Text style={styles.primaryPreviewButtonSub}>PDF with name, class, and QR</Text>
              </View>
              <Ionicons name="arrow-forward" size={16} color={SCHOOL_CONFIG.theme.ribbonTagline} />
            </Pressable>

            <View style={styles.actionGrid}>
              <Pressable
                {...qrSweep('btn-modal-png', isDark)}
                disabled={busy}
                style={[
                  styles.secondaryButton,
                  { backgroundColor: secondaryBg, borderColor: secondaryBorder },
                  webCursor,
                ]}
                onPress={() => {
                  void downloadPng();
                }}
              >
                <Ionicons name="image-outline" size={19} color={secondaryFg} />
                <View style={styles.actionCopy}>
                  <Text style={[styles.secondaryButtonText, { color: secondaryFg }]}>
                    Save QR image
                  </Text>
                  <Text style={[styles.secondaryButtonHint, { color: muted }]}>
                    PNG for WhatsApp or files
                  </Text>
                </View>
              </Pressable>

              <Pressable
                {...qrSweep('btn-modal-print', isDark)}
                disabled={busy}
                style={[
                  styles.secondaryButton,
                  { backgroundColor: secondaryBg, borderColor: secondaryBorder },
                  webCursor,
                ]}
                onPress={() => {
                  void run('Opening print dialog…', async () => {
                    await printStudentQrPdf(printOptions, true);
                    await audit('print');
                  });
                }}
              >
                <Ionicons name="print-outline" size={19} color={secondaryFg} />
                <View style={styles.actionCopy}>
                  <Text style={[styles.secondaryButtonText, { color: secondaryFg }]}>
                    Print now
                  </Text>
                  <Text style={[styles.secondaryButtonHint, { color: muted }]}>
                    Opens printer dialog
                  </Text>
                </View>
              </Pressable>
            </View>

            <View
              style={[
                styles.replaceBox,
                {
                  backgroundColor: isDark ? 'rgba(220,38,38,0.12)' : '#FEF2F2',
                  borderColor: isDark ? 'rgba(220,38,38,0.34)' : '#FECACA',
                },
              ]}
            >
              <View style={{ flex: 1, minWidth: 180 }}>
                <Text style={[styles.replaceTitle, { color: isDark ? '#FCA5A5' : '#7F1D1D' }]}>
                  Lost, shared, or printed by mistake?
                </Text>
                <Text style={[styles.replaceCopy, { color: isDark ? '#FECACA' : '#9F1239' }]}>
                  Replace the QR. The old card stops working immediately without changing the student password.
                </Text>
              </View>
              <Pressable
                {...qrSweep('btn-modal-replace', isDark)}
                disabled={busy}
                style={[
                  styles.replaceButton,
                  {
                    backgroundColor: isDark ? 'rgba(185,28,28,0.2)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA',
                  },
                  webCursor,
                ]}
                onPress={regenerate}
              >
                <Ionicons name="refresh" size={16} color={isDark ? '#FCA5A5' : '#B91C1C'} />
                <Text style={[styles.replaceButtonText, { color: isDark ? '#FCA5A5' : '#B91C1C' }]}>
                  Replace QR
                </Text>
              </Pressable>
            </View>
          </ScrollView>

          {Platform.OS !== 'web' ? (
            <View pointerEvents="none" style={styles.hiResQr}>
              <QRCode
                getRef={(ref) => {
                  qrRef.current = ref;
                }}
                value={credential.qrPayload}
                size={1024}
                ecl="M"
                quietZone={128}
              />
            </View>
          ) : null}

          {busy ? (
            <View
              style={[
                styles.busyOverlay,
                { backgroundColor: isDark ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.86)' },
              ]}
            >
              <ActivityIndicator size="large" color={primaryAccent} />
              <Text style={[styles.busyLabel, { color: secondaryFg }]}>{busyLabel}</Text>
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 24, 0.62)',
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerGradient: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 2,
    borderBottomColor: SCHOOL_CONFIG.theme.accent,
  },
  headerCopy: {
    flex: 1,
    paddingRight: 12,
  },
  eyebrow: {
    color: SCHOOL_CONFIG.theme.ribbonTagline,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    marginTop: 2,
  },
  meta: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    padding: 20,
  },
  qrCardPaper: {
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E9DCF6',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  previewLogo: {
    width: 50,
    height: 50,
  },
  previewSchool: {
    textAlign: 'center',
    color: '#0F172A',
    fontWeight: '800',
    marginTop: 8,
    fontSize: 15,
  },
  previewScanHint: {
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 12,
    marginTop: 3,
  },
  qrPreviewWrap: {
    alignSelf: 'center',
    marginTop: 14,
    marginBottom: 12,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  validityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  createdChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  createdChipNew: {
    backgroundColor: '#DCFCE7',
  },
  createdChipExisting: {
    backgroundColor: '#F3E8FF',
  },
  createdChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  createdChipTextNew: {
    color: '#166534',
  },
  previewExpiry: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '700',
  },
  privacyBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  actionGroupLabel: {
    marginTop: 16,
    marginBottom: 8,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  primaryPreviewButton: {
    minHeight: 56,
    borderRadius: 14,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryPreviewButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  primaryPreviewButtonSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 11,
    marginTop: 1,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  secondaryButton: {
    flexGrow: 1,
    minWidth: '46%',
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    gap: 10,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryButtonHint: {
    fontSize: 11,
    marginTop: 1,
  },
  actionCopy: {
    flex: 1,
  },
  replaceBox: {
    marginTop: 14,
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  replaceTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  replaceCopy: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  replaceButton: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  replaceButtonText: {
    fontSize: 12,
    fontWeight: '800',
  },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  busyLabel: {
    fontWeight: '700',
    fontSize: 13,
  },
  hiResQr: {
    position: 'absolute',
    left: -2000,
    top: 0,
    width: 1024,
    height: 1024,
  },
});
